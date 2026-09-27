import { useCallback, useEffect, useRef, useState } from "react";

import { useStore } from "../store";
import { startRun } from "../lib/runner";
import {
  isVoiceSupported,
  startVoiceRecording,
  type VoiceSession,
} from "../lib/voice";

type Phase = "idle" | "recording" | "transcribing" | "error";

interface Props {
  onClose: () => void;
}

export function VoiceOverlay({ onClose }: Props) {
  const focusedPaneId = useStore((s) => s.focusedPaneId);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<VoiceSession | null>(null);

  const cancel = useCallback(() => {
    sessionRef.current?.abort();
    sessionRef.current = null;
    onClose();
  }, [onClose]);

  const submit = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    setPhase("transcribing");
    try {
      const text = await session.stop();
      sessionRef.current = null;
      if (text && focusedPaneId) {
        // Ook ingesproken prompts horen in het journaal — en krijgen zo een
        // terugdraaipunt. Label = de eerste woorden, zodat de rij leesbaar is.
        void startRun({
          paneId: focusedPaneId,
          source: "manual",
          label: text.slice(0, 60).trim() || "Ingesproken prompt",
          body: text,
          waitReady: false,
        });
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      setPhase("error");
    }
  }, [focusedPaneId, onClose]);

  useEffect(() => {
    if (!isVoiceSupported()) {
      setError("MediaRecorder niet beschikbaar in deze webview.");
      setPhase("error");
      return;
    }
    if (!focusedPaneId) {
      setError("Geen pane geselecteerd — klik eerst op een pane.");
      setPhase("error");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const session = await startVoiceRecording();
        if (cancelled) {
          session.abort();
          return;
        }
        sessionRef.current = session;
        setPhase("recording");
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        // Common reason on macOS first run: mic permission was just denied
        if (msg.includes("not allowed") || msg.includes("denied")) {
          setError(
            "Microfoon-toegang geweigerd. Geef Vibemind permissie via Systeeminstellingen → Privacy & beveiliging → Microfoon."
          );
        } else {
          setError(msg);
        }
        setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
      sessionRef.current?.abort();
      sessionRef.current = null;
    };
  }, [focusedPaneId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
        return;
      }
      if (e.key === "Enter" && !e.shiftKey && phase === "recording") {
        e.preventDefault();
        void submit();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cancel, submit, phase]);

  return (
    <div className="modal-backdrop" onClick={cancel}>
      <div className="modal modal--voice" onClick={(e) => e.stopPropagation()}>
        <div className="voice">
          <div
            className={`voice__mic ${
              phase === "recording" ? "voice__mic--live" : ""
            }`}
          >
            {phase === "transcribing" ? "⏳" : "🎙"}
          </div>
          <div className="voice__hint">
            {phase === "idle" && "Mic openen…"}
            {phase === "recording" && "Spreken… Enter om te transcriberen, Esc om af te breken"}
            {phase === "transcribing" && "Versturen naar Whisper…"}
            {phase === "error" && "Er ging iets mis"}
          </div>
          {phase === "recording" && (
            <div className="voice__transcript">
              <span className="voice__placeholder">
                Spreek je prompt uit. Whisper zet het straks om naar tekst.
              </span>
            </div>
          )}
          {error && <div className="modal__error">{error}</div>}
          <div className="voice__footer">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={cancel}
            >
              {phase === "error" ? "Close" : "Cancel"}
            </button>
            {phase === "recording" && (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => void submit()}
              >
                Transcribe & inject
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
