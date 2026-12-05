import { useEffect, useState } from "react";

// Checks the latest GitHub release of the open-source repo for a newer desktop
// build. The released version is baked in as __APP_VERSION__ (the git tag, via
// CI); publishing a new GitHub release is all it takes to announce an update.

const RELEASES_API =
  "https://api.github.com/repos/Kenjy7/Vibemind/releases/latest";
const POLL_MS = 15 * 60 * 1000;
const MIN_GAP_MS = 5 * 60 * 1000;

export interface UpdateInfo {
  available: boolean;
  version: string;
  notes: string[];
  url: string;
}

const DEFAULT_URL = "https://github.com/Kenjy7/Vibemind/releases";

async function fetchUpdate(current: string): Promise<UpdateInfo | null> {
  const res = await fetch(RELEASES_API, {
    cache: "no-store",
    headers: { Accept: "application/vnd.github+json" },
  });
  // 404 = nog geen release gepubliceerd: niets te melden.
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`releases ${res.status}`);
  const data = (await res.json()) as {
    tag_name?: string;
    body?: string | null;
    html_url?: string;
  };
  if (!data.tag_name) return null;
  const notes = (data.body ?? "")
    .split("\n")
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 6);
  return {
    available: !!current && data.tag_name !== current,
    version: data.tag_name,
    notes,
    url: data.html_url ?? DEFAULT_URL,
  };
}

export function useUpdateCheck(): UpdateInfo {
  const [info, setInfo] = useState<UpdateInfo>({
    available: false,
    version: "",
    notes: [],
    url: DEFAULT_URL,
  });

  // Released version (git tag) baked in by CI; empty for dev builds.
  const current = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "";

  useEffect(() => {
    if (!current) return;

    let cancelled = false;
    let lastAt = 0;

    async function check() {
      const now = Date.now();
      if (now - lastAt < MIN_GAP_MS) return;
      lastAt = now;
      try {
        const result = await fetchUpdate(current);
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
  }, [current]);

  return info;
}
