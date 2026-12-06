import { useEffect, useRef, useState } from "react";

import {
  THEMES,
  applyAccent,
  applyTheme,
  getAccent,
  getTheme,
} from "../lib/theme";

export function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(getTheme());
  const [accent, setAccent] = useState<string | null>(getAccent());
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function pickTheme(id: string) {
    applyTheme(id);
    setTheme(id);
  }
  function pickAccent(hex: string | null) {
    applyAccent(hex);
    setAccent(hex);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        title="Theme"
        onClick={() => setOpen((v) => !v)}
        className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--color-line)] text-[var(--color-text-dim)] hover:border-[var(--color-accent)] hover:text-[var(--color-text)]"
      >
        🎨
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-50 w-60 rounded-xl border border-[var(--color-line)] bg-[var(--color-bg-elev)] p-3 shadow-2xl">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-dim)]">
            Theme
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.label}
                onClick={() => pickTheme(t.id)}
                className={`flex h-9 flex-col items-center justify-center rounded-md border ${
                  theme === t.id
                    ? "border-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                    : "border-[var(--color-line)]"
                }`}
                style={{ background: t.bg }}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: t.accent }}
                />
              </button>
            ))}
          </div>
          <div className="mt-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-dim)]">
            Accent colour
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={accent ?? "#34d399"}
              onChange={(e) => pickAccent(e.target.value)}
              className="h-7 w-10 cursor-pointer rounded border border-[var(--color-line)] bg-transparent"
            />
            <span className="flex-1 text-[11px] text-[var(--color-text-muted)]">
              {accent ?? "themastandaard"}
            </span>
            {accent && (
              <button
                type="button"
                onClick={() => pickAccent(null)}
                className="rounded-md border border-[var(--color-line)] px-2 py-1 text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
