// Safe wrappers around the Tauri runtime so the app degrades gracefully in a
// plain browser (vibemind.jukecoding.be) where the desktop runtime is absent.
//
// The raw `invoke` from @tauri-apps/api reads window.__TAURI_INTERNALS__, which
// is undefined on the web → "Cannot read properties of undefined (reading
// 'invoke')". These wrappers detect that and reject/no-op cleanly instead, so a
// stray Tauri call can't crash the whole app.

import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import {
  listen as tauriListen,
  type EventCallback,
  type UnlistenFn,
} from "@tauri-apps/api/event";

import { demoInvoke, demoListen, isDemo } from "./demo";

export function isTauri(): boolean {
  return (
    typeof window !== "undefined" &&
    ("isTauri" in window || "__TAURI_INTERNALS__" in window)
  );
}

export class TauriUnavailableError extends Error {
  constructor(cmd: string) {
    super(`Tauri command "${cmd}" is unavailable in the browser`);
    this.name = "TauriUnavailableError";
  }
}

export function invoke<T>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  // Demo-modus (productvideo's): de nep-backend vangt alle commando's op.
  if (isDemo()) return demoInvoke<T>(cmd, args);
  if (!isTauri()) return Promise.reject(new TauriUnavailableError(cmd));
  return tauriInvoke<T>(cmd, args);
}

// On the web there are no Tauri events; hand back a no-op unlisten.
export function listen<T>(
  event: string,
  handler: EventCallback<T>
): Promise<UnlistenFn> {
  // Demo-modus: events lopen via de in-memory bus (o.a. pty:<id>:data).
  if (isDemo()) return demoListen(event, handler as (e: unknown) => void);
  if (!isTauri()) return Promise.resolve(() => undefined);
  return tauriListen<T>(event, handler);
}
