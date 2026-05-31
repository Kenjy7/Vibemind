import { supabase } from "./supabase";

const STORAGE_KEY = "vibemind:pendingInviteToken";

export function stashInviteToken(token: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, token);
  } catch {
    // ignored
  }
}

export function takeInviteToken(): string | null {
  try {
    const t = sessionStorage.getItem(STORAGE_KEY);
    if (t) sessionStorage.removeItem(STORAGE_KEY);
    return t;
  } catch {
    return null;
  }
}

export interface AcceptResult {
  ok: boolean;
  teamId?: string;
  error?: string;
}

export async function acceptInvite(token: string): Promise<AcceptResult> {
  if (!supabase) return { ok: false, error: "Supabase not configured" };
  const { data, error } = await supabase.rpc("accept_invite", {
    _token: token,
  });
  if (error) return { ok: false, error: error.message };
  const result = data as { ok: boolean; team_id?: string; error?: string };
  if (!result?.ok) {
    return {
      ok: false,
      error: humanizeError(result?.error ?? "unknown"),
    };
  }
  return { ok: true, teamId: result.team_id };
}

function humanizeError(code: string): string {
  switch (code) {
    case "invalid_or_expired":
      return "Deze uitnodigingslink is ongeldig of verlopen.";
    case "not_signed_in":
      return "Log eerst in.";
    default:
      return code;
  }
}
