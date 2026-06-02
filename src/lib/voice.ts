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
  // WebKit (Tauri's macOS webview) returns broken/empty audio for
  // audio/webm in many builds — Whisper then hallucinates "You" / "Thanks"
  // for the silent or undecodable audio. Try mp4 first; it's the format
  // WebKit's MediaRecorder ships best.
  const candidates = [
    "audio/mp4",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) {
      console.log("[voice] using mime type:", c);
      return c;
    }
  }
  console.warn("[voice] no preferred mime type supported, falling back to default");
  return "";
}

// Below this, Whisper almost certainly received only a container header and
// will hallucinate a one-word transcript. Surface a clear error instead.
const MIN_AUDIO_BYTES = 4000;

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
    console.log("[voice] chunk", e.data?.size ?? 0, "bytes");
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  // Ask MediaRecorder for a chunk every 500ms — exposes a silent mic
  // sooner and avoids browser-specific bugs where the whole recording is
  // dropped if stop() arrives before any internal flush.
  recorder.start(500);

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
          console.log(
            "[voice] total bytes:",
            blob.size,
            "across",
            chunks.length,
            "chunks"
          );
          if (blob.size < MIN_AUDIO_BYTES) {
            reject(
              new Error(
                `Audio is leeg of te kort (${blob.size} bytes). Microfoon staat mogelijk uit of is gemuted — check Systeeminstellingen → Privacy → Microfoon → Vibemind.`
              )
            );
            return;
          }
          try {
            const buffer = await blob.arrayBuffer();
            const bytes = Array.from(new Uint8Array(buffer));
            const text = await invoke<string>("transcribe_audio", {
              audio: bytes,
              mimeType: recorder.mimeType || "audio/mp4",
            });
            const trimmed = text.trim();
            // Whisper's typical silence-hallucinations. Don't inject these.
            const hallucinations = new Set([
              "You",
              "you",
              "Bye",
              "Bye.",
              "Thanks",
              "Thanks.",
              "Thank you.",
              "Thank you",
              "Bye-bye.",
              "Bye-bye",
              ".",
            ]);
            if (hallucinations.has(trimmed)) {
              reject(
                new Error(
                  `Whisper kreeg geen verstaanbare audio (kreeg "${trimmed}" terug). Spreek duidelijker en wat langer — minimum 1-2 seconden.`
                )
              );
              return;
            }
            resolve(trimmed);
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
