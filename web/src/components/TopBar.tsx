import { useAuthStore } from "../store/auth";
import { useTasksStore } from "../store/tasks";
import { ThemeMenu } from "./ThemeMenu";
import { FeedbackButton } from "./FeedbackButton";

interface Props {
  workspaceId: string | null;
  setWorkspaceId: (id: string) => void;
  onNewWorkspace: () => void;
  onInvite: () => void;
}

export function TopBar({
  workspaceId,
  setWorkspaceId,
  onNewWorkspace,
  onInvite,
}: Props) {
  const teams = useAuthStore((s) => s.teams);
  const currentTeamId = useAuthStore((s) => s.currentTeamId);
  const signOut = useAuthStore((s) => s.signOut);
  const user = useAuthStore((s) => s.user);
  const workspaces = useTasksStore((s) => s.workspaces);

  const teamName =
    teams.find((t) => t.id === currentTeamId)?.name ?? "No team";

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-[var(--color-line)] bg-[var(--color-bg-elev)] px-4 py-2">
      <div className="flex items-center gap-2">
        <span className="block h-5 w-5 rounded-md bg-gradient-to-br from-emerald-400 to-cyan-400" />
        <span className="text-sm font-semibold tracking-wide">Vibemind</span>
      </div>
      <span className="text-xs text-[var(--color-text-dim)]">›</span>
      <span className="text-xs text-[var(--color-text-muted)]">{teamName}</span>
      {workspaces.length > 0 && (
        <>
          <span className="text-xs text-[var(--color-text-dim)]">›</span>
          <select
            value={workspaceId ?? ""}
            onChange={(e) => setWorkspaceId(e.target.value)}
            className="rounded-md border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-accent)]"
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </>
      )}
      <button
        type="button"
        onClick={onNewWorkspace}
        title="New workspace"
        className="rounded-md border border-[var(--color-line)] px-2 py-1 text-xs text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-accent)]"
      >
        + New workspace
      </button>
      <div className="flex-1" />
      <FeedbackButton />
      <ThemeMenu />
      <button
        type="button"
        onClick={onInvite}
        className="rounded-md border border-[var(--color-line)] px-2 py-1 text-xs text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-text)]"
      >
        Invite
      </button>
      <span className="text-xs text-[var(--color-text-muted)]">
        {user?.user_metadata?.user_name ?? user?.email ?? "?"}
      </span>
      <button
        type="button"
        onClick={() => signOut().catch(() => undefined)}
        className="rounded-md border border-[var(--color-line)] px-2 py-1 text-xs text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-text)]"
      >
        Sign out
      </button>
    </header>
  );
}
