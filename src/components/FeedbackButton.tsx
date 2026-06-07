import { useState } from "react";

import { submitFeedback } from "../lib/feedback";
import { track } from "../lib/analytics";

// Self-contained Feedback button + modal for beta testers.
export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setOpen(false);
    setMessage("");
    setEmail("");
    setDone(false);
    setError(null);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const m = message.trim();
    if (!m || busy) return;
    setBusy(true);
    setError(null);
    try {
      await submitFeedback(m, email);
      track("feedback_sent");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn btn--ghost btn--small"
        title="Feedback geven"
        onClick={() => setOpen(true)}
      >
        Feedback
      </button>
      {open && (
        <div className="modal-backdrop" onClick={close}>
          <form
            className="modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={send}
          >
            <div className="modal__header">
              <h2 className="modal__title">Feedback</h2>
              <button type="button" className="modal__close" onClick={close}>
                ×
              </button>
            </div>
            {done ? (
              <div className="modal__body">
                <p>Bedankt! Je feedback is verstuurd. 🙏</p>
              </div>
            ) : (
              <div className="modal__body">
                <label className="field">
                  <span className="field__label">Wat wil je kwijt?</span>
                  <textarea
                    className="field__input field__input--mono"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Bug, idee, wat je mist…"
                    rows={6}
                    autoFocus
                  />
                </label>
                <label className="field">
                  <span className="field__label">
                    E-mail (optioneel, voor terugkoppeling)
                  </span>
                  <input
                    className="field__input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jij@example.com"
                  />
                </label>
              </div>
            )}
            {error && <div className="modal__error">{error}</div>}
            <div className="modal__footer">
              <div className="modal__footer-right">
                {done ? (
                  <button type="button" className="btn btn--cta" onClick={close}>
                    Sluiten
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="btn btn--cta"
                    disabled={!message.trim() || busy}
                  >
                    {busy ? "Versturen…" : "Versturen"}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
