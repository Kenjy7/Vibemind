import { invoke } from "@tauri-apps/api/core";
import type { PersistedState } from "../types";
import { useStore } from "./index";

export async function loadPersisted(): Promise<PersistedState | null> {
  try {
    const raw = await invoke<unknown>("load_state");
    if (!raw || typeof raw !== "object") return null;
    return raw as PersistedState;
  } catch (err) {
    console.error("loadPersisted failed", err);
    return null;
  }
}

let saveTimer: number | null = null;
let lastSerialized = "";

type SaveListener = (info: { ok: boolean; at: number; error?: unknown }) => void;
const listeners = new Set<SaveListener>();

export function onSaveEvent(fn: SaveListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

async function performSave(): Promise<boolean> {
  const snapshot = useStore.getState().snapshot();
  const serialized = JSON.stringify(snapshot);
  if (serialized === lastSerialized) return false;
  try {
    await invoke("save_state", { state: snapshot });
    lastSerialized = serialized;
    listeners.forEach((fn) => fn({ ok: true, at: Date.now() }));
    return true;
  } catch (err) {
    console.error("save_state failed", err);
    listeners.forEach((fn) => fn({ ok: false, at: Date.now(), error: err }));
    throw err;
  }
}

/**
 * Force an immediate save, cancelling any pending debounced save.
 * Use after critical user actions (add/edit/delete skill, etc.) so the change
 * is on disk before the user can quit the app.
 */
export async function saveNow(): Promise<void> {
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  await performSave();
}

export function startAutosave() {
  return useStore.subscribe((state) => {
    if (!state.hydrated) return;
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      performSave().catch(() => undefined);
    }, 250);
  });
}
