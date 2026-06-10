import { useState } from "react";

import { useAuthStore } from "../store/auth";

// Closed-beta gate: a signed-in user without access enters an invite code to
// unlock the app.
export function AccessGate() {
  const redeemCode = useAuthStore((s) => s.redeemCode);
  const signOut = useAuthStore((s) => s.signOut);
  const user = useAuthStore((s) => s.user);
  const accessExpiresAt = useAuthStore((s) => s.accessExpiresAt);

  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Als er een einddatum in het verleden is, kwam de gebruiker hier omdat zijn
  // proefperiode verliep — toon dan andere copy dan bij een eerste bezoek.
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
    <div className="login">
      <form className="login__card" onSubmit={submit}>
        <div className="login__brand">
          <span className="login__logo" />
          <span className="login__name">Vibemind</span>
        </div>
        <h1 className="login__heading">
          {expired ? "Je proefperiode is verlopen" : "Voer je toegangscode in"}
        </h1>
        <p className="login__sub">
          {expired
            ? "Je proefperiode is afgelopen. Heb je een nieuwe code of een licentiecode? Vul die hier in om verder te werken."
            : "Vibemind is in besloten beta. Heb je een toegangscode gekregen, vul die hier in om de app te ontgrendelen."}
        </p>
        <input
          className="login__input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="bv. VIBE-XXXX"
          autoFocus
          autoCapitalize="characters"
          spellCheck={false}
        />
        <button type="submit" className="login__btn" disabled={busy || !code.trim()}>
          {busy ? "Controleren…" : "Ontgrendelen"}
        </button>
        {error && (
          <div className="login__error">
            <strong>Geen toegang.</strong> {error}
          </div>
        )}
        <button
          type="button"
          className="login__link"
          onClick={() => signOut().catch(() => undefined)}
        >
          Uitloggen ({user?.email ?? "ander account"})
        </button>
      </form>
    </div>
  );
}
