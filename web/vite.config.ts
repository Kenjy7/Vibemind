import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { execSync } from "node:child_process";

// Bake the git commit this build was made from. The app compares it to the
// latest commit on GitHub to detect a newer version. Cloudflare Pages exposes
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

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_COMMIT__: JSON.stringify(buildCommit()),
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
