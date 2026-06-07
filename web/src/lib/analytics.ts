import posthog from "posthog-js";

// Product analytics via PostHog (EU). No-op until VITE_POSTHOG_KEY is set.

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ??
  "https://eu.i.posthog.com";

let enabled = false;

export function initAnalytics(): void {
  if (enabled || !KEY) return;
  posthog.init(KEY, {
    api_host: HOST,
    capture_pageview: true,
    autocapture: false,
    disable_session_recording: true,
    persistence: "localStorage",
  });
  enabled = true;
  track("app_opened", { app: "web" });
}

export function identify(userId: string, props?: Record<string, unknown>): void {
  if (!enabled) return;
  posthog.identify(userId, props);
}

export function track(event: string, props?: Record<string, unknown>): void {
  if (!enabled) return;
  posthog.capture(event, { app: "web", ...props });
}

export function resetAnalytics(): void {
  if (!enabled) return;
  posthog.reset();
}
