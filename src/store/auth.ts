import { create } from "zustand";
import { invoke } from "../lib/tauri";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Session, User } from "@supabase/supabase-js";

import { appendApiKey, supabase } from "../lib/supabase";
import { setCredentialScope } from "../lib/accounts";
import { isDemo, isDemoBuild } from "../lib/demo";
import { DEMO_USER_ID } from "../lib/demo/seed";

export type AuthStatus =
  | "loading"
  | "signed-out"
  | "signed-in"
  | "signing-in"
  | "error";

export interface TeamMembership {
  id: string;
  name: string;
  role: string;
}

interface AuthState {
  status: AuthStatus;
  user: User | null;
  session: Session | null;
  teams: TeamMembership[];
  currentTeamId: string | null;
  errorMessage: string | null;
  // Heeft deze gebruiker GELDIGE toegang (code ingewisseld én niet verlopen)?
  hasAccess: boolean;
  // Einddatum van de proefperiode (ISO-string), of null bij permanente toegang
  // of geen toegang. Voor de "nog X dagen"-melding en het verlopen-scherm.
  accessExpiresAt: string | null;
  // Soort toegang uit app_access ('beta' | 'license'), of null zonder rij.
  // De abonnement-sectie toont hiermee het juiste plan.
  accessType: string | null;
  // Wanneer de toegang werd geactiveerd (ISO-string), of null zonder rij.
  accessGrantedAt: string | null;
}

interface AuthActions {
  bootstrap: () => Promise<void>;
  signInWithGitHub: () => Promise<void>;
  signOut: () => Promise<void>;
  setCurrentTeam: (teamId: string) => void;
  redeemCode: (code: string) => Promise<void>;
  // Hercontroleer de toegang (bv. bij vensterfocus) zodat een trial die
  // tijdens een lange sessie verloopt de AccessGate doet verschijnen.
  refreshAccess: () => Promise<void>;
  // Sla in Supabase (user-metadata) op dat deze gebruiker zijn Claude-account
  // heeft gekoppeld, zodat de eenmalige setup-status de gebruiker volgt.
  markClaudeLinked: (kind: "login" | "api-key") => Promise<void>;
}

export const useAuthStore = create<AuthState & AuthActions>((set, get) => ({
  status: "loading",
  user: null,
  session: null,
  teams: [],
  currentTeamId: null,
  errorMessage: null,
  hasAccess: false,
  accessExpiresAt: null,
  accessType: null,
  accessGrantedAt: null,

  bootstrap: async () => {
    if (isDemo()) {
      // Hostbare web-demo (Netlify): toon eerst het login-scherm zodat de
      // showcase "van login tot app" loopt. Eén klik op Sign in logt in
      // (zie signInWithGitHub → demo-tak). De video-harness logt meteen in.
      if (isDemoBuild()) {
        set({ status: "signed-out" });
        return;
      }
      // Demo-modus (productvideo's): meteen ingelogd met geldige toegang, zonder
      // Supabase/OAuth.
      set(demoSession());
      return;
    }
    if (!supabase) {
      set({
        status: "error",
        errorMessage:
          "Supabase niet geconfigureerd — vul .env in en herstart de app",
      });
      return;
    }
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      set({ status: "error", errorMessage: error.message });
      return;
    }
    if (!data.session) {
      set({ status: "signed-out" });
      return;
    }
    set({ session: data.session, user: data.session.user });
    // Scope de credential-opslag (Claude/OpenAI-accounts) aan deze gebruiker
    // vóór de app bruikbaar wordt, zodat panes nooit met andermans keys spawnen.
    await setCredentialScope(data.session.user.id);
    await loadTeams(set, get);

    // Subscribe to auth state changes (token refresh, signOut from elsewhere)
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        void setCredentialScope(null);
        set({
          status: "signed-out",
          user: null,
          session: null,
          teams: [],
          currentTeamId: null,
        });
        return;
      }
      void setCredentialScope(session.user.id);
      set({ session, user: session.user });
    });
  },

  signInWithGitHub: async () => {
    // Web-demo: er is geen Tauri-OAuth-listener in de browser. Eén klik logt
    // meteen in als demo-gebruiker met de nep-backend (showcase).
    if (isDemo()) {
      set(demoSession());
      return;
    }
    if (!supabase) return;
    set({ status: "signing-in", errorMessage: null });

    let unlistens: UnlistenFn[] = [];
    const cleanup = () => {
      for (const u of unlistens) u();
      unlistens = [];
    };

    try {
      const port: number = await invoke("start_oauth_listener");

      const codePromise = new Promise<string>((resolve, reject) => {
        listen<string>("oauth:code", (e) => resolve(e.payload))
          .then((u) => unlistens.push(u));
        listen<string>("oauth:error", (e) =>
          reject(new Error(e.payload || "oauth error"))
        ).then((u) => unlistens.push(u));
        listen("oauth:timeout", () =>
          reject(new Error("OAuth login is afgelopen voor je klaar was"))
        ).then((u) => unlistens.push(u));
      });

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo: `http://localhost:${port}/auth/callback`,
          skipBrowserRedirect: true,
        },
      });
      if (error || !data.url) {
        throw error ?? new Error("Geen OAuth-URL ontvangen van Supabase");
      }

      // Inject apikey param — required by /auth/v1/authorize when the project
      // uses the new sb_publishable_ key format.
      const oauthUrl = appendApiKey(data.url);
      console.log("[auth] opening OAuth URL");
      await openUrl(oauthUrl);

      const code = await codePromise;
      const { data: exchanged, error: exchErr } =
        await supabase.auth.exchangeCodeForSession(code);
      if (exchErr || !exchanged.session) {
        throw exchErr ?? new Error("Geen sessie na code-exchange");
      }

      set({
        user: exchanged.user,
        session: exchanged.session,
      });
      await setCredentialScope(exchanged.user?.id ?? null);
      await loadTeams(set, get);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("signInWithGitHub failed", err);
      set({ status: "error", errorMessage: msg });
    } finally {
      cleanup();
    }
  },

  signOut: async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    await setCredentialScope(null);
    set({
      status: "signed-out",
      user: null,
      session: null,
      teams: [],
      currentTeamId: null,
      errorMessage: null,
      hasAccess: false,
      accessExpiresAt: null,
      accessType: null,
      accessGrantedAt: null,
    });
  },

  setCurrentTeam: (teamId) => set({ currentTeamId: teamId }),

  redeemCode: async (code) => {
    if (!supabase) throw new Error("Supabase niet geconfigureerd");
    const { data, error } = await supabase.rpc("redeem_access_code", {
      p_code: code.trim(),
    });
    if (error) throw new Error(error.message);
    // RPC returns the access type on success.
    if (!data) throw new Error("Ongeldige code");
    // Haal de (mogelijk trial-)einddatum op zodat de UI direct klopt.
    const access = await checkAccess(get().user?.id);
    set({
      hasAccess: access.hasAccess,
      accessExpiresAt: access.expiresAt,
      accessType: access.type,
      accessGrantedAt: access.grantedAt,
    });
  },

  refreshAccess: async () => {
    const access = await checkAccess(get().user?.id);
    set({
      hasAccess: access.hasAccess,
      accessExpiresAt: access.expiresAt,
      accessType: access.type,
      accessGrantedAt: access.grantedAt,
    });
  },

  markClaudeLinked: async (kind) => {
    if (!supabase) return;
    const current = get().user?.user_metadata?.claude_linked;
    if (current === kind) return;
    const { data, error } = await supabase.auth.updateUser({
      data: { claude_linked: kind, claude_linked_at: new Date().toISOString() },
    });
    if (!error && data.user) set({ user: data.user });
  },
}));

// De ingelogde demo-staat: geldige toegang, één demo-team, geen Supabase-sessie
// (zodat cloud-sync vanzelf uitvalt). Gedeeld door bootstrap (video-harness) en
// de Sign in-knop van de web-demo.
function demoSession(): Partial<AuthState> {
  return {
    status: "signed-in",
    user: {
      id: DEMO_USER_ID,
      email: "demo@vibemind.app",
      user_metadata: { user_name: "demo", claude_linked: "login" },
    } as unknown as User,
    session: null,
    teams: [{ id: "demo-team", name: "Demo", role: "owner" }],
    currentTeamId: "demo-team",
    hasAccess: true,
    accessExpiresAt: null,
    accessType: "license",
    accessGrantedAt: new Date().toISOString(),
    errorMessage: null,
  };
}

// Wacht tot de auth-status bekend is (signed-in / signed-out / error), zodat
// de lokale cache pas geladen wordt als we weten wié er is ingelogd — nodig
// voor de eigenaar-check op vibemind.json.
export function waitForAuthResolved(): Promise<void> {
  return new Promise((resolve) => {
    if (useAuthStore.getState().status !== "loading") {
      resolve();
      return;
    }
    const unsub = useAuthStore.subscribe((s) => {
      if (s.status !== "loading") {
        unsub();
        resolve();
      }
    });
  });
}

interface AccessInfo {
  hasAccess: boolean;
  expiresAt: string | null;
  type: string | null;
  grantedAt: string | null;
}

const NO_ACCESS: AccessInfo = {
  hasAccess: false,
  expiresAt: null,
  type: null,
  grantedAt: null,
};

async function checkAccess(userId: string | undefined): Promise<AccessInfo> {
  if (!supabase || !userId) return NO_ACCESS;
  const { data } = await supabase
    .from("app_access")
    .select("type, granted_at, expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return NO_ACCESS;
  const row = data as {
    type: string | null;
    granted_at: string | null;
    expires_at: string | null;
  };
  const expiresAt = row.expires_at;
  // Permanent (null) telt altijd; een trial telt zolang de einddatum in de
  // toekomst ligt.
  const valid = expiresAt === null || new Date(expiresAt).getTime() > Date.now();
  return {
    hasAccess: valid,
    expiresAt,
    type: row.type,
    grantedAt: row.granted_at,
  };
}

async function loadTeams(
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState & AuthActions
) {
  if (!supabase) return;

  // Closed-beta gate: does this user have access? Resolved before "signed-in"
  // so the app doesn't flash before the access screen.
  const access = await checkAccess(get().user?.id);

  // Two simple queries instead of an embedded join — avoids PostgREST
  // schema-cache issues with relationship hints.
  const { data: memberships, error: mErr } = await supabase
    .from("team_members")
    .select("team_id, role")
    .order("joined_at", { ascending: true });
  if (mErr) {
    set({ status: "error", errorMessage: mErr.message });
    return;
  }
  type Member = { team_id: string; role: string };
  const members = (memberships as Member[] | null) ?? [];
  if (members.length === 0) {
    // New user: provision a personal, isolated team so they're never in
    // someone else's data and the app isn't empty. (A Supabase trigger does
    // this too; this is the fallback for accounts made before the trigger.)
    const user = get().user;
    if (!user) {
      set({
        status: "signed-in",
        teams: [],
        currentTeamId: null,
        hasAccess: access.hasAccess,
        accessExpiresAt: access.expiresAt,
        accessType: access.type,
        accessGrantedAt: access.grantedAt,
      });
      return;
    }
    const name =
      (user.user_metadata?.user_name as string | undefined) ??
      user.email?.split("@")[0] ??
      "My team";
    const { data: team, error: cErr } = await supabase
      .from("teams")
      .insert({ name, created_by: user.id })
      .select("id, name")
      .single();
    if (cErr || !team) {
      set({
        status: "error",
        errorMessage: cErr?.message ?? "Kon geen team aanmaken",
      });
      return;
    }
    set({
      status: "signed-in",
      teams: [{ id: team.id, name: team.name, role: "owner" }],
      currentTeamId: team.id,
      hasAccess: access.hasAccess,
      accessExpiresAt: access.expiresAt,
      accessType: access.type,
      accessGrantedAt: access.grantedAt,
    });
    return;
  }

  const teamIds = members.map((m) => m.team_id);
  const { data: teamsData, error: tErr } = await supabase
    .from("teams")
    .select("id, name")
    .in("id", teamIds);
  if (tErr) {
    set({ status: "error", errorMessage: tErr.message });
    return;
  }
  type Team = { id: string; name: string };
  const teamRows = (teamsData as Team[] | null) ?? [];
  const teamById = new Map(teamRows.map((t) => [t.id, t]));

  const teams: TeamMembership[] = members
    .map((m) => {
      const t = teamById.get(m.team_id);
      if (!t) return null;
      return { id: t.id, name: t.name, role: m.role };
    })
    .filter((t): t is TeamMembership => t !== null);

  const current = get().currentTeamId ?? teams[0]?.id ?? null;
  set({
    status: "signed-in",
    teams,
    currentTeamId: current,
    hasAccess: access.hasAccess,
    accessExpiresAt: access.expiresAt,
    accessType: access.type,
    accessGrantedAt: access.grantedAt,
  });
}
