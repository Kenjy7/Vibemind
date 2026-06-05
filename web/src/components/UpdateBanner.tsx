import { useState } from "react";

import { useUpdateCheck } from "../lib/updateCheck";

// Floating banner: a newer version is deployed. "Herladen" reloads to pull it;
// "wat is er nieuw" shows the commit messages since the running build.
export function UpdateBanner() {
  const { available, changes } = useUpdateCheck();
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);

  if (!available || dismissed) return null;

  return (
    <div className="fixed left-1/2 top-2.5 z-[1000] flex max-w-[min(640px,calc(100vw-24px))] -translate-x-1/2 flex-wrap items-center gap-2.5 rounded-xl border border-[var(--color-accent)]/45 bg-[var(--color-bg-elev-2)] px-3.5 py-2 shadow-2xl">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[var(--color-accent)]" />
      <span className="text-[12px] text-[var(--color-text)]">
        Er is een nieuwe versie beschikbaar
        {changes.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="ml-1.5 text-[11px] text-[var(--color-accent)] underline"
          >
            {open ? "verberg" : `wat is er nieuw (${changes.length})`}
          </button>
        )}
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
      {open && changes.length > 0 && (
        <ul className="max-h-44 w-full list-none overflow-y-auto rounded-lg border border-[var(--color-line-soft)] bg-[var(--color-bg)] px-2.5 py-2">
          {changes.slice(0, 12).map((c, i) => (
            <li
              key={i}
              className="border-b border-[var(--color-line-soft)] py-1 text-[11px] text-[var(--color-text-dim)] last:border-none"
            >
              {c}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
