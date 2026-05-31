import { invoke } from "@tauri-apps/api/core";

export function savePaneBuffer(
  paneId: string,
  content: string
): Promise<void> {
  return invoke("save_pane_buffer", { paneId, content });
}

export function clearPaneBuffer(paneId: string): Promise<void> {
  return invoke("clear_pane_buffer", { paneId });
}
