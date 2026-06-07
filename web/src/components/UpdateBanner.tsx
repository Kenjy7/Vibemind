import { useState } from "react";

import { useUpdateCheck } from "../lib/updateCheck";

// Floating banner: a newer web deploy is live. "Herladen" reloads to pull it.
export function UpdateBanner() {
  const { available } = useUpdateCheck();
  const [dismissed, setDismissed] = useState(false);

  if (!available || dismissed) return null;

  return (
    <div className="fixed left-1/2 top-2.5 z-[1000] flex max-w-[min(640px,calc(100vw-24px))] -translate-x-1/2 flex-wrap items-center gap-2.5 rounded-xl border border-[var(--color-accent)]/45 bg-[var(--color-bg-elev-2)] px-3.5 py-2 shadow-2xl">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[var(--color-accent)]" />
      <span className="text-[12px] text-[var(--color-text)]">
        Er is een nieuwe versie beschikbaar
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-md bg-[var(--color-accent)] px-2.5 py-1 text-[11px] font-semibold text-[#062018]"
      >
        ↻ Herladen
      </button>
      <button
        type="button"
        title="Verberg tot volgende keer"
        onClick={() => setDismissed(true)}
        className="px-1 text-base leading-none text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
      >
        ×
      </button>
    </div>
  );
}
