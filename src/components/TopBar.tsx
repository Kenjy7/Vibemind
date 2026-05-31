import { useStore } from "../store";
import { SavedIndicator } from "./SavedIndicator";

interface Props {
  onOpenVoice: () => void;
}

export function TopBar({ onOpenVoice }: Props) {
  const workspace = useStore((s) =>
    s.workspaces.find((w) => w.id === s.activeWorkspaceId)
  );
  const addPane = useStore((s) => s.addPane);
  const idleCount = useStore((s) => s.idlePaneIds.size);
  const taskDrawerOpen = useStore((s) => s.taskDrawerOpen);
  const setTaskDrawerOpen = useStore((s) => s.setTaskDrawerOpen);
  const tasksTodoCount = useStore((s) =>
    s.tasks.filter(
      (t) =>
        t.workspaceId === s.activeWorkspaceId && t.status !== "done"
    ).length
  );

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
        {idleCount > 0 && (
          <span
            className="topbar__ready"
            title={`${idleCount} pane${idleCount > 1 ? "s" : ""} awaiting input`}
          >
            {idleCount} ready
          </span>
        )}
        <button
          type="button"
          className="btn btn--ghost btn--small"
          title="Voice input (Cmd+M)"
          onClick={onOpenVoice}
        >
          🎙
        </button>
        <button
          type="button"
          className={`btn btn--ghost btn--small ${taskDrawerOpen ? "btn--active" : ""}`}
          title="Tasks (Cmd+J)"
          onClick={() => setTaskDrawerOpen(!taskDrawerOpen)}
        >
          Tasks
          {tasksTodoCount > 0 && (
            <span className="topbar__taskcount">{tasksTodoCount}</span>
          )}
        </button>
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
