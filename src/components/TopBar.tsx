import { useStore } from "../store";
import { SavedIndicator } from "./SavedIndicator";
import { SpawnMenu } from "./SpawnMenu";
import { ThemeMenu } from "./ThemeMenu";
import { FeedbackButton } from "./FeedbackButton";

interface Props {
  onOpenVoice: () => void;
  onEditPresets: () => void;
  filesOpen: boolean;
  onToggleFiles: () => void;
  onOpenSetup: () => void;
}

export function TopBar({
  onOpenVoice,
  onEditPresets,
  filesOpen,
  onToggleFiles,
  onOpenSetup,
}: Props) {
  const workspace = useStore((s) =>
    s.workspaces.find((w) => w.id === s.activeWorkspaceId)
  );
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
          className={`btn btn--ghost btn--small ${filesOpen ? "btn--active" : ""}`}
          title="Bestanden"
          onClick={onToggleFiles}
        >
          Files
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
        <button
          type="button"
          className="btn btn--ghost btn--small"
          title="Setup & API-keys"
          onClick={onOpenSetup}
        >
          Setup
        </button>
        <FeedbackButton />
        <SavedIndicator />
        <ThemeMenu />
        {workspace && workspace.cwd && (
          <SpawnMenu
            workspaceId={workspace.id}
            onEditPresets={onEditPresets}
          />
        )}
      </div>
    </header>
  );
}
