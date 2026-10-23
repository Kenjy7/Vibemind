import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";

import { usePrefsStore } from "../store/prefs";

type PermState = "unknown" | "granted" | "denied";
let permissionState: PermState = "unknown";

// Avoid spamming the same pane: at most one notification per pane per window.
const THROTTLE_MS = 30_000;
const lastNotifyAt = new Map<string, number>();

async function ensurePermission(): Promise<boolean> {
  if (permissionState === "granted") return true;
  if (permissionState === "denied") return false;
  try {
    if (await isPermissionGranted()) {
      permissionState = "granted";
      return true;
    }
    const result = await requestPermission();
    if (result === "granted") {
      permissionState = "granted";
      return true;
    }
    permissionState = "denied";
    return false;
  } catch (err) {
    console.error("notification permission check failed", err);
    permissionState = "denied";
    return false;
  }
}

export async function notifyPaneReady(
  workspaceName: string,
  paneTitle: string,
  paneId: string
): Promise<void> {
  const prefs = usePrefsStore.getState().notifications;
  if (!prefs.master || !prefs.paneReady) return;
  const now = Date.now();
  const last = lastNotifyAt.get(paneId) ?? 0;
  if (now - last < THROTTLE_MS) return;
  const ok = await ensurePermission();
  if (!ok) return;
  lastNotifyAt.set(paneId, now);
  try {
    sendNotification({
      title: `Vibemind — ${workspaceName}`,
      body: `${paneTitle} is awaiting input`,
    });
  } catch (err) {
    console.error("sendNotification failed", err);
  }
}

// Een agent die op goedkeuring wacht, staat stil tot jij iets doet — dat is
// dringender dan "klaar". Eigen throttle-sleutel, zodat een ready-melding van
// net ervoor deze niet onderdrukt. Valt onder dezelfde paneReady-schakelaar.
export async function notifyPaneApproval(
  workspaceName: string,
  paneTitle: string,
  paneId: string,
  question: string
): Promise<void> {
  const prefs = usePrefsStore.getState().notifications;
  if (!prefs.master || !prefs.paneReady) return;
  const key = `approval:${paneId}`;
  const now = Date.now();
  if (now - (lastNotifyAt.get(key) ?? 0) < THROTTLE_MS) return;
  const ok = await ensurePermission();
  if (!ok) return;
  lastNotifyAt.set(key, now);
  try {
    sendNotification({
      title: `Vibemind — ${workspaceName}`,
      body: question
        ? `${paneTitle} wacht op je goedkeuring: ${question}`
        : `${paneTitle} wacht op je goedkeuring`,
    });
  } catch (err) {
    console.error("sendNotification failed", err);
  }
}

// Limiet-meldingen worden alleen door de LimitController aangeroepen wanneer
// de app geen focus heeft; de 60s-providercooldown in limitDetector.ts
// dedupliceert al, dus hier geen extra throttle.

export async function notifyLimitReached(
  providerLabel: string,
  paneTitle: string | null
): Promise<void> {
  const prefs = usePrefsStore.getState().notifications;
  if (!prefs.master || !prefs.limit) return;
  const ok = await ensurePermission();
  if (!ok) return;
  try {
    sendNotification({
      title: "Vibemind — gebruikslimiet",
      body: paneTitle
        ? `Limiet bereikt voor ${providerLabel} in “${paneTitle}”`
        : `Limiet bereikt voor ${providerLabel}`,
    });
  } catch (err) {
    console.error("sendNotification failed", err);
  }
}

export async function notifyAccountSwitched(
  providerLabel: string,
  accountLabel: string
): Promise<void> {
  const prefs = usePrefsStore.getState().notifications;
  if (!prefs.master || !prefs.limit) return;
  const ok = await ensurePermission();
  if (!ok) return;
  try {
    sendNotification({
      title: "Vibemind — gebruikslimiet",
      body: `Gewisseld naar account “${accountLabel}” (${providerLabel})`,
    });
  } catch (err) {
    console.error("sendNotification failed", err);
  }
}
