import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";

import { useStore } from "../store";
import { useConfirm } from "./ConfirmModal";
import { WorkspaceSettings } from "./WorkspaceSettings";

export function Sidebar() {
  const workspaces = useStore((s) => s.workspaces);
  const panes = useStore((s) => s.panes);
  const idlePaneIds = useStore((s) => s.idlePaneIds);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useStore((s) => s.setActiveWorkspace);
  const addWorkspace = useStore((s) => s.addWorkspace);
  const removeWorkspace = useStore((s) => s.removeWorkspace);
  const setWorkspaceCwd = useStore((s) => s.setWorkspaceCwd);
  const confirm = useConfirm();

  const [busy, setBusy] = useState(false);
  // Briefing en controles horen bij één project, dus ze staan hier en niet in de
  // globale instellingen.
  const [settingFor, setSettingFor] = useState<string | null>(null);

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
        // Windows-paden gebruiken backslashes; anders werd de naam het hele pad.
        const name = selected.split(/[\\/]/).filter(Boolean).pop() ?? "Workspace";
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
          const wsPanes = panes.filter((p) => p.workspaceId === w.id);
          const count = wsPanes.length;
          const idleCount = wsPanes.filter((p) => idlePaneIds.has(p.id)).length;
          const active = w.id === activeWorkspaceId;
          const unlinked = !w.cwd;
          return (
            <div
              key={w.id}
              className={`ws-row ${active ? "ws-row--active" : ""} ${
                unlinked ? "ws-row--unlinked" : ""
              }`}
              onClick={() => setActiveWorkspace(w.id)}
            >
              <span className="ws-row__dot" style={{ background: w.color }} />
              <span className="ws-row__name">{w.name}</span>
              {unlinked && (
                <button
                  className="ws-row__link"
                  title="Koppel een lokale folder aan deze workspace"
                  onClick={async (e) => {
                    e.stopPropagation();
                    const selected = await open({
                      directory: true,
                      multiple: false,
                      title: `Folder voor "${w.name}"`,
                    });
                    if (typeof selected === "string" && selected) {
                      setWorkspaceCwd(w.id, selected);
                    }
                  }}
                >
                  📁
                </button>
              )}
              {idleCount > 0 && (
                <span className="ws-row__ready" title={`${idleCount} pane${idleCount > 1 ? "s" : ""} awaiting input`}>
                  {idleCount}
                </span>
              )}
              {count > 0 && <span className="ws-row__count">{count}</span>}
              <button
                className="ws-row__link"
                title="Project instellen — briefing en controles"
                onClick={(e) => {
                  e.stopPropagation();
                  setSettingFor(w.id);
                }}
              >
                ⚙
              </button>
              <button
                className="ws-row__close"
                title="Remove workspace"
                onClick={async (e) => {
                  e.stopPropagation();
                  const ok = await confirm({
                    title: "Remove workspace",
                    message: `Remove "${w.name}"? Any panes in this workspace will be closed.`,
                    confirmLabel: "Remove",
                    destructive: true,
                  });
                  if (ok) removeWorkspace(w.id);
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
      {settingFor && (
        <WorkspaceSettings
          workspaceId={settingFor}
          onClose={() => setSettingFor(null)}
        />
      )}
    </aside>
  );
}
