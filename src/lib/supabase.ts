import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Read from Vite env. In dev these come from .env, in production they're
// baked into the build at compile time.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as
  | string
  | undefined;

function build(): SupabaseClient | null {
  // Diagnostic print — shows up in Vibemind devtools console on app start.
  // Truncated so the secret isn't fully echoed.
  console.log(
    "[supabase] URL:",
    SUPABASE_URL ? JSON.stringify(SUPABASE_URL) : "MISSING"
  );
  console.log(
    "[supabase] KEY:",
    SUPABASE_ANON_KEY
      ? `${SUPABASE_ANON_KEY.slice(0, 20)}… (len=${SUPABASE_ANON_KEY.length})`
      : "MISSING"
  );

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn(
      "[supabase] missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY — sync features disabled. " +
        "Copy .env.example to .env and fill in the values."
    );
    return null;
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // PKCE returns the code as a query param so the Rust loopback listener
      // can read it. Implicit flow uses the URL fragment, which servers can't
      // see — wrong fit for desktop.
      flowType: "pkce",
      detectSessionInUrl: false,
    },
    global: {
      fetch: async (input, init) => {
        const url =
          typeof input === "string"
            ? input
            : input instanceof URL
            ? input.toString()
            : input.url;
        const method = init?.method ?? "GET";
        const response = await fetch(input, init);
        const status = response.status;
        if (!response.ok) {
          let bodyPreview = "";
          try {
            const clone = response.clone();
            bodyPreview = (await clone.text()).slice(0, 300);
          } catch {
            // ignored
          }
          console.warn(
            `[supabase] ${method} ${status} ${url}${
              bodyPreview ? `\n  body: ${bodyPreview}` : ""
            }`
          );
        } else {
          console.log(`[supabase] ${method} ${status} ${url}`);
        }
        return response;
      },
    },
  });
}

// Singleton client. `null` when env-vars aren't configured yet — callers should
// check `isSupabaseConfigured()` before using.
export const supabase: SupabaseClient | null = build();

export function isSupabaseConfigured(): boolean {
  return supabase !== null;
}

// Some Supabase auth endpoints (notably /auth/v1/authorize when using
// `sb_publishable_…` keys) require the apikey to be present as a query param,
// not just as a header. supabase-js doesn't add it to the OAuth URL it hands
// back, so we splice it in before opening the browser.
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
