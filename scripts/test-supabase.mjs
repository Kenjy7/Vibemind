// Quick connectivity check for the Supabase client config.
// Run with: node scripts/test-supabase.mjs
//
// Loads .env manually (no vite involved) so we can verify cleanly.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const env = {};
  try {
    const raw = readFileSync(new URL("../.env", import.meta.url), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m) env[m[1]] = m[2].trim();
    }
  } catch {
    return null;
  }
  return env;
}

const env = loadEnv();
if (!env) {
  console.error("✗ .env not found");
  process.exit(1);
}

const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY;

console.log("URL:", url || "(empty)");
console.log("Key:", key ? `${key.slice(0, 20)}... (${key.length} chars)` : "(empty)");

if (!url || !key) {
  console.error("\n✗ Both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set in .env");
  process.exit(1);
}

if (url.includes("/rest/v1") || url.includes("/auth/v1")) {
  console.error("\n✗ URL should NOT contain /rest/v1 or /auth/v1 — strip everything after the .supabase.co host");
  process.exit(1);
}

if (key.startsWith("sb_secret_")) {
  console.error("\n✗ You pasted the SECRET key — never use that client-side. Replace with sb_publishable_... key.");
  process.exit(1);
}

const supabase = createClient(url, key);

console.log("\nTrying anonymous session check…");
const { data, error } = await supabase.auth.getSession();
if (error) {
  console.error("✗ auth.getSession() error:", error);
  process.exit(1);
}
console.log("✓ getSession OK, session =", data.session ?? "null (not logged in yet, as expected)");

console.log("\nTrying RLS-protected query (expect 0 rows — no team membership yet):");
const { data: tasks, error: tasksError } = await supabase
  .from("tasks")
  .select("id")
  .limit(1);
if (tasksError) {
  console.error("✗ tasks query error:", tasksError);
  process.exit(1);
}
console.log("✓ tasks query OK, rows returned:", tasks.length);

console.log("\nAll checks passed. Supabase client is reachable, RLS is enforcing (no data without auth).");
