import { useEffect } from "react";
import {
  DndContext,
  MouseSensor,
  type DragEndEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core";

import { Sidebar } from "./components/Sidebar";
import { PaneGrid } from "./components/PaneGrid";
import { SkillsPanel } from "./components/SkillsPanel";
import { TopBar } from "./components/TopBar";
import { useStore } from "./store";
import { loadPersisted, startAutosave } from "./store/persist";
import { destroyTerminal, injectInput } from "./lib/terminals";
import type { Skill } from "./types";

export default function App() {
  const hydrated = useStore((s) => s.hydrated);

  useEffect(() => {
    let unsubscribeAutosave: (() => void) | null = null;
    (async () => {
      const initial = await loadPersisted();
      useStore.getState().hydrate(initial);
      unsubscribeAutosave = startAutosave();
    })();

    // Kill terminals whose pane id disappears from the store.
    const unsubscribeTerminals = useStore.subscribe((state, prev) => {
      const prevIds = new Set(prev.panes.map((p) => p.id));
      const currentIds = new Set(state.panes.map((p) => p.id));
      for (const id of prevIds) {
        if (!currentIds.has(id)) destroyTerminal(id);
      }
    });

    return () => {
      if (unsubscribeAutosave) unsubscribeAutosave();
      unsubscribeTerminals();
    };
  }, []);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    if (!overId.startsWith("pane:")) return;
    const paneId = overId.slice("pane:".length);
    const skill = (active.data.current as { skill?: Skill } | undefined)?.skill;
    if (!skill) return;
    // Wrap in bracketed paste mode so REPLs (Claude Code, python, node) treat
    // the whole skill body as a single paste rather than firing on each \n.
    // We deliberately do NOT append \r — the user reviews and submits.
    const PASTE_START = "\x1b[200~";
    const PASTE_END = "\x1b[201~";
    const body = skill.body.replace(/\r?\n/g, "\n");
    injectInput(paneId, `${PASTE_START}${body}${PASTE_END}`);
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className={`app ${hydrated ? "" : "app--loading"}`}>
        <TopBar />
        <div className="app__body">
          <Sidebar />
          <main className="app__main">
            <PaneGrid />
          </main>
          <SkillsPanel />
        </div>
      </div>
    </DndContext>
  );
}
