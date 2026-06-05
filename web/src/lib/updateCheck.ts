import { useEffect, useState } from "react";

// Polls GitHub for new commits on the default branch and compares them to the
// commit this build was made from (__APP_COMMIT__). When the latest differs a
// newer version is deployed; the commit messages in between are the automatic
// "what's new". On the web a reload pulls the new deploy.

const GITHUB_REPO = "Kenjy7/Vibemind";
const BRANCH = "main";
const POLL_MS = 15 * 60 * 1000;
const MIN_GAP_MS = 5 * 60 * 1000;

export interface UpdateInfo {
  available: boolean;
  changes: string[];
  latestSha: string;
  url: string;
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
    url: built ? `${repoUrl}/compare/${built.slice(0, 7)}...${BRANCH}` : repoUrl,
  };
}

export function useUpdateCheck(): UpdateInfo {
  const [info, setInfo] = useState<UpdateInfo>({
    available: false,
    changes: [],
    latestSha: "",
    url: `https://github.com/${GITHUB_REPO}`,
  });

  const built = typeof __APP_COMMIT__ === "string" ? __APP_COMMIT__ : "";

  useEffect(() => {
    if (!built) return;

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
