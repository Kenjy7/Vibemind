import { useState } from "react";

import { useAuthStore } from "../store/auth";

// Closed-beta gate for the web companion: a signed-in user without access
// enters their invite code to unlock. Shares the same Supabase RPC/tables as
// the desktop app.
export function AccessGate() {
  const redeemCode = useAuthStore((s) => s.redeemCode);
  const signOut = useAuthStore((s) => s.signOut);
  const user = useAuthStore((s) => s.user);
  const accessExpiresAt = useAuthStore((s) => s.accessExpiresAt);

  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const expired =
    accessExpiresAt !== null &&
    new Date(accessExpiresAt).getTime() <= Date.now();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const c = code.trim();
    if (!c || busy) return;
    setBusy(true);
    setError(null);
    try {
      await redeemCode(c);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[var(--color-bg)] p-6">
      <form
        onSubmit={submit}
        className="w-full max-w-[420px] rounded-xl border border-[var(--color-line)] bg-[var(--color-bg-elev)] p-8 shadow-2xl"
      >
        <div className="mb-3 flex items-center gap-3">
          <span className="block h-6 w-6 rounded-md bg-gradient-to-br from-emerald-400 to-cyan-400" />
          <span className="text-sm font-semibold tracking-wide">Vibemind</span>
        </div>
        <h1 className="text-2xl font-semibold leading-tight">
          {expired ? "Je proefperiode is verlopen" : "Voer je toegangscode in"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-muted)]">
          {expired
            ? "Je proefperiode is afgelopen. Heb je een nieuwe code of een licentiecode? Vul die hier in om verder te werken."
            : "Vibemind is in besloten beta. Vul je toegangscode in om de app te ontgrendelen."}
        </p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="bv. VIBE-XXXX"
          autoFocus
          autoCapitalize="characters"
          spellCheck={false}
          className="mt-6 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-4 py-3 text-sm tracking-wide outline-none focus:border-[var(--color-accent)]"
        />
        <button
          type="submit"
          disabled={busy || !code.trim()}
          className="mt-3 w-full rounded-lg bg-[var(--color-accent)] px-4 py-3 text-sm font-semibold text-[#062018] transition disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Controleren…" : "Ontgrendelen"}
        </button>
        {error && (
          <div className="mt-4 rounded-md border-l-4 border-[var(--color-danger)] bg-[var(--color-danger)]/10 p-3 text-xs leading-relaxed text-[#fca5a5]">
            <strong>Geen toegang.</strong> {error}
          </div>
        )}
        <button
          type="button"
          onClick={() => signOut().catch(() => undefined)}
          className="mt-4 text-xs text-[var(--color-text-muted)] underline hover:text-[var(--color-text)]"
        >
          Uitloggen ({user?.email ?? "ander account"})
        </button>
      </form>
    </div>
  );
}
