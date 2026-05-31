import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";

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
