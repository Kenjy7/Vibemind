import { useEffect, useState } from "react";

// Detects a newer web deploy by polling the build-stamped /version.json
// (web.commit) and comparing to this build's commit. No GitHub API (private
// repo). A reload pulls the new deploy.

const VERSION_URL = "/version.json";
const POLL_MS = 15 * 60 * 1000;
const MIN_GAP_MS = 5 * 60 * 1000;

async function fetchAvailable(current: string): Promise<boolean> {
  const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`version.json ${res.status}`);
  const data = await res.json();
  const c: string | undefined = data?.web?.commit;
  return !!current && !!c && c !== current;
}

export function useUpdateCheck(): { available: boolean } {
  const [available, setAvailable] = useState(false);
  const current = (
    typeof __APP_COMMIT__ === "string" ? __APP_COMMIT__ : ""
  ).slice(0, 7);

  useEffect(() => {
    if (!current) return;

    let cancelled = false;
    let lastAt = 0;

    async function check() {
      const now = Date.now();
      if (now - lastAt < MIN_GAP_MS) return;
      lastAt = now;
      try {
        const a = await fetchAvailable(current);
        if (!cancelled) setAvailable(a);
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

  return { available };
}
