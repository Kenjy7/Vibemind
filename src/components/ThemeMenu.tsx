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
    <div className="theme-menu" ref={ref}>
      <button
        type="button"
        className="icon-btn"
        title="Thema"
        onClick={() => setOpen((v) => !v)}
      >
        🎨
      </button>
      {open && (
        <div className="theme-menu__panel">
          <div className="theme-menu__label">Thema</div>
          <div className="theme-swatches">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.label}
                onClick={() => pickTheme(t.id)}
                className={`theme-swatch ${theme === t.id ? "theme-swatch--active" : ""}`}
                style={{ background: t.bg }}
              >
                <span
                  className="theme-swatch__dot"
                  style={{ background: t.accent }}
                />
              </button>
            ))}
          </div>
          <div className="theme-menu__label">Accentkleur</div>
          <div className="theme-menu__accent">
            <input
              type="color"
              value={accent ?? "#34d399"}
              onChange={(e) => pickAccent(e.target.value)}
              className="theme-menu__color"
            />
            <span className="theme-menu__accent-label">
              {accent ?? "themastandaard"}
            </span>
            {accent && (
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => pickAccent(null)}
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
