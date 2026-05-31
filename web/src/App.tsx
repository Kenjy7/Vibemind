import { useEffect, useState } from "react";

import { useAuthStore } from "./store/auth";
import { useTasksStore } from "./store/tasks";
import { AuthCallback } from "./components/AuthCallback";
import { Kanban } from "./components/Kanban";
import { LoginScreen } from "./components/LoginScreen";
import { TopBar } from "./components/TopBar";

export function App() {
  const path = window.location.pathname;
  if (path.startsWith("/auth/callback")) {
    return <AuthCallback />;
  }
  return <AppShell />;
}

function AppShell() {
  const status = useAuthStore((s) => s.status);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const currentTeamId = useAuthStore((s) => s.currentTeamId);
  const workspaces = useTasksStore((s) => s.workspaces);
  const loading = useTasksStore((s) => s.loading);
  const error = useTasksStore((s) => s.error);
  const loadFor = useTasksStore((s) => s.loadFor);
  const stop = useTasksStore((s) => s.stop);

  const [workspaceId, setWorkspaceId] = useState<string | null>(null);

  useEffect(() => {
    bootstrap().catch((err) => console.error("auth bootstrap failed", err));
  }, [bootstrap]);

  useEffect(() => {
    if (status !== "signed-in" || !currentTeamId) return;
    loadFor(currentTeamId).catch((err) =>
      console.error("loadFor failed", err)
    );
    return () => stop();
  }, [status, currentTeamId, loadFor, stop]);

  useEffect(() => {
    if (!workspaceId && workspaces.length > 0) {
      setWorkspaceId(workspaces[0].id);
    } else if (
      workspaceId &&
      !workspaces.some((w) => w.id === workspaceId)
    ) {
      setWorkspaceId(workspaces[0]?.id ?? null);
    }
  }, [workspaces, workspaceId]);

  if (status === "loading") {
    return (
      <div className="flex h-full items-center justify-center text-sm text-[var(--color-text-muted)]">
        Loading…
      </div>
    );
  }
  if (status !== "signed-in") {
    return <LoginScreen />;
  }

  return (
    <div className="flex h-full flex-col">
      <TopBar workspaceId={workspaceId} setWorkspaceId={setWorkspaceId} />
      <main className="flex-1 overflow-hidden">
        {error && (
          <div className="border-b border-[var(--color-danger)] bg-[var(--color-danger)]/10 px-4 py-2 text-xs text-[#fca5a5]">
            {error}
          </div>
        )}
        {loading && workspaces.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-[var(--color-text-muted)]">
            Loading workspaces…
          </div>
        ) : workspaces.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-[var(--color-text-muted)]">
            Geen workspaces in dit team. Maak er een aan vanuit Vibemind
            desktop, of vraag een teamlid om er een toe te voegen.
          </div>
        ) : workspaceId ? (
          <Kanban workspaceId={workspaceId} />
        ) : null}
      </main>
    </div>
  );
}
