import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Bake the git commit this build was made from. Cloudflare Pages exposes
// CF_PAGES_COMMIT_SHA; locally we fall back to `git rev-parse`.
function buildCommit(): string {
  // @ts-expect-error process is a nodejs global
  const fromCf = process.env.CF_PAGES_COMMIT_SHA;
  if (fromCf) return fromCf;
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

// Stamp the build commit into the deployed version.json (web section) so the
// running app can detect a newer deploy without hitting the (private) GitHub
// API. The desktop section is left as authored.
function stampVersionJson(commit: string): Plugin {
  return {
    name: "stamp-version-json",
    apply: "build",
    closeBundle() {
      const path = resolve(__dirname, "dist/version.json");
      try {
        const json = JSON.parse(readFileSync(path, "utf8"));
        json.web = { commit: commit.slice(0, 7) };
        writeFileSync(path, JSON.stringify(json, null, 2));
      } catch {
        /* version.json absent — skip */
      }
    },
  };
}

export default defineConfig(() => {
  const commit = buildCommit();
  return {
    plugins: [react(), tailwindcss(), stampVersionJson(commit)],
    define: {
      __APP_COMMIT__: JSON.stringify(commit),
    },
    server: {
      port: 5173,
      strictPort: true,
    },
  };
});
