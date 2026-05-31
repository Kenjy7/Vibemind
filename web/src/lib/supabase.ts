import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as
  | string
  | undefined;

function build(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn(
      "[supabase] missing env vars — fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY"
    );
    return null;
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      flowType: "pkce",
      // In the web app, the OAuth code lands on /auth/callback and we let
      // supabase-js read it from the URL on boot.
      detectSessionInUrl: true,
    },
  });
}

export const supabase: SupabaseClient | null = build();

// Same workaround as desktop: new sb_publishable_ keys require apikey in URL.
export function appendApiKey(url: string): string {
  if (!SUPABASE_ANON_KEY) return url;
  try {
    const u = new URL(url);
    if (!u.searchParams.has("apikey")) {
      u.searchParams.set("apikey", SUPABASE_ANON_KEY);
    }
    return u.toString();
  } catch {
    return url;
  }
}
