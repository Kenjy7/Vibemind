import { useStore } from "../store";
import { SavedIndicator } from "./SavedIndicator";

export function TopBar() {
  const workspace = useStore((s) =>
    s.workspaces.find((w) => w.id === s.activeWorkspaceId)
  );
  const addPane = useStore((s) => s.addPane);

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span className="topbar__logo" />
        <span className="topbar__name">Vibemind</span>
      </div>
      <div className="topbar__center">
        {workspace ? (
          <>
            <span className="topbar__crumb">{workspace.name}</span>
            <span className="topbar__sep">›</span>
            <span className="topbar__path">{workspace.cwd}</span>
          </>
        ) : (
          <span className="topbar__muted">No workspace</span>
        )}
      </div>
      <div className="topbar__right">
        <SavedIndicator />
        {workspace && (
          <>
            <button
              className="btn btn--ghost"
              onClick={() => addPane(workspace.id, { command: "", title: "shell" })}
            >
              + Shell
            </button>
            <button
              className="btn btn--primary"
              onClick={() => addPane(workspace.id, { command: "claude" })}
            >
              + Claude
            </button>
          </>
        )}
      </div>
    </header>
  );
}
