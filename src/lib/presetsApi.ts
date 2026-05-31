import { invoke } from "@tauri-apps/api/core";
import type { PanePreset } from "../types";

export async function listPresets(): Promise<PanePreset[]> {
  const raw = await invoke<unknown>("load_presets");
  if (!Array.isArray(raw)) return [];
  return raw as PanePreset[];
}

export function savePresets(presets: PanePreset[]): Promise<void> {
  return invoke("save_presets", { presets });
}
