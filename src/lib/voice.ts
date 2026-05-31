// Thin wrapper around the browser SpeechRecognition API. On Tauri/macOS this
// uses Apple's on-device speech recognition via WKWebView.
//
// The API isn't in the TS DOM lib, so we use a few `any`s deliberately.

export interface VoiceSession {
  stop: () => void;
  abort: () => void;
}

export interface VoiceCallbacks {
  onInterim?: (text: string) => void;
  onFinal?: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}

export function isVoiceSupported(): boolean {
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startVoice(
  cb: VoiceCallbacks,
  lang?: string
): VoiceSession | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => any;
    webkitSpeechRecognition?: new () => any;
  };
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SR) {
    cb.onError?.("Speech recognition not available in this build");
    return null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rec: any = new SR();
  rec.lang = lang ?? navigator.language ?? "en-US";
  rec.continuous = true;
  rec.interimResults = true;

  let finalText = "";

  rec.onresult = (event: any) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const chunk = result[0].transcript;
      if (result.isFinal) finalText += chunk;
      else interim += chunk;
    }
    cb.onInterim?.((finalText + interim).trimStart());
  };

  rec.onerror = (e: any) => {
    cb.onError?.(String(e.error ?? e.message ?? "voice error"));
  };

  rec.onend = () => {
    const text = finalText.trim();
    if (text) cb.onFinal?.(text);
    cb.onEnd?.();
  };

  try {
    rec.start();
  } catch (err) {
    cb.onError?.(err instanceof Error ? err.message : String(err));
    return null;
  }

  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        // already stopped
      }
    },
    abort: () => {
      try {
        rec.abort();
      } catch {
        // already aborted
      }
    },
  };
}
