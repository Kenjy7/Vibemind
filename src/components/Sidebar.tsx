import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";

import { useStore } from "../store";

export function Sidebar() {
  const workspaces = useStore((s) => s.workspaces);
  const panes = useStore((s) => s.panes);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useStore((s) => s.setActiveWorkspace);
  const addWorkspace = useStore((s) => s.addWorkspace);
  const removeWorkspace = useStore((s) => s.removeWorkspace);

  const [busy, setBusy] = useState(false);

  async function pickFolder() {
    if (busy) return;
    setBusy(true);
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Pick a project folder",
      });
      if (typeof selected === "string" && selected) {
        const name = selected.split("/").filter(Boolean).pop() ?? "Workspace";
        addWorkspace(name, selected);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="sidebar">
      <div className="sidebar__header">
        <span className="sidebar__title">WORKSPACES</span>
        <button
          className="icon-btn"
          title="Add workspace"
          onClick={pickFolder}
          disabled={busy}
        >
          +
        </button>
      </div>
      <div className="sidebar__list">
        {workspaces.length === 0 && (
          <div className="sidebar__empty">
            Click <strong>+</strong> to add a project folder.
          </div>
        )}
        {workspaces.map((w) => {
          const count = panes.filter((p) => p.workspaceId === w.id).length;
          const active = w.id === activeWorkspaceId;
          return (
            <div
              key={w.id}
              className={`ws-row ${active ? "ws-row--active" : ""}`}
              onClick={() => setActiveWorkspace(w.id)}
            >
              <span className="ws-row__dot" style={{ background: w.color }} />
              <span className="ws-row__name">{w.name}</span>
              {count > 0 && <span className="ws-row__count">{count}</span>}
              <button
                className="ws-row__close"
                title="Remove workspace"
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm(`Remove workspace "${w.name}"?`)) {
                    removeWorkspace(w.id);
                  }
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
