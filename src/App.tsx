import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import {
  DndContext,
  MouseSensor,
  type DragEndEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { listen } from "./lib/tauri";
import type { UnlistenFn } from "@tauri-apps/api/event";

import { Sidebar } from "./components/Sidebar";
import { ConfirmProvider } from "./components/ConfirmModal";
import { LoginScreen } from "./components/LoginScreen";
import { PaneGrid } from "./components/PaneGrid";
import { SkillsPanel } from "./components/SkillsPanel";
import { SkillPicker } from "./components/SkillPicker";
import { PresetEditor } from "./components/PresetEditor";
import { TaskDrawer } from "./components/TaskDrawer";
import { TopBar } from "./components/TopBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { VoiceOverlay } from "./components/VoiceOverlay";
import { FileExplorer } from "./components/FileExplorer";
import { AccessGate } from "./components/AccessGate";
import { TrialBanner } from "./components/TrialBanner";
import { Onboarding } from "./components/Onboarding";
import { SettingsModal } from "./components/SettingsModal";
import { identify } from "./lib/analytics";

// CodeMirror is heavy; only load the editor (and it) when a file is opened.
const FileEditor = lazy(() =>
  import("./components/FileEditor").then((m) => ({ default: m.FileEditor }))
);
import { useStore } from "./store";
import { useAuthStore } from "./store/auth";
import { startSync, stopSync } from "./store/sync";
import {
  bootstrapPresets,
  bootstrapSkills,
  bootstrapTasks,
  loadPersisted,
  startAutosave,
} from "./store/persist";
import { destroyTerminal, injectSkill, subscribeIdle } from "./lib/terminals";
import { clearPaneBuffer } from "./lib/paneBuffer";
import { notifyPaneReady } from "./lib/notify";
import { registerFsRoots } from "./lib/fs";
import type { Skill, Task, TaskStatus } from "./types";

export default function App() {
  const hydrated = useStore((s) => s.hydrated);
  const workspaceCount = useStore((s) => s.workspaces.length);
  const authStatus = useAuthStore((s) => s.status);
  const authUserId = useAuthStore((s) => s.user?.id ?? null);
  const hasAccess = useAuthStore((s) => s.hasAccess);
  const bootstrapAuth = useAuthStore((s) => s.bootstrap);
  const refreshAccess = useAuthStore((s) => s.refreshAccess);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [presetEditorOpen, setPresetEditorOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Identify the user for retention analytics (no-op without a PostHog key).
  useEffect(() => {
    if (authStatus === "signed-in" && authUserId) {
      identify(authUserId);
    }
  }, [authStatus, authUserId]);

  // Houd de fs-allowlist in de backend in sync met de workspace-mappen. De
  // bestandenverkenner/editor mogen alleen binnen deze roots lezen/schrijven.
  // Join-string als dependency zodat de effect niet bij elke render herloopt.
  const workspaceRoots = useStore((s) =>
    s.workspaces
      .map((w) => w.cwd)
      .filter((c): c is string => !!c)
      .join("\n")
  );
  useEffect(() => {
    const roots = workspaceRoots.split("\n").filter(Boolean);
    if (roots.length === 0) return;
    registerFsRoots(roots).catch((err) =>
      console.error("registerFsRoots failed", err)
    );
  }, [workspaceRoots]);

  // First run: guide a new tester through setup once.
  useEffect(() => {
    if (
      hydrated &&
      authStatus === "signed-in" &&
      hasAccess &&
      workspaceCount === 0 &&
      !localStorage.getItem("vibemind-onboarded")
    ) {
      setOnboardingOpen(true);
    }
  }, [hydrated, authStatus, hasAccess, workspaceCount]);

  useEffect(() => {
    bootstrapAuth().catch((err) =>
      console.error("auth bootstrap failed", err)
    );
  }, [bootstrapAuth]);

  // Start cloud sync alleen met geldige toegang; stop op sign-out of zodra de
  // proefperiode verloopt. Zonder geldige toegang weigert de RLS de data toch,
  // dus syncen zou enkel foutmeldingen opleveren.
  useEffect(() => {
    if (authStatus !== "signed-in" || !hasAccess) return;
    startSync().catch((err) => console.error("startSync failed", err));
    return () => stopSync();
  }, [authStatus, hasAccess]);

  // Hercontroleer de toegang wanneer het venster opnieuw focus krijgt, zodat een
  // proefperiode die tijdens een lange sessie verloopt de AccessGate doet
  // verschijnen zonder dat de gebruiker moet herstarten.
  useEffect(() => {
    if (authStatus !== "signed-in") return;
    function onFocus() {
      refreshAccess().catch(() => undefined);
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [authStatus, refreshAccess]);

  useEffect(() => {
    let unsubscribeAutosave: (() => void) | null = null;
    (async () => {
      const initial = await loadPersisted();
      const [skills, tasks, presets] = await Promise.all([
        bootstrapSkills(initial),
        bootstrapTasks(),
        bootstrapPresets(),
      ]);
      useStore.getState().hydrate(initial, skills, tasks, presets);
      unsubscribeAutosave = startAutosave();
    })();

    // Kill terminals whose pane id disappears from the store.
    const unsubscribeTerminals = useStore.subscribe((state, prev) => {
      const prevIds = new Set(prev.panes.map((p) => p.id));
      const currentIds = new Set(state.panes.map((p) => p.id));
      for (const id of prevIds) {
        if (!currentIds.has(id)) {
          destroyTerminal(id);
          clearPaneBuffer(id).catch(() => undefined);
        }
      }
    });

    let unlistenTasks: UnlistenFn | null = null;
    (async () => {
      unlistenTasks = await listen("tasks:changed", () => {
        useStore.getState().refreshTasksFromDisk();
      });
    })();

    const unsubscribeIdle = subscribeIdle((ids) => {
      const state = useStore.getState();
      const prev = state.idlePaneIds;
      const newlyIdle: string[] = [];
      for (const id of ids) {
        if (!prev.has(id)) newlyIdle.push(id);
      }
      state.setIdlePaneIds(ids);
      // Only notify when the user is in another app — they can already see
      // the ready badge when Vibemind has focus.
      if (newlyIdle.length === 0 || document.hasFocus()) return;
      for (const paneId of newlyIdle) {
        const pane = state.panes.find((p) => p.id === paneId);
        if (!pane) continue;
        const ws = state.workspaces.find((w) => w.id === pane.workspaceId);
        if (!ws) continue;
        notifyPaneReady(ws.name, pane.title, paneId).catch((err) =>
          console.error("notifyPaneReady failed", err)
        );
      }
    });

    return () => {
      if (unsubscribeAutosave) unsubscribeAutosave();
      unsubscribeTerminals();
      unsubscribeIdle();
      if (unlistenTasks) unlistenTasks();
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      // Don't hijack shortcuts while another modal (e.g. SkillEditor) owns input.
      const otherModalOpen =
        !pickerOpen &&
        !voiceOpen &&
        !settingsOpen &&
        document.querySelector(".modal") !== null;
      if (otherModalOpen) return;

      if (e.key === ",") {
        e.preventDefault();
        setSettingsOpen((open) => !open);
        return;
      }
      if (settingsOpen) return;

      const state = useStore.getState();
      const wsId = state.activeWorkspaceId;

      if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        setPickerOpen((open) => !open);
        return;
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setVoiceOpen((open) => !open);
        return;
      }
      if (pickerOpen || voiceOpen) return;

      if (e.key === "j" || e.key === "J") {
        e.preventDefault();
        state.setTaskDrawerOpen(!state.taskDrawerOpen);
        return;
      }
      if (e.key === "f" || e.key === "F") {
        if (!state.focusedPaneId) return;
        e.preventDefault();
        state.setSearchActivePane(
          state.searchActivePaneId === state.focusedPaneId
            ? null
            : state.focusedPaneId
        );
        return;
      }

      if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        if (!wsId) return;
        if (e.shiftKey) {
          state.addPane(wsId, { command: "", title: "shell" });
        } else {
          state.addPane(wsId, { command: "claude" });
        }
        return;
      }
      if (e.key === "w" || e.key === "W") {
        e.preventDefault();
        if (state.focusedPaneId) state.removePane(state.focusedPaneId);
        return;
      }
      if (e.key === "[" || e.key === "]") {
        e.preventDefault();
        state.focusNextPane(e.key === "]" ? 1 : -1);
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const ws = state.workspaces[idx];
        if (ws) {
          e.preventDefault();
          state.setActiveWorkspace(ws.id);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickerOpen, voiceOpen, settingsOpen]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    const data = active.data.current as
      | { kind?: "skill"; skill?: Skill }
      | { kind?: "task"; task?: Task }
      | undefined;

    if (overId.startsWith("pane:")) {
      const paneId = overId.slice("pane:".length);
      if (data?.kind === "task" && "task" in data && data.task) {
        injectSkill(paneId, data.task.body);
        // Mark before the save+watcher round-trip so refreshTasksFromDisk
        // doesn't treat our own drop as a new MCP assignment.
        useStore.getState().markTaskInjected(data.task.id, paneId);
        useStore.getState().assignTaskToPane(data.task.id, paneId);
        return;
      }
      if (data?.kind === "skill" && "skill" in data && data.skill) {
        injectSkill(paneId, data.skill.body);
        return;
      }
      // Backwards compat: legacy skill drag without kind field.
      const skill = (active.data.current as { skill?: Skill } | undefined)
        ?.skill;
      if (skill) injectSkill(paneId, skill.body);
      return;
    }

    if (overId.startsWith("task-col:")) {
      const status = overId.slice("task-col:".length) as TaskStatus;
      if (data?.kind === "task" && "task" in data && data.task) {
        useStore.getState().setTaskStatus(data.task.id, status);
      }
    }
  }

  let inner: ReactNode;
  if (authStatus === "loading") {
    inner = <div className="app app--loading" />;
  } else if (authStatus !== "signed-in") {
    inner = <LoginScreen />;
  } else if (!hasAccess) {
    inner = <AccessGate />;
  } else {
    inner = (
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className={`app ${hydrated ? "" : "app--loading"}`}>
          <TopBar
            onOpenVoice={() => setVoiceOpen(true)}
            onEditPresets={() => setPresetEditorOpen(true)}
            filesOpen={filesOpen}
            onToggleFiles={() => setFilesOpen((v) => !v)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
          <div className="app__body">
            <Sidebar />
            {filesOpen && (
              <FileExplorer
                onOpenFile={setEditingFile}
                activePath={editingFile}
              />
            )}
            <main className="app__main">
              <PaneGrid />
              <TaskDrawer />
            </main>
            <SkillsPanel />
          </div>
          {pickerOpen && <SkillPicker onClose={() => setPickerOpen(false)} />}
          {settingsOpen && (
            <SettingsModal
              onClose={() => setSettingsOpen(false)}
              onOpenGuide={() => setOnboardingOpen(true)}
            />
          )}
          {voiceOpen && <VoiceOverlay onClose={() => setVoiceOpen(false)} />}
          {presetEditorOpen && (
            <PresetEditor onClose={() => setPresetEditorOpen(false)} />
          )}
          {editingFile && (
            <Suspense fallback={null}>
              <FileEditor
                path={editingFile}
                onClose={() => setEditingFile(null)}
              />
            </Suspense>
          )}
          {onboardingOpen && (
            <Onboarding
              onClose={() => {
                localStorage.setItem("vibemind-onboarded", "1");
                setOnboardingOpen(false);
              }}
            />
          )}
        </div>
      </DndContext>
    );
  }

  return (
    <ConfirmProvider>
      <UpdateBanner />
      <TrialBanner />
      {inner}
    </ConfirmProvider>
  );
}
