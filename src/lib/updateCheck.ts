import { useEffect, useState } from "react";

// Polls GitHub for new commits on the default branch and compares them to the
// commit this build was made from (__APP_COMMIT__, injected by Vite). When the
// latest commit differs, a newer version exists; the commit messages in between
// are surfaced as an automatic "what's new" changelog. No releases needed.

const GITHUB_REPO = "Kenjy7/Vibemind";
const BRANCH = "main";
const POLL_MS = 15 * 60 * 1000; // 15 min
const MIN_GAP_MS = 5 * 60 * 1000; // don't refetch more than once / 5 min

export interface UpdateInfo {
  available: boolean;
  changes: string[]; // first lines of commits newer than the running build
  latestSha: string;
  url: string; // GitHub compare/repo URL
}

async function fetchUpdate(built: string): Promise<UpdateInfo | null> {
  const res = await fetch(
    `https://api.github.com/repos/${GITHUB_REPO}/commits?sha=${BRANCH}&per_page=30`,
    { headers: { Accept: "application/vnd.github+json" } }
  );
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;

  const latestSha: string = data[0]?.sha ?? "";
  const repoUrl = `https://github.com/${GITHUB_REPO}`;
  if (!latestSha || latestSha === built) {
    return { available: false, changes: [], latestSha, url: repoUrl };
  }

  // Commits newer than the running build are the ones before it in the list.
  const idx = data.findIndex((c: { sha: string }) => c.sha === built);
  const newer = idx === -1 ? data : data.slice(0, idx);
  const changes = newer
    .map((c: { commit?: { message?: string } }) =>
      (c.commit?.message ?? "").split("\n")[0].trim()
    )
    .filter((m: string) => m && !/^Merge /.test(m));

  return {
    available: true,
    changes,
    latestSha,
    url: built
      ? `${repoUrl}/compare/${built.slice(0, 7)}...${BRANCH}`
      : repoUrl,
  };
}

export function useUpdateCheck(): UpdateInfo {
  const [info, setInfo] = useState<UpdateInfo>({
    available: false,
    changes: [],
    latestSha: "",
    url: `https://github.com/${GITHUB_REPO}`,
  });

  // Built commit; empty in dev or when git was unavailable at build time.
  const built = typeof __APP_COMMIT__ === "string" ? __APP_COMMIT__ : "";

  useEffect(() => {
    if (!built) return; // dev build → nothing to compare against

    let cancelled = false;
    let lastAt = 0;

    async function check() {
      const now = Date.now();
      if (now - lastAt < MIN_GAP_MS) return;
      lastAt = now;
      try {
        const result = await fetchUpdate(built);
        if (!cancelled && result) setInfo(result);
      } catch (err) {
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

  return info;
}
