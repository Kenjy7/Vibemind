import { useEffect, useState } from "react";

import { useAuthStore } from "../store/auth";
import { acceptInvite, stashInviteToken } from "../lib/invite";

export function JoinPage() {
  const status = useAuthStore((s) => s.status);
  const signIn = useAuthStore((s) => s.signInWithGitHub);
  const bootstrap = useAuthStore((s) => s.bootstrap);

  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const token = new URL(window.location.href).searchParams.get("token") ?? "";

  useEffect(() => {
    bootstrap().catch((err) => console.error("auth bootstrap failed", err));
  }, [bootstrap]);

  useEffect(() => {
    if (status !== "signed-in") return;
    if (!token) {
      setError("Geen token in de URL.");
      return;
    }
    if (working) return;
    setWorking(true);
    acceptInvite(token).then(async (res) => {
      if (!res.ok) {
        setError(res.error ?? "Onbekende fout.");
        setWorking(false);
        return;
      }
      // Reload teams (bootstrap re-runs loadTeams)
      await bootstrap();
      window.location.replace("/");
    });
  }, [status, token, bootstrap, working]);

  function continueLogin() {
    if (token) stashInviteToken(token);
    signIn().catch(() => undefined);
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[var(--color-bg)] p-6">
      <div className="w-full max-w-[440px] rounded-xl border border-[var(--color-line)] bg-[var(--color-bg-elev)] p-8 shadow-2xl">
        <div className="mb-3 flex items-center gap-3">
          <span className="block h-6 w-6 rounded-md bg-gradient-to-br from-emerald-400 to-cyan-400" />
          <span className="text-sm font-semibold tracking-wide">Vibemind</span>
        </div>
        <h1 className="text-2xl font-semibold leading-tight">
          Join a Vibemind team
        </h1>
        {status === "loading" ? (
          <p className="mt-3 text-sm text-[var(--color-text-muted)]">
            Loading…
          </p>
        ) : status !== "signed-in" ? (
          <>
            <p className="mt-3 text-sm leading-relaxed text-[var(--color-text-muted)]">
              You've been invited. Sign in with GitHub to accept the invite
              and access the team's kanban.
            </p>
            <button
              type="button"
              onClick={continueLogin}
              className="mt-6 w-full rounded-lg border border-[var(--color-line)] bg-[#1f2733] px-4 py-3 text-sm font-medium transition hover:bg-[#2a3548]"
            >
              Sign in with GitHub
            </button>
          </>
        ) : working ? (
          <p className="mt-3 text-sm text-[var(--color-text-muted)]">
            Joining the team…
          </p>
        ) : null}
        {error && (
          <div className="mt-4 rounded-md border-l-4 border-[var(--color-danger)] bg-[var(--color-danger)]/10 p-3 text-xs text-[#fca5a5]">
            <strong>Kan niet joinen.</strong> {error}{" "}
            <a href="/" className="underline">
              Terug naar start
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
