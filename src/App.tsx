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
import { SettingsModal, type Section } from "./components/SettingsModal";
import { LimitController } from "./components/LimitController";
import { RunController } from "./components/RunController";
import { FlowController } from "./components/FlowController";
import { ClaudeSetupModal } from "./components/ClaudeSetupModal";
import { identify } from "./lib/analytics";

// CodeMirror is heavy; only load the editor (and it) when a file is opened.
const FileEditor = lazy(() =>
  import("./components/FileEditor").then((m) => ({ default: m.FileEditor }))
);
import { useStore } from "./store";
import { useAuthStore, waitForAuthResolved } from "./store/auth";
import { useAccountsStore } from "./store/accounts";
import { startSync, stopSync } from "./store/sync";
import {
  bootstrapFlows,
  bootstrapPresets,
  bootstrapSkills,
  bootstrapTasks,
  loadPersisted,
  purgeLocalUserData,
  startAutosave,
} from "./store/persist";
import { destroyTerminal, subscribeIdle } from "./lib/terminals";
import { registerMcpTaskInjector, startAutoFix, startRun } from "./lib/runner";
import { paneWaitsForApproval, startRunWatcher } from "./lib/runWatcher";
import { subscribePaneState } from "./lib/paneStateDetector";
import { startFlowRunner, startFlow } from "./lib/flowRunner";
import { useRunsStore } from "./store/runs";
import { startFileDropListener } from "./lib/fileDrop";
import { clearPaneBuffer } from "./lib/paneBuffer";
import { notifyPaneApproval, notifyPaneReady } from "./lib/notify";
import { registerFsRoots } from "./lib/fs";
import { autoSetupChecks } from "./lib/checks";
import type { Bundle, Flow, Skill, Task, TaskStatus } from "./types";
import { buildBundlePrompt } from "./lib/bundles";

// Onboarding-status per gebruiker, zodat een nieuwe gebruiker op dezelfde
// machine zijn eigen eerste-keer-flow krijgt.
const onboardKey = (uid: string) => `vibemind-onboarded:${uid}`;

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
  const [settingsSection, setSettingsSection] = useState<Section | undefined>();
  const [claudeSetupDismissed, setClaudeSetupDismissed] = useState(false);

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
    // Nieuw gekoppelde projectmap: stel build/types/tests meteen voor, zodat
    // verificatie werkt zonder eerst de projectinstellingen in te duiken.
    for (const ws of useStore.getState().workspaces) {
      if (ws.cwd && ws.checks === undefined) {
        autoSetupChecks(ws.id).catch((err) =>
          console.error("autoSetupChecks failed", err)
        );
      }
    }
  }, [workspaceRoots]);

  // Provider-accounts zijn per gebruiker gescoped (set_credential_scope in de
  // auth-flow) — herlaad de metadata zodra duidelijk is wié er is ingelogd.
  useEffect(() => {
    if (authStatus === "signed-in" && hasAccess) {
      void useAccountsStore.getState().refresh();
    }
  }, [authStatus, hasAccess, authUserId]);

  // Sla in Supabase op dat deze gebruiker zijn Claude-account gekoppeld heeft
  // (login of key), zodat die status de gebruiker volgt.
  const claudeLinkedKind = useAccountsStore((s) => {
    const a = s.accounts.find(
      (acc) => acc.provider === "anthropic" && (acc.kind === "login" || acc.hasKey)
    );
    return a ? a.kind : null;
  });
  useEffect(() => {
    if (authStatus !== "signed-in" || !claudeLinkedKind) return;
    void useAuthStore.getState().markClaudeLinked(claudeLinkedKind);
  }, [authStatus, claudeLinkedKind]);

  // Eenmalige Claude-koppel-prompt bij het openen: zolang deze gebruiker nog
  // geen Anthropic-account heeft, vragen we om in te loggen (of een key).
  const accountsLoaded = useAccountsStore((s) => s.loaded);
  const hasAnthropicAccount = useAccountsStore((s) =>
    s.accounts.some((a) => a.provider === "anthropic")
  );
  const showClaudeSetup =
    hydrated &&
    authStatus === "signed-in" &&
    hasAccess &&
    workspaceCount > 0 &&
    accountsLoaded &&
    !hasAnthropicAccount &&
    !claudeSetupDismissed &&
    !onboardingOpen &&
    !settingsOpen;

  // First run: guide a new tester through setup once (per gebruiker).
  useEffect(() => {
    if (
      hydrated &&
      authStatus === "signed-in" &&
      hasAccess &&
      workspaceCount === 0 &&
      authUserId &&
      !localStorage.getItem(onboardKey(authUserId))
    ) {
      setOnboardingOpen(true);
    }
  }, [hydrated, authStatus, hasAccess, workspaceCount, authUserId]);

  useEffect(() => {
    bootstrapAuth().catch((err) =>
      console.error("auth bootstrap failed", err)
    );
  }, [bootstrapAuth]);

  // Wisselt de ingelogde gebruiker binnen één app-sessie, dan hoort de lokale
  // cache (workspaces, panes, taken, custom skills) niet bij dit account: wis
  // hem en claim hem voor de nieuwe gebruiker. Panes verdwijnen uit de store,
  // waardoor de terminal-subscription hieronder de processen kilt en de
  // scrollback-buffers wist. BELANGRIJK: dit effect staat vóór het sync-effect
  // zodat de reset gebeurt voordat startSync lokale data zou kunnen migreren.
  useEffect(() => {
    if (!hydrated || authStatus !== "signed-in" || !authUserId) return;
    const s = useStore.getState();
    if (s.ownerUserId === authUserId) return;
    if (s.ownerUserId === null) {
      // Legacy/verse cache: claim voor de eerste ingelogde gebruiker.
      s.adoptOwner(authUserId);
      return;
    }
    s.resetForUser(authUserId);
    void purgeLocalUserData();
  }, [hydrated, authStatus, authUserId]);

  // Start cloud sync alleen met geldige toegang én een gehydrateerde (en qua
  // eigenaar gecontroleerde) store; stop op sign-out of zodra de proefperiode
  // verloopt. Team-wissel herstart de sync zodat realtime op het juiste team
  // geabonneerd is.
  const currentTeamId = useAuthStore((s) => s.currentTeamId);
  useEffect(() => {
    if (authStatus !== "signed-in" || !hasAccess || !hydrated) return;
    startSync().catch((err) => console.error("startSync failed", err));
    return () => stopSync();
  }, [authStatus, hasAccess, hydrated, currentTeamId]);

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
      let initial = await loadPersisted();
      // Eigenaar-check vóór hydrateren: de lokale cache van een ándere
      // gebruiker wordt nooit ingeladen (en meteen gewist), zodat data per
      // gebruiker gescheiden blijft en de sync-migratie hem niet in het team
      // van de nieuwe gebruiker kan uploaden.
      await waitForAuthResolved();
      const uid = useAuthStore.getState().user?.id ?? null;
      const isForeignCache = !!(
        initial?.ownerUserId &&
        uid &&
        initial.ownerUserId !== uid
      );
      if (isForeignCache) {
        initial = null;
        await purgeLocalUserData();
      }
      const [skills, tasks, presets, flows] = await Promise.all([
        bootstrapSkills(initial),
        bootstrapTasks(),
        bootstrapPresets(),
        bootstrapFlows(initial),
      ]);
      useStore.getState().hydrate(initial, skills, tasks, presets, flows);
      await useRunsStore.getState().bootstrap();
      if (uid) {
        useStore.getState().adoptOwner(uid);
        // Legacy globale onboarding-vlag hoort bij de gebruiker die deze
        // machine tot nu toe gebruikte — zet hem om naar diens eigen sleutel.
        if (!isForeignCache && localStorage.getItem("vibemind-onboarded")) {
          localStorage.setItem(onboardKey(uid), "1");
          localStorage.removeItem("vibemind-onboarded");
        }
      }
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

    // OS file-drops (screenshots/bestanden) → pad plakken in de pane eronder.
    let unlistenFileDrop: (() => void) | null = null;
    (async () => {
      unlistenFileDrop = await startFileDropListener();
    })().catch((err) => console.error("startFileDropListener failed", err));

    // Laat MCP-toegewezen taken ook door de runner lopen, zodat die injecties
    // net zo goed een checkpoint en een journaalregel krijgen.
    registerMcpTaskInjector();
    const stopRuns = startRunWatcher();
    const stopFlows = startFlowRunner();
    const stopAutoFix = startAutoFix();

    const unsubscribeIdle = subscribeIdle((ids) => {
      const state = useStore.getState();
      const prev = state.idlePaneIds;
      const newlyIdle: string[] = [];
      for (const id of ids) {
        if (!prev.has(id)) newlyIdle.push(id);
      }
      state.setIdlePaneIds(ids);
      // Kijkt ook naar het scherm; een gevonden dialoog meldt zichzelf via de
      // approval-subscriber hieronder, dus geen "klaar"-melding erbovenop.
      const waiting = new Set(newlyIdle.filter((id) => paneWaitsForApproval(id)));
      // Only notify when the user is in another app — they can already see
      // the ready badge when Vibemind has focus.
      if (newlyIdle.length === 0 || document.hasFocus()) return;
      for (const paneId of newlyIdle) {
        if (waiting.has(paneId)) continue;
        const pane = state.panes.find((p) => p.id === paneId);
        if (!pane) continue;
        const ws = state.workspaces.find((w) => w.id === pane.workspaceId);
        if (!ws) continue;
        notifyPaneReady(ws.name, pane.title, paneId).catch((err) =>
          console.error("notifyPaneReady failed", err)
        );
      }
    });

    const unsubscribeApproval = subscribePaneState((event) => {
      if (event.state !== "awaiting-approval" || document.hasFocus()) return;
      const state = useStore.getState();
      const pane = state.panes.find((p) => p.id === event.paneId);
      const ws = pane && state.workspaces.find((w) => w.id === pane.workspaceId);
      if (!pane || !ws) return;
      notifyPaneApproval(ws.name, pane.title, pane.id, event.matchedLine).catch(
        (err) => console.error("notifyPaneApproval failed", err)
      );
    });

    return () => {
      if (unsubscribeAutosave) unsubscribeAutosave();
      unsubscribeTerminals();
      unsubscribeIdle();
      unsubscribeApproval();
      if (unlistenTasks) unlistenTasks();
      if (unlistenFileDrop) unlistenFileDrop();
      stopRuns();
      stopFlows();
      stopAutoFix();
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
        setSettingsSection(undefined);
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
      | { kind?: "bundle"; bundle?: Bundle }
      | { kind?: "flow"; flow?: Flow }
      | undefined;

    if (overId.startsWith("pane:")) {
      const paneId = overId.slice("pane:".length);
      // Alles gaat via startRun: dat maakt het checkpoint, voegt de briefing
      // voor, injecteert, en legt de run vast. Slepen verstuurt bewust niet —
      // jij beoordeelt de prompt en drukt zelf Enter, net als voorheen.
      if (data?.kind === "task" && "task" in data && data.task) {
        const task = data.task;
        // Markeer vóór de save+watcher-rondgang, zodat refreshTasksFromDisk onze
        // eigen drop niet als een nieuwe MCP-toewijzing ziet.
        useStore.getState().markTaskInjected(task.id, paneId);
        useStore.getState().assignTaskToPane(task.id, paneId);
        void startRun({
          paneId,
          source: "task",
          sourceId: task.id,
          label: task.title || "Taak",
          body: task.body,
        });
        return;
      }
      if (data?.kind === "flow" && "flow" in data && data.flow) {
        const flow = data.flow;
        const wsId = useStore.getState().activeWorkspaceId;
        if (wsId) void startFlow(flow, wsId, paneId);
        return;
      }
      if (data?.kind === "bundle" && "bundle" in data && data.bundle) {
        // Stel de conductor-prompt samen uit de LIVE skills (incl. edits) en
        // inject 'm in deze pane; Claude Code waaiert daarna parallel uit.
        const bundle = data.bundle;
        void startRun({
          paneId,
          source: "bundle",
          sourceId: bundle.id,
          label: bundle.name,
          body: buildBundlePrompt(bundle, useStore.getState().skills),
        });
        return;
      }
      // Backwards compat: een legacy skill-drag heeft geen kind-veld.
      const skill =
        data?.kind === "skill" && "skill" in data && data.skill
          ? data.skill
          : (active.data.current as { skill?: Skill } | undefined)?.skill;
      if (skill) {
        void startRun({
          paneId,
          source: "skill",
          sourceId: skill.id,
          label: skill.name,
          body: skill.body,
        });
      }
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
            onOpenSettings={() => {
              setSettingsSection(undefined);
              setSettingsOpen(true);
            }}
          />
          <LimitController
            onOpenSettings={() => {
              setSettingsSection("keys");
              setSettingsOpen(true);
            }}
          />
          <RunController />
          <FlowController />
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
              initialSection={settingsSection}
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
                if (authUserId) {
                  localStorage.setItem(onboardKey(authUserId), "1");
                }
                setOnboardingOpen(false);
              }}
            />
          )}
          {showClaudeSetup && (
            <ClaudeSetupModal
              onClose={() => setClaudeSetupDismissed(true)}
              onOpenSettings={() => {
                setSettingsSection("keys");
                setSettingsOpen(true);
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
