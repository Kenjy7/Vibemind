import { useEffect, useState } from "react";

import { useAuthStore } from "./store/auth";
import { useTasksStore } from "./store/tasks";
import { AccessGate } from "./components/AccessGate";
import { identify } from "./lib/analytics";
import { AuthCallback } from "./components/AuthCallback";
import { InviteModal } from "./components/InviteModal";
import { JoinPage } from "./components/JoinPage";
import { Kanban } from "./components/Kanban";
import { LoginScreen } from "./components/LoginScreen";
import { NewWorkspaceModal } from "./components/NewWorkspaceModal";
import { TopBar } from "./components/TopBar";
import { UpdateBanner } from "./components/UpdateBanner";

export function App() {
  const path = window.location.pathname;
  if (path.startsWith("/auth/callback")) {
    return <AuthCallback />;
  }
  if (path.startsWith("/join")) {
    return <JoinPage />;
  }
  return (
    <>
      <UpdateBanner />
      <AppShell />
    </>
  );
}

function AppShell() {
  const status = useAuthStore((s) => s.status);
  const hasAccess = useAuthStore((s) => s.hasAccess);
  const accessExpiresAt = useAuthStore((s) => s.accessExpiresAt);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const refreshAccess = useAuthStore((s) => s.refreshAccess);
  const currentTeamId = useAuthStore((s) => s.currentTeamId);
  const workspaces = useTasksStore((s) => s.workspaces);
  const loading = useTasksStore((s) => s.loading);
  const error = useTasksStore((s) => s.error);
  const loadFor = useTasksStore((s) => s.loadFor);
  const stop = useTasksStore((s) => s.stop);

  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [newWsOpen, setNewWsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  useEffect(() => {
    bootstrap().catch((err) => console.error("auth bootstrap failed", err));
  }, [bootstrap]);

  useEffect(() => {
    if (status === "signed-in" && userId) identify(userId);
  }, [status, userId]);

  // Hercontroleer toegang bij vensterfocus zodat een verlopen proefperiode de
  // AccessGate doet verschijnen zonder herladen.
  useEffect(() => {
    if (status !== "signed-in") return;
    function onFocus() {
      refreshAccess().catch(() => undefined);
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [status, refreshAccess]);

  useEffect(() => {
    // Alleen data laden met geldige toegang — anders blokkeert de RLS toch.
    if (status !== "signed-in" || !hasAccess || !currentTeamId) return;
    loadFor(currentTeamId).catch((err) =>
      console.error("loadFor failed", err)
    );
    return () => stop();
  }, [status, hasAccess, currentTeamId, loadFor, stop]);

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
  if (!hasAccess) {
    return <AccessGate />;
  }

  const trialMsLeft = accessExpiresAt
    ? new Date(accessExpiresAt).getTime() - Date.now()
    : 0;
  const trialDaysLeft =
    trialMsLeft > 0 ? Math.ceil(trialMsLeft / (1000 * 60 * 60 * 24)) : 0;

  return (
    <div className="flex h-full flex-col">
      <TopBar
        workspaceId={workspaceId}
        setWorkspaceId={setWorkspaceId}
        onNewWorkspace={() => setNewWsOpen(true)}
        onInvite={() => setInviteOpen(true)}
      />
      {trialDaysLeft > 0 && (
        <div className="border-b border-[var(--color-line)] bg-[var(--color-accent)]/10 px-4 py-1.5 text-center text-xs text-[var(--color-text-muted)]">
          Proefperiode: {trialDaysLeft === 1 ? "nog 1 dag" : `nog ${trialDaysLeft} dagen`}
        </div>
      )}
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
          <div className="flex h-full items-center justify-center">
            <div className="max-w-md text-center">
              <h2 className="text-lg font-semibold">No workspaces yet</h2>
              <p className="mt-2 text-sm text-[var(--color-text-muted)]">
                Create your first workspace om taken te organiseren. Op
                desktop koppel je daarna een lokale folder.
              </p>
              <button
                type="button"
                onClick={() => setNewWsOpen(true)}
                className="mt-4 rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[#0a0e14]"
              >
                + Create workspace
              </button>
            </div>
          </div>
        ) : workspaceId ? (
          <Kanban workspaceId={workspaceId} />
        ) : null}
      </main>
      {newWsOpen && (
        <NewWorkspaceModal
          onClose={() => setNewWsOpen(false)}
          onCreated={(id) => setWorkspaceId(id)}
        />
      )}
      {inviteOpen && <InviteModal onClose={() => setInviteOpen(false)} />}
    </div>
  );
}
