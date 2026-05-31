import { useAuthStore } from "../store/auth";

export function LoginScreen() {
  const status = useAuthStore((s) => s.status);
  const errorMessage = useAuthStore((s) => s.errorMessage);
  const signIn = useAuthStore((s) => s.signInWithGitHub);

  const busy = status === "signing-in";

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[var(--color-bg)] p-6">
      <div className="w-full max-w-[420px] rounded-xl border border-[var(--color-line)] bg-[var(--color-bg-elev)] p-8 shadow-2xl">
        <div className="mb-3 flex items-center gap-3">
          <span className="block h-6 w-6 rounded-md bg-gradient-to-br from-emerald-400 to-cyan-400" />
          <span className="text-sm font-semibold tracking-wide">Vibemind</span>
        </div>
        <h1 className="text-2xl font-semibold leading-tight">
          Sign in to your team
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-muted)]">
          See and edit the team's kanban from anywhere. Changes sync instantly
          with the desktop app.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => signIn().catch(() => undefined)}
          className="mt-6 w-full rounded-lg border border-[var(--color-line)] bg-[#1f2733] px-4 py-3 text-sm font-medium transition hover:bg-[#2a3548] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Redirecting…" : "Sign in with GitHub"}
        </button>
        {errorMessage && (
          <div className="mt-4 rounded-md border-l-4 border-[var(--color-danger)] bg-[var(--color-danger)]/10 p-3 text-xs leading-relaxed text-[#fca5a5]">
            <strong>Login failed.</strong> {errorMessage}
          </div>
        )}
      </div>
    </div>
  );
}
