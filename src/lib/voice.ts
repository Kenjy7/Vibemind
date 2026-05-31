// Voice-to-text via MediaRecorder + OpenAI Whisper.
// API key (OPENAI_API_KEY) stays in the shell env; only Rust touches it.

import { invoke } from "@tauri-apps/api/core";

export interface VoiceSession {
  // Stop recording and return the transcribed text. May reject with an error.
  stop: () => Promise<string>;
  // Abandon the recording without transcribing.
  abort: () => void;
}

export function isVoiceSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

function pickMimeType(): string {
  // Prefer compact formats Whisper accepts.
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

export async function startVoiceRecording(): Promise<VoiceSession> {
  if (!isVoiceSupported()) {
    throw new Error("MediaRecorder/getUserMedia niet beschikbaar in deze webview");
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickMimeType();
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);
  const chunks: Blob[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  recorder.start();

  function cleanup() {
    for (const t of stream.getTracks()) {
      try {
        t.stop();
      } catch {
        // ignored
      }
    }
  }

  return {
    stop: () =>
      new Promise<string>((resolve, reject) => {
        if (recorder.state === "inactive") {
          cleanup();
          reject(new Error("Recorder was niet actief"));
          return;
        }
        recorder.onstop = async () => {
          cleanup();
          const blob = new Blob(chunks, { type: recorder.mimeType });
          if (blob.size === 0) {
            reject(new Error("Geen audio opgenomen"));
            return;
          }
          try {
            const buffer = await blob.arrayBuffer();
            const bytes = Array.from(new Uint8Array(buffer));
            const text = await invoke<string>("transcribe_audio", {
              audio: bytes,
              mimeType: recorder.mimeType || "audio/webm",
            });
            resolve(text.trim());
          } catch (err) {
            reject(err instanceof Error ? err : new Error(String(err)));
          }
        };
        recorder.stop();
      }),
    abort: () => {
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        // ignored
      }
      cleanup();
    },
  };
}
