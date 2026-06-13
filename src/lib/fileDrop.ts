// OS file-drops (screenshots, bestanden uit Verkenner) naar terminal-panes.
//
// De Tauri-webview onderschept native drag & drop standaard (dragDropEnabled),
// waardoor HTML5 drop-events — en dus xterm.js — nooit een file-drop zien. We
// luisteren daarom op Tauri's eigen drag-drop event, zoeken via de
// cursorpositie de pane onder de drop en plakken de paden in die PTY, net
// zoals een gewone terminal dat doet.

import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { PhysicalPosition } from "@tauri-apps/api/dpi";

import { isTauri } from "./tauri";
import { pastePaths } from "./terminals";
import { useStore } from "../store";

// Tauri levert fysieke pixels; elementFromPoint verwacht CSS-pixels.
function paneAt(position: PhysicalPosition): HTMLElement | null {
  const scale = window.devicePixelRatio || 1;
  const el = document.elementFromPoint(position.x / scale, position.y / scale);
  return el?.closest<HTMLElement>("[data-pane-id]") ?? null;
}

let highlighted: HTMLElement | null = null;
function highlight(el: HTMLElement | null) {
  if (highlighted === el) return;
  highlighted?.classList.remove("pane--filedrop");
  el?.classList.add("pane--filedrop");
  highlighted = el;
}

export async function startFileDropListener(): Promise<() => void> {
  if (!isTauri()) return () => undefined;

  const unlisten = await getCurrentWebview().onDragDropEvent((event) => {
    const payload = event.payload;
    if (payload.type === "over") {
      highlight(paneAt(payload.position));
      return;
    }
    if (payload.type === "drop") {
      const target = paneAt(payload.position);
      highlight(null);
      // Buiten een pane gedropt? Val terug op de gefocuste pane, zoals een
      // normale terminal waar het hele venster droppable is.
      const paneId =
        target?.dataset.paneId ?? useStore.getState().focusedPaneId;
      if (paneId && payload.paths.length > 0) {
        useStore.getState().setFocusedPane(paneId);
        pastePaths(paneId, payload.paths);
      }
      return;
    }
    // enter / leave / cancel
    highlight(null);
  });

  return () => {
    highlight(null);
    unlisten();
  };
}
