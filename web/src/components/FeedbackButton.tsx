import { useState } from "react";

import { submitFeedback } from "../lib/feedback";
import { track } from "../lib/analytics";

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

  const inputCls =
    "w-full rounded-md border border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md border border-[var(--color-line)] px-2 py-1 text-xs text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-text)]"
      >
        Feedback
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm"
          onClick={close}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={send}
            className="flex w-full max-w-[480px] flex-col gap-3 rounded-xl border border-[var(--color-line)] bg-[var(--color-bg-elev)] p-6 shadow-2xl"
          >
            <h2 className="text-base font-semibold">Feedback</h2>
            {done ? (
              <p className="text-sm text-[var(--color-text-muted)]">
                Thanks! Your feedback has been sent. 🙏
              </p>
            ) : (
              <>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={6}
                  autoFocus
                  placeholder="Bug, idea, something you miss…"
                  className={inputCls}
                />
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email (optional, so we can get back to you)"
                  className={inputCls}
                />
              </>
            )}
            {error && (
              <div className="rounded-md border-l-4 border-[var(--color-danger)] bg-[var(--color-danger)]/10 p-2 text-xs text-[#fca5a5]">
                {error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              {done ? (
                <button
                  type="button"
                  onClick={close}
                  className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[#062018]"
                >
                  Close
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!message.trim() || busy}
                  className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[#062018] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? "Sending…" : "Send"}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </>
  );
}
