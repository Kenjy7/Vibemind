import { invoke } from "./tauri";

export function savePaneBuffer(
  paneId: string,
  content: string
): Promise<void> {
  return invoke("save_pane_buffer", { paneId, content });
}

export function clearPaneBuffer(paneId: string): Promise<void> {
  return invoke("clear_pane_buffer", { paneId });
}

// Alle scrollback-buffers wissen — bij een gebruikerswissel kunnen die
// gevoelige terminal-output van de vorige gebruiker bevatten.
export function clearAllPaneBuffers(): Promise<void> {
  return invoke("clear_all_pane_buffers");
}
