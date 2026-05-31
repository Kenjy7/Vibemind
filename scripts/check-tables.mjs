// Quick check that all expected Vibemind tables exist and are accessible.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const env = {};
  const raw = readFileSync(new URL("../.env", import.meta.url), "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

const env = loadEnv();
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

const tables = [
  "teams",
  "team_members",
  "team_invites",
  "workspaces",
  "tasks",
];

for (const t of tables) {
  const { error, status } = await supabase.from(t).select("*").limit(0);
  const ok = !error;
  console.log(`${ok ? "✓" : "✗"} ${t.padEnd(15)} status=${status} ${error ? `err=${error.message}` : ""}`);
}
