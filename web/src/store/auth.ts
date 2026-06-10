import { create } from "zustand";
import type { Session, User } from "@supabase/supabase-js";

import { appendApiKey, supabase } from "../lib/supabase";
import { acceptInvite, takeInviteToken } from "../lib/invite";
import type { TeamMembership } from "../lib/types";

export type AuthStatus =
  | "loading"
  | "signed-out"
  | "signed-in"
  | "signing-in"
  | "error";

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
  // of geen toegang.
  accessExpiresAt: string | null;
}

interface AuthActions {
  bootstrap: () => Promise<void>;
  signInWithGitHub: () => Promise<void>;
  signOut: () => Promise<void>;
  setCurrentTeam: (teamId: string) => void;
  redeemCode: (code: string) => Promise<void>;
  refreshAccess: () => Promise<void>;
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

  bootstrap: async () => {
    if (!supabase) {
      set({
        status: "error",
        errorMessage: "Supabase env vars not set",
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

    // If we just came back from an OAuth callback initiated from /join,
    // accept the stashed invite token before loading teams so the new team
    // appears in the dropdown right away.
    const pendingToken = takeInviteToken();
    if (pendingToken) {
      const res = await acceptInvite(pendingToken);
      if (!res.ok) {
        console.warn("[auth] accept_invite failed:", res.error);
      }
    }

    await loadTeams(set, get);

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        set({
          status: "signed-out",
          user: null,
          session: null,
          teams: [],
          currentTeamId: null,
        });
        return;
      }
      set({ session, user: session.user });
    });
  },

  signInWithGitHub: async () => {
    if (!supabase) return;
    set({ status: "signing-in", errorMessage: null });
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error || !data.url) {
        throw error ?? new Error("No OAuth URL returned");
      }
      window.location.href = appendApiKey(data.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ status: "error", errorMessage: msg });
    }
  },

  signOut: async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    set({
      status: "signed-out",
      user: null,
      session: null,
      teams: [],
      currentTeamId: null,
      hasAccess: false,
      accessExpiresAt: null,
    });
  },

  setCurrentTeam: (teamId) => set({ currentTeamId: teamId }),

  redeemCode: async (code) => {
    if (!supabase) throw new Error("Supabase niet geconfigureerd");
    const { data, error } = await supabase.rpc("redeem_access_code", {
      p_code: code.trim(),
    });
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Ongeldige code");
    const access = await checkAccess(get().user?.id);
    set({ hasAccess: access.hasAccess, accessExpiresAt: access.expiresAt });
  },

  refreshAccess: async () => {
    const access = await checkAccess(get().user?.id);
    set({ hasAccess: access.hasAccess, accessExpiresAt: access.expiresAt });
  },
}));

interface AccessInfo {
  hasAccess: boolean;
  expiresAt: string | null;
}

async function checkAccess(userId: string | undefined): Promise<AccessInfo> {
  if (!supabase || !userId) return { hasAccess: false, expiresAt: null };
  const { data } = await supabase
    .from("app_access")
    .select("expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return { hasAccess: false, expiresAt: null };
  const expiresAt = (data as { expires_at: string | null }).expires_at;
  const valid = expiresAt === null || new Date(expiresAt).getTime() > Date.now();
  return { hasAccess: valid, expiresAt };
}

async function loadTeams(
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState & AuthActions
) {
  if (!supabase) return;
  const access = await checkAccess(get().user?.id);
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
  });
}
