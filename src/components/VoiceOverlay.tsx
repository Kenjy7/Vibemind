import { useCallback, useEffect, useRef, useState } from "react";

import { useStore } from "../store";
import { injectSkill } from "../lib/terminals";
import { isVoiceSupported, startVoice, type VoiceSession } from "../lib/voice";

interface Props {
  onClose: () => void;
}

export function VoiceOverlay({ onClose }: Props) {
  const focusedPaneId = useStore((s) => s.focusedPaneId);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const sessionRef = useRef<VoiceSession | null>(null);

  const cancel = useCallback(() => {
    sessionRef.current?.abort();
    sessionRef.current = null;
    onClose();
  }, [onClose]);

  const submit = useCallback(() => {
    const text = transcript.trim();
    sessionRef.current?.stop();
    sessionRef.current = null;
    if (text && focusedPaneId) {
      injectSkill(focusedPaneId, text);
    }
    onClose();
  }, [transcript, focusedPaneId, onClose]);

  useEffect(() => {
    if (!isVoiceSupported()) {
      setError("Voice input is not available on this platform");
      return;
    }
    const session = startVoice({
      onInterim: (text) => setTranscript(text),
      onError: (msg) => {
        setError(msg);
        setListening(false);
      },
      onEnd: () => setListening(false),
    });
    if (!session) return;
    sessionRef.current = session;
    setListening(true);
    return () => {
      session.abort();
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submit();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cancel, submit]);

  return (
    <div className="modal-backdrop" onClick={cancel}>
      <div
        className="modal modal--voice"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="voice">
          <div className={`voice__mic ${listening ? "voice__mic--live" : ""}`}>
            🎙
          </div>
          <div className="voice__hint">
            {!focusedPaneId
              ? "No pane focused — click one first"
              : listening
              ? "Listening — Enter to inject, Esc to cancel"
              : "Stopped"}
          </div>
          <div className="voice__transcript">
            {transcript ? (
              transcript
            ) : (
              <span className="voice__placeholder">Say something…</span>
            )}
          </div>
          {error && <div className="modal__error">{error}</div>}
          <div className="voice__footer">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={cancel}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={submit}
              disabled={!focusedPaneId || !transcript.trim()}
            >
              Inject
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
