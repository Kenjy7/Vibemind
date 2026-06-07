import { useEffect, useState } from "react";

// Checks a public version.json (hosted on the site) for a newer desktop
// release. Works with a private repo (no GitHub API). The released version is
// baked in as __APP_VERSION__ (the git tag, via CI); you bump the version +
// notes in web/public/version.json when you ship a new build.

const VERSION_URL = "https://vibemind.jukecoding.be/version.json";
const POLL_MS = 15 * 60 * 1000;
const MIN_GAP_MS = 5 * 60 * 1000;

export interface UpdateInfo {
  available: boolean;
  version: string;
  notes: string[];
  url: string;
}

const DEFAULT_URL = "https://vibemind.jukecoding.be";

async function fetchUpdate(current: string): Promise<UpdateInfo | null> {
  const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`version.json ${res.status}`);
  const data = await res.json();
  const d = data?.desktop;
  if (!d?.version) return null;
  return {
    available: !!current && d.version !== current,
    version: d.version,
    notes: Array.isArray(d.notes) ? d.notes : [],
    url: d.url ?? DEFAULT_URL,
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
