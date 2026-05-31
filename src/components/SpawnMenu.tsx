import { useEffect, useRef, useState } from "react";

import { useStore } from "../store";

interface Props {
  workspaceId: string;
  onEditPresets: () => void;
}

export function SpawnMenu({ workspaceId, onEditPresets }: Props) {
  const presets = useStore((s) => s.presets);
  const addPane = useStore((s) => s.addPane);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function spawn(label: string, command: string) {
    addPane(workspaceId, { command, title: label });
    setOpen(false);
  }

  return (
    <div ref={ref} className="spawn-menu">
      <button
        type="button"
        className="btn btn--primary"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        + Spawn ▾
      </button>
      {open && (
        <div className="spawn-menu__panel" role="menu">
          {presets.length === 0 && (
            <div className="spawn-menu__empty">
              Geen presets — klik <strong>Edit presets…</strong>
            </div>
          )}
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitem"
              className="spawn-menu__item"
              onClick={() => spawn(p.label, p.command)}
              title={p.description ?? p.command}
            >
              <span
                className="spawn-menu__dot"
                style={{ background: p.color }}
              />
              <span className="spawn-menu__label">{p.label}</span>
              <span className="spawn-menu__cmd">
                {p.command || "shell"}
              </span>
            </button>
          ))}
          <div className="spawn-menu__divider" />
          <button
            type="button"
            role="menuitem"
            className="spawn-menu__item spawn-menu__item--ghost"
            onClick={() => {
              setOpen(false);
              onEditPresets();
            }}
          >
            <span className="spawn-menu__label">Edit presets…</span>
          </button>
        </div>
      )}
    </div>
  );
}
