import { create } from "zustand";
import { invoke } from "../lib/tauri";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Session, User } from "@supabase/supabase-js";

import { appendApiKey, supabase } from "../lib/supabase";
import { setCredentialScope } from "../lib/accounts";

// "local" = geen account: alles draait lokaal op deze computer (de standaard).
// Inloggen is optioneel en alleen nodig om taken met een team te delen via je
// eigen Supabase-project.
export type AuthStatus =
  | "loading"
  | "local"
  | "signed-in"
  | "signing-in";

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
}

interface AuthActions {
  bootstrap: () => Promise<void>;
  signInWithGitHub: () => Promise<void>;
  signOut: () => Promise<void>;
  setCurrentTeam: (teamId: string) => void;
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

  bootstrap: async () => {
    // Zonder Supabase-configuratie of zonder sessie: lokale modus.
    if (!supabase) {
      set({ status: "local" });
      return;
    }
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) {
      set({ status: "local", errorMessage: error?.message ?? null });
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
          status: "local",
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
      await fallBackToLocal(set, msg);
    } finally {
      cleanup();
    }
  },

  signOut: async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    await setCredentialScope(null);
    set({
      status: "local",
      user: null,
      session: null,
      teams: [],
      currentTeamId: null,
      errorMessage: null,
    });
  },

  setCurrentTeam: (teamId) => set({ currentTeamId: teamId }),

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

// Wacht tot de auth-status bekend is (signed-in of local), zodat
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

// Team-sync lukte niet: terug naar de lokale modus, zonder half-ingelogde staat
// en met de credential-opslag terug op de lokale (niet-gebruikers) map.
async function fallBackToLocal(
  set: (partial: Partial<AuthState>) => void,
  message: string
) {
  await setCredentialScope(null);
  set({
    status: "local",
    user: null,
    session: null,
    teams: [],
    currentTeamId: null,
    errorMessage: message,
  });
}

async function loadTeams(
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState & AuthActions
) {
  if (!supabase) return;

  // Two simple queries instead of an embedded join — avoids PostgREST
  // schema-cache issues with relationship hints.
  const { data: memberships, error: mErr } = await supabase
    .from("team_members")
    .select("team_id, role")
    .order("joined_at", { ascending: true });
  if (mErr) {
    await fallBackToLocal(set, mErr.message);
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
      await fallBackToLocal(set, cErr?.message ?? "Kon geen team aanmaken");
      return;
    }
    set({
      status: "signed-in",
      teams: [{ id: team.id, name: team.name, role: "owner" }],
      currentTeamId: team.id,
    });
    return;
  }

  const teamIds = members.map((m) => m.team_id);
  const { data: teamsData, error: tErr } = await supabase
    .from("teams")
    .select("id, name")
    .in("id", teamIds);
  if (tErr) {
    await fallBackToLocal(set, tErr.message);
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
  });
}
