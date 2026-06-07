import posthog from "posthog-js";

// Product analytics via PostHog (EU). No-op until VITE_POSTHOG_KEY is set, so
// the app runs fine without it. Explicit events only (no autocapture / session
// recording) to keep it privacy-friendly.

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ??
  "https://eu.i.posthog.com";

let enabled = false;

export function initAnalytics(): void {
  if (enabled || !KEY) return;
  posthog.init(KEY, {
    api_host: HOST,
    capture_pageview: false,
    autocapture: false,
    disable_session_recording: true,
    persistence: "localStorage",
  });
  enabled = true;
  track("app_opened", { app: "desktop" });
}

export function identify(userId: string, props?: Record<string, unknown>): void {
  if (!enabled) return;
  posthog.identify(userId, props);
}

export function track(event: string, props?: Record<string, unknown>): void {
  if (!enabled) return;
  posthog.capture(event, { app: "desktop", ...props });
}

export function resetAnalytics(): void {
  if (!enabled) return;
  posthog.reset();
}
