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
          label: text.slice(0, 60).trim() || "Spoken prompt",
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
      setError("MediaRecorder is not available in this webview.");
      setPhase("error");
      return;
    }
    if (!focusedPaneId) {
      setError("No pane selected. Click a pane first.");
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
            "Microphone access denied. Give Vibemind permission in System Settings → Privacy & Security → Microphone."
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
            {phase === "idle" && "Opening mic…"}
            {phase === "recording" && "Speaking… Enter to transcribe, Esc to cancel"}
            {phase === "transcribing" && "Sending to Whisper…"}
            {phase === "error" && "Something went wrong"}
          </div>
          {phase === "recording" && (
            <div className="voice__transcript">
              <span className="voice__placeholder">
                Speak your prompt. Whisper turns it into text.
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
