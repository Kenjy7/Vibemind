import { useEffect, useState } from "react";

import { useAccountsStore } from "../store/accounts";
import { useAuthStore } from "../store/auth";
import { useStore } from "../store";

// Eenmalige prompt bij het openen van de app: koppel je eigen Claude-account
// (abonnement-login of API-key) aan jouw Vibemind-gebruiker. Verschijnt
// zolang er voor deze gebruiker nog geen Anthropic-account gekoppeld is —
// credentials zijn per gebruiker gescheiden, dus iedereen koppelt zijn eigen
// account.

interface Props {
  onClose: () => void;
  // Opent Instellingen → API-keys & accounts voor de API-key-route.
  onOpenSettings: () => void;
}

export function ClaudeSetupModal({ onClose, onOpenSettings }: Props) {
  const add = useAccountsStore((s) => s.add);
  const addPane = useStore((s) => s.addPane);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const markClaudeLinked = useAuthStore((s) => s.markClaudeLinked);
  const userName = useAuthStore(
    (s) =>
      (s.user?.user_metadata?.user_name as string | undefined) ??
      s.user?.email?.split("@")[0] ??
      null
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function loginWithSubscription() {
    if (!activeWorkspaceId || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Eerste Anthropic-account van deze gebruiker → wordt meteen actief.
      await add("anthropic", "Mijn Claude", "login");
      addPane(activeWorkspaceId, {
        command: "claude",
        title: "login · Claude",
      });
      void markClaudeLinked("login");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal__header">
          <h2 className="modal__title">Koppel je Claude-account</h2>
          <button type="button" className="modal__close" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="settings__section-sub">
          {userName ? `Hoi ${userName}! ` : ""}
          Koppel eenmalig je eigen Claude-account aan je Vibemind-profiel.
          Accounts en keys worden per gebruiker gescheiden bewaard — iemand
          anders die deze app gebruikt, werkt dus nooit via jouw account.
        </p>
        <div className="claude-setup__actions">
          <button
            type="button"
            className="btn btn--cta"
            disabled={busy || !activeWorkspaceId}
            onClick={() => void loginWithSubscription()}
          >
            {busy ? "Bezig…" : "Inloggen met Claude-abonnement"}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
          >
            Ik gebruik een API-key
          </button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Later
          </button>
        </div>
        <p className="settings__key-hint">
          Bij "Inloggen met Claude-abonnement" opent een terminal-pane — run
          daar <code>/login</code> en volg de stappen. Je login wordt bewaard;
          de volgende keer hoef je niets meer te doen.
        </p>
        {error && <div className="modal__error">{error}</div>}
      </div>
    </div>
  );
}
