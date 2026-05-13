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

export function startAutosave() {
  return useStore.subscribe((state) => {
    if (!state.hydrated) return;
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(async () => {
      const snapshot = useStore.getState().snapshot();
      const serialized = JSON.stringify(snapshot);
      if (serialized === lastSerialized) return;
      lastSerialized = serialized;
      try {
        await invoke("save_state", { state: snapshot });
      } catch (err) {
        console.error("save_state failed", err);
      }
    }, 400);
  });
}
