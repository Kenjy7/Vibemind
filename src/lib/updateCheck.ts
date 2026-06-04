import { useEffect, useState } from "react";

// Polls GitHub for the latest commit on the default branch and compares it to
// the commit this bundle was built from (__APP_COMMIT__, injected by Vite).
// When they differ, a newer deploy is live and the user should reload.
//
// Web-only: in the packaged Tauri app a reload can't pull new code (the
// frontend is bundled), so the banner is suppressed there.

const GITHUB_REPO = "Kenjy7/Vibemind";
const BRANCH = "main";
const POLL_MS = 15 * 60 * 1000; // 15 min
const MIN_GAP_MS = 5 * 60 * 1000; // don't refetch more than once / 5 min

export interface LatestCommit {
  sha: string;
  shortSha: string;
  message: string;
  url: string;
}

// Tauri v2 sets window.isTauri; also check internals as a fallback.
function isTauri(): boolean {
  return (
    typeof window !== "undefined" &&
    ("isTauri" in window || "__TAURI_INTERNALS__" in window)
  );
}

async function fetchLatest(): Promise<LatestCommit | null> {
  const res = await fetch(
    `https://api.github.com/repos/${GITHUB_REPO}/commits/${BRANCH}`,
    { headers: { Accept: "application/vnd.github+json" } }
  );
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const data = await res.json();
  const sha: string = data.sha ?? "";
  if (!sha) return null;
  const message: string = (data.commit?.message ?? "").split("\n")[0];
  return {
    sha,
    shortSha: sha.slice(0, 7),
    message,
    url: data.html_url ?? `https://github.com/${GITHUB_REPO}`,
  };
}

export function useUpdateCheck(): { available: boolean; latest: LatestCommit | null } {
  const [latest, setLatest] = useState<LatestCommit | null>(null);

  // Built commit; empty in dev or when git was unavailable at build time.
  const built = typeof __APP_COMMIT__ === "string" ? __APP_COMMIT__ : "";

  useEffect(() => {
    // No baked commit (dev build) or inside the desktop app → never nag.
    if (!built || isTauri()) return;

    let cancelled = false;
    let lastAt = 0;

    async function check() {
      const now = Date.now();
      if (now - lastAt < MIN_GAP_MS) return;
      lastAt = now;
      try {
        const result = await fetchLatest();
        if (!cancelled && result) setLatest(result);
      } catch (err) {
        // Network/rate-limit hiccups are non-fatal; try again next tick.
        console.debug("update check failed", err);
      }
    }

    check();
    const interval = window.setInterval(check, POLL_MS);
    const onFocus = () => check();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [built]);

  const available = !!latest && !!built && latest.sha !== built;
  return { available, latest };
}
