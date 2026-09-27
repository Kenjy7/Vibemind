import { create } from "zustand";
import { nanoid } from "nanoid";
import type { MosaicNode } from "react-mosaic-component";

import type {
  Flow,
  Member,
  Pane,
  PaneId,
  PanePreset,
  PersistedState,
  Skill,
  Task,
  TaskStatus,
  Workspace,
  WorkspaceCheck,
} from "../types";
import { clearSkills, deleteSkill, saveSkill } from "../lib/skillsApi";
import { listTasks, saveTasks } from "../lib/tasksApi";
import { savePresets } from "../lib/presetsApi";
import { saveFlows } from "../lib/runsApi";
import { destroyTerminal, injectSkill } from "../lib/terminals";
import { track } from "../lib/analytics";

export const SKILLS_VERSION = 15;
export const FLOWS_VERSION = 1;

// Hoe een MCP-toegewezen taak in een pane belandt.
//
// Dit bestand importeert bewust niets uit lib/runner.ts: die module importeert
// de store, en een cycle wil je hier niet. Zelfde truc als applyTerminalPrefs in
// lib/terminals.ts. lib/runner.ts registreert bij init zijn eigen injector; zonder
// die registratie valt dit terug op het oude gedrag (rauw injecteren), zodat de
// store ook los blijft werken.
export type TaskInjector = (args: {
  paneId: PaneId;
  body: string;
  taskId: string;
  title: string;
  workspaceId: string;
}) => void;

let taskInjector: TaskInjector = ({ paneId, body }) => {
  injectSkill(paneId, body);
};

export function setTaskInjector(fn: TaskInjector) {
  taskInjector = fn;
}

const WORKSPACE_COLORS = [
  "#60a5fa",
  "#34d399",
  "#a78bfa",
  "#f59e0b",
  "#f472b6",
  "#22d3ee",
  "#fb7185",
];

interface StoreState {
  workspaces: Workspace[];
  panes: Pane[];
  skills: Skill[];
  tasks: Task[];
  members: Member[];
  presets: PanePreset[];
  // Flows zijn content zoals skills: weinig mutaties, dus ze horen hier en niet
  // in de eigen runs-store (die bestaat juist omdat runs snel tikken).
  flows: Flow[];
  activeWorkspaceId: string | null;
  focusedPaneId: PaneId | null;
  idlePaneIds: Set<PaneId>;
  taskDrawerOpen: boolean;
  // taskId -> paneId for assignments we've already injected. Lets refresh
  // detect MCP-driven assignments without re-injecting our own drag drops.
  injectedTaskAssignments: Map<string, PaneId>;
  searchActivePaneId: PaneId | null;
  hydrated: boolean;
  // Van wie de lokale cache (vibemind.json) is — zie PersistedState.ownerUserId.
  ownerUserId: string | null;
}

interface StoreActions {
  hydrate: (
    state: PersistedState | null,
    skills: Skill[],
    tasks: Task[],
    presets: PanePreset[],
    flows: Flow[]
  ) => void;
  addFlow: (flow: Omit<Flow, "id" | "builtin">) => Promise<Flow>;
  updateFlow: (id: string, patch: Partial<Flow>) => Promise<void>;
  removeFlow: (id: string) => Promise<void>;
  setWorkspaceBriefing: (
    id: string,
    patch: { briefing?: string; briefingEnabled?: boolean }
  ) => void;
  setWorkspaceChecks: (id: string, checks: WorkspaceCheck[]) => void;
  addPreset: (preset: Omit<PanePreset, "id">) => Promise<PanePreset>;
  updatePreset: (id: string, patch: Partial<Omit<PanePreset, "id">>) => Promise<void>;
  removePreset: (id: string) => Promise<void>;
  setSkills: (skills: Skill[]) => void;
  addTask: (workspaceId: string, title: string, body: string) => Promise<Task>;
  updateTask: (id: string, patch: Partial<Omit<Task, "id" | "createdAt">>) => Promise<void>;
  removeTask: (id: string) => Promise<void>;
  setTaskStatus: (id: string, status: TaskStatus) => Promise<void>;
  assignTaskToPane: (taskId: string, paneId: string) => Promise<void>;
  assignTaskToMember: (taskId: string, memberId: string | null) => Promise<void>;
  addMember: (workspaceId: string, name: string) => Member;
  removeMember: (id: string) => Promise<void>;
  renameMember: (id: string, name: string) => void;
  setTaskDrawerOpen: (open: boolean) => void;
  refreshTasksFromDisk: () => Promise<void>;
  markTaskInjected: (taskId: string, paneId: PaneId) => void;
  setSearchActivePane: (id: PaneId | null) => void;
  setActiveWorkspace: (id: string | null) => void;
  addWorkspace: (name: string, cwd: string) => Workspace;
  removeWorkspace: (id: string) => void;
  renameWorkspace: (id: string, name: string) => void;
  setWorkspaceCwd: (id: string, cwd: string) => void;
  addPane: (workspaceId: string, opts?: { command?: string; title?: string }) => Pane;
  removePane: (id: PaneId) => void;
  setPaneCommand: (id: PaneId, command: string) => void;
  setPanePty: (id: PaneId, ptyId: string | null) => void;
  setPaneExited: (id: PaneId, exited: boolean) => void;
  respawnPane: (id: PaneId, command: string) => void;
  setLayout: (workspaceId: string, layout: MosaicNode<PaneId> | null) => void;
  setFocusedPane: (id: PaneId | null) => void;
  focusNextPane: (direction: 1 | -1) => void;
  setIdlePaneIds: (ids: ReadonlySet<PaneId>) => void;
  addSkill: (skill: Omit<Skill, "id">) => Promise<Skill>;
  updateSkill: (id: string, patch: Partial<Skill>) => Promise<void>;
  removeSkill: (id: string) => Promise<void>;
  resetSkillsToDefault: () => Promise<void>;
  // Werk alleen de ingebouwde vibe-* skills bij naar de huidige DEFAULT_SKILLS
  // (nieuwe skills erbij, verwijderde weg, verbeterde bodies overschreven) en
  // laat zelfgemaakte skills ongemoeid. Nodig omdat bootstrapSkills bij een
  // versie-bump alleen NIEUWE id's seedt, zodat tekst-verbeteringen aan
  // bestaande defaults anders nooit op een bestaande install landen.
  refreshDefaultSkills: () => Promise<void>;
  // Claim de lokale cache voor deze gebruiker (eerste login / legacy data).
  adoptOwner: (userId: string) => void;
  // Een ándere gebruiker logde in: wis alle team-/werkdata uit de store en
  // maak hem eigenaar. Panes verdwijnen → terminals worden gekilld en
  // scrollback-buffers gewist via de bestaande store-subscription in App.tsx.
  resetForUser: (userId: string) => void;
  snapshot: () => PersistedState;
}

type Store = StoreState & StoreActions;

function pickColor(existing: Workspace[]): string {
  const used = new Set(existing.map((w) => w.color));
  const free = WORKSPACE_COLORS.find((c) => !used.has(c));
  return free ?? WORKSPACE_COLORS[existing.length % WORKSPACE_COLORS.length];
}

export const useStore = create<Store>((set, get) => ({
  workspaces: [],
  panes: [],
  skills: [],
  tasks: [],
  members: [],
  presets: [],
  flows: [],
  activeWorkspaceId: null,
  focusedPaneId: null,
  idlePaneIds: new Set(),
  taskDrawerOpen: false,
  injectedTaskAssignments: new Map(),
  searchActivePaneId: null,
  hydrated: false,
  ownerUserId: null,

  hydrate: (state, skills, tasks, presets, flows) => {
    // Mark currently-doing assignments as "already injected" so we don't
    // re-inject them at boot when refreshes fire.
    const injected = new Map<string, PaneId>();
    for (const t of tasks) {
      if (t.status === "doing" && t.assignedPaneId) {
        injected.set(t.id, t.assignedPaneId);
      }
    }
    if (!state) {
      set({
        skills,
        tasks,
        presets,
        flows,
        injectedTaskAssignments: injected,
        hydrated: true,
      });
      return;
    }
    set({
      workspaces: state.workspaces ?? [],
      panes: (state.panes ?? []).map((p) => ({
        ...p,
        ptyId: null,
        exited: false,
        respawnNonce: 0,
      })),
      skills,
      tasks,
      presets,
      flows,
      members: state.members ?? [],
      injectedTaskAssignments: injected,
      activeWorkspaceId: state.activeWorkspaceId ?? null,
      ownerUserId: state.ownerUserId ?? null,
      hydrated: true,
    });
  },

  adoptOwner: (userId) => set({ ownerUserId: userId }),

  resetForUser: (userId) =>
    set((s) => ({
      workspaces: [],
      panes: [],
      tasks: [],
      members: [],
      // Gebundelde default-skills blijven; custom skills zijn team-data van de
      // vorige gebruiker en worden voor de nieuwe gebruiker via sync opgehaald.
      skills: s.skills.filter((sk) => sk.id.startsWith("vibe-")),
      activeWorkspaceId: null,
      focusedPaneId: null,
      idlePaneIds: new Set<PaneId>(),
      taskDrawerOpen: false,
      injectedTaskAssignments: new Map<string, PaneId>(),
      searchActivePaneId: null,
      // Eigen flows zijn werkdata van de vorige gebruiker; ingebouwde blijven.
      flows: s.flows.filter((f) => f.builtin),
      ownerUserId: userId,
    })),

  addPreset: async (preset) => {
    const created: PanePreset = { id: nanoid(8), ...preset };
    set((s) => ({ presets: [...s.presets, created] }));
    await savePresets(get().presets);
    return created;
  },

  updatePreset: async (id, patch) => {
    set((s) => ({
      presets: s.presets.map((p) =>
        p.id === id ? { ...p, ...patch, id: p.id } : p
      ),
    }));
    await savePresets(get().presets);
  },

  removePreset: async (id) => {
    set((s) => ({ presets: s.presets.filter((p) => p.id !== id) }));
    await savePresets(get().presets);
  },

  setSkills: (skills) => set({ skills }),

  setActiveWorkspace: (id) => {
    const s = get();
    const firstPane = id ? s.panes.find((p) => p.workspaceId === id) : null;
    set({ activeWorkspaceId: id, focusedPaneId: firstPane?.id ?? null });
  },

  addWorkspace: (name, cwd) => {
    const ws: Workspace = {
      id: nanoid(8),
      name,
      cwd,
      color: pickColor(get().workspaces),
      layout: null,
      paneIds: [],
    };
    set((s) => ({
      workspaces: [...s.workspaces, ws],
      activeWorkspaceId: ws.id,
    }));
    return ws;
  },

  removeWorkspace: (id) => {
    set((s) => {
      const remainingPanes = s.panes.filter((p) => p.workspaceId !== id);
      const remainingWorkspaces = s.workspaces.filter((w) => w.id !== id);
      const next =
        s.activeWorkspaceId === id
          ? remainingWorkspaces[0]?.id ?? null
          : s.activeWorkspaceId;
      const focusedStillExists = remainingPanes.some(
        (p) => p.id === s.focusedPaneId
      );
      const nextFocus = focusedStillExists
        ? s.focusedPaneId
        : remainingPanes.find((p) => p.workspaceId === next)?.id ?? null;
      return {
        workspaces: remainingWorkspaces,
        panes: remainingPanes,
        members: s.members.filter((m) => m.workspaceId !== id),
        activeWorkspaceId: next,
        focusedPaneId: nextFocus,
      };
    });
  },

  renameWorkspace: (id, name) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, name } : w)),
    })),

  setWorkspaceCwd: (id, cwd) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, cwd } : w)),
    })),

  addPane: (workspaceId, opts = {}) => {
    const id = nanoid(10);
    const pane: Pane = {
      id,
      workspaceId,
      title: opts.title ?? "Claude",
      command: opts.command ?? "claude",
      ptyId: null,
      exited: false,
      respawnNonce: 0,
    };
    set((s) => {
      const workspaces = s.workspaces.map((w) => {
        if (w.id !== workspaceId) return w;
        const paneIds = [...w.paneIds, id];
        return { ...w, paneIds, layout: buildGridLayout(paneIds) };
      });
      return {
        workspaces,
        panes: [...s.panes, pane],
        focusedPaneId: id,
      };
    });
    track("agent_spawned", { command: pane.command });
    return pane;
  },

  removePane: (id) => {
    set((s) => {
      const pane = s.panes.find((p) => p.id === id);
      if (!pane) return s;
      const ws = s.workspaces.find((w) => w.id === pane.workspaceId);
      const siblingIds = ws ? ws.paneIds.filter((pid) => pid !== id) : [];
      const removedIdx = ws ? ws.paneIds.indexOf(id) : -1;
      const nextFocus =
        s.focusedPaneId === id
          ? siblingIds[Math.min(removedIdx, siblingIds.length - 1)] ?? null
          : s.focusedPaneId;
      const workspaces = s.workspaces.map((w) => {
        if (w.id !== pane.workspaceId) return w;
        return {
          ...w,
          paneIds: siblingIds,
          layout: buildGridLayout(siblingIds),
        };
      });
      return {
        workspaces,
        panes: s.panes.filter((p) => p.id !== id),
        focusedPaneId: nextFocus,
      };
    });
  },

  setPaneCommand: (id, command) =>
    set((s) => ({
      panes: s.panes.map((p) => (p.id === id ? { ...p, command } : p)),
    })),

  setPanePty: (id, ptyId) =>
    set((s) => ({
      panes: s.panes.map((p) => (p.id === id ? { ...p, ptyId, exited: false } : p)),
    })),

  setPaneExited: (id, exited) =>
    set((s) => ({
      panes: s.panes.map((p) => (p.id === id ? { ...p, exited } : p)),
    })),

  respawnPane: (id, command) => {
    destroyTerminal(id);
    set((s) => ({
      panes: s.panes.map((p) =>
        p.id === id
          ? {
              ...p,
              command,
              ptyId: null,
              exited: false,
              respawnNonce: p.respawnNonce + 1,
            }
          : p
      ),
    }));
  },

  setLayout: (workspaceId, layout) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === workspaceId ? { ...w, layout } : w)),
    })),

  setFocusedPane: (id) => set({ focusedPaneId: id }),

  setIdlePaneIds: (ids) => set({ idlePaneIds: new Set(ids) }),

  focusNextPane: (direction) => {
    const s = get();
    const ws = s.workspaces.find((w) => w.id === s.activeWorkspaceId);
    if (!ws || ws.paneIds.length === 0) return;
    const currentIdx = s.focusedPaneId
      ? ws.paneIds.indexOf(s.focusedPaneId)
      : -1;
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + direction + ws.paneIds.length) % ws.paneIds.length;
    set({ focusedPaneId: ws.paneIds[nextIdx] });
  },

  addSkill: async (skill) => {
    const created: Skill = { id: nanoid(8), ...skill };
    await saveSkill(created);
    set((s) => ({ skills: [...s.skills, created] }));
    track("skill_created", { category: created.category });
    return created;
  },

  updateSkill: async (id, patch) => {
    const current = get().skills.find((sk) => sk.id === id);
    if (!current) return;
    const next: Skill = { ...current, ...patch, id: current.id };
    await saveSkill(next);
    set((s) => ({
      skills: s.skills.map((sk) => (sk.id === id ? next : sk)),
    }));
  },

  removeSkill: async (id) => {
    await deleteSkill(id);
    set((s) => ({ skills: s.skills.filter((sk) => sk.id !== id) }));
  },

  resetSkillsToDefault: async () => {
    const { DEFAULT_SKILLS } = await import("../lib/skills");
    await clearSkills();
    for (const skill of DEFAULT_SKILLS) {
      await saveSkill(skill);
    }
    set({ skills: DEFAULT_SKILLS });
  },

  refreshDefaultSkills: async () => {
    const { DEFAULT_SKILLS } = await import("../lib/skills");
    const current = get().skills;
    const custom = current.filter((s) => !s.id.startsWith("vibe-"));
    const defaultIds = new Set(DEFAULT_SKILLS.map((s) => s.id));

    for (const skill of DEFAULT_SKILLS) {
      await saveSkill(skill);
    }
    // Defaults die uit de library verdwenen zijn opruimen; custom skills
    // (nanoid-id's zonder vibe-prefix) blijven staan.
    for (const s of current) {
      if (s.id.startsWith("vibe-") && !defaultIds.has(s.id)) {
        await deleteSkill(s.id);
      }
    }

    set({ skills: [...DEFAULT_SKILLS, ...custom] });
  },

  addTask: async (workspaceId, title, body) => {
    const now = Date.now();
    const task: Task = {
      id: nanoid(8),
      workspaceId,
      title,
      body,
      status: "todo",
      assignedPaneId: null,
      assigneeId: null,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ tasks: [...s.tasks, task] }));
    await saveTasks(get().tasks);
    track("task_created");
    return task;
  },

  updateTask: async (id, patch) => {
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id ? { ...t, ...patch, id: t.id, updatedAt: Date.now() } : t
      ),
    }));
    await saveTasks(get().tasks);
  },

  removeTask: async (id) => {
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
    await saveTasks(get().tasks);
  },

  setTaskStatus: async (id, status) => {
    await get().updateTask(id, { status });
  },

  assignTaskToPane: async (taskId, paneId) => {
    await get().updateTask(taskId, { assignedPaneId: paneId, status: "doing" });
  },

  assignTaskToMember: async (taskId, memberId) => {
    await get().updateTask(taskId, { assigneeId: memberId });
  },

  addMember: (workspaceId, name) => {
    // Colour cycles within the workspace's own team so each person stands out.
    const inWorkspace = get().members.filter(
      (m) => m.workspaceId === workspaceId
    );
    const color =
      WORKSPACE_COLORS[inWorkspace.length % WORKSPACE_COLORS.length];
    const member: Member = {
      id: nanoid(8),
      workspaceId,
      name: name.trim(),
      color,
    };
    set((s) => ({ members: [...s.members, member] }));
    return member;
  },

  removeMember: async (id) => {
    set((s) => ({ members: s.members.filter((m) => m.id !== id) }));
    // Unassign this person from any task that referenced them.
    const affected = get().tasks.filter((t) => t.assigneeId === id);
    if (affected.length > 0) {
      set((s) => ({
        tasks: s.tasks.map((t) =>
          t.assigneeId === id ? { ...t, assigneeId: null, updatedAt: Date.now() } : t
        ),
      }));
      await saveTasks(get().tasks);
    }
  },

  renameMember: (id, name) =>
    set((s) => ({
      members: s.members.map((m) =>
        m.id === id ? { ...m, name: name.trim() } : m
      ),
    })),

  setTaskDrawerOpen: (open) => set({ taskDrawerOpen: open }),

  refreshTasksFromDisk: async () => {
    try {
      const tasks = await listTasks();
      // Detect MCP-driven (taskId, paneId) assignments we haven't injected yet.
      const map = new Map(get().injectedTaskAssignments);
      const toInject: {
        paneId: PaneId;
        body: string;
        taskId: string;
        title: string;
        workspaceId: string;
      }[] = [];
      for (const t of tasks) {
        if (t.status === "doing" && t.assignedPaneId) {
          if (map.get(t.id) !== t.assignedPaneId) {
            toInject.push({
              paneId: t.assignedPaneId,
              body: t.body,
              taskId: t.id,
              title: t.title,
              workspaceId: t.workspaceId,
            });
            map.set(t.id, t.assignedPaneId);
          }
        }
      }
      set({ tasks, injectedTaskAssignments: map });
      for (const item of toInject) {
        taskInjector(item);
      }
    } catch (err) {
      console.error("refreshTasksFromDisk failed", err);
    }
  },

  markTaskInjected: (taskId, paneId) =>
    set((s) => {
      const m = new Map(s.injectedTaskAssignments);
      m.set(taskId, paneId);
      return { injectedTaskAssignments: m };
    }),

  setSearchActivePane: (id) => set({ searchActivePaneId: id }),

  addFlow: async (flow) => {
    const created: Flow = { id: nanoid(10), builtin: false, ...flow };
    set((s) => ({ flows: [...s.flows, created] }));
    await saveFlows(get().flows);
    return created;
  },

  updateFlow: async (id, patch) => {
    set((s) => ({
      flows: s.flows.map((f) => (f.id === id ? { ...f, ...patch, id: f.id } : f)),
    }));
    await saveFlows(get().flows);
  },

  removeFlow: async (id) => {
    set((s) => ({ flows: s.flows.filter((f) => f.id !== id) }));
    await saveFlows(get().flows);
  },

  setWorkspaceBriefing: (id, patch) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    })),

  setWorkspaceChecks: (id, checks) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, checks } : w)),
    })),

  snapshot: () => {
    const s = get();
    return {
      workspaces: s.workspaces,
      panes: s.panes.map((p) => ({ ...p, ptyId: null, exited: false })),
      skills: [],
      members: s.members,
      activeWorkspaceId: s.activeWorkspaceId,
      version: 2,
      skillsVersion: SKILLS_VERSION,
      flowsVersion: FLOWS_VERSION,
      ownerUserId: s.ownerUserId,
    };
  },
}));

// Max panes per row, based on viewport width at spawn/remove time.
// Small screens get fewer cols so each pane stays readable.
function getMaxCols(): number {
  if (typeof window === "undefined") return 3;
  const w = window.innerWidth;
  if (w < 900) return 1;
  if (w < 1200) return 2;
  if (w < 1700) return 3;
  return 4;
}

// Grid shape: how many panes per row, given total count and max cols.
// Prefers balanced rectangles (2×2 over 3+1, 3×2 over 4+2) at common counts.
function chunkPanes(n: number, maxCols: number): number[] {
  if (n <= 0) return [];
  if (n <= maxCols) return [n];
  if (n === 4 && maxCols >= 2) return [2, 2];
  if (n === 6 && maxCols >= 3) return [3, 3];
  if (n === 8 && maxCols >= 4) return [4, 4];
  if (n === 9 && maxCols >= 3) return [3, 3, 3];
  const shape: number[] = [];
  let remaining = n;
  while (remaining > 0) {
    const take = Math.min(maxCols, remaining);
    shape.push(take);
    remaining -= take;
  }
  return shape;
}

function buildRow(ids: PaneId[]): MosaicNode<PaneId> {
  if (ids.length === 1) return ids[0];
  const [first, ...rest] = ids;
  return {
    direction: "row",
    first,
    second: buildRow(rest),
    splitPercentage: 100 / ids.length,
  };
}

function buildColumn(rows: MosaicNode<PaneId>[]): MosaicNode<PaneId> {
  if (rows.length === 1) return rows[0];
  return {
    direction: "column",
    first: rows[0],
    second: buildColumn(rows.slice(1)),
    splitPercentage: 100 / rows.length,
  };
}

export function buildGridLayout(
  paneIds: PaneId[],
  maxCols: number = getMaxCols()
): MosaicNode<PaneId> | null {
  if (paneIds.length === 0) return null;
  if (paneIds.length === 1) return paneIds[0];
  const shape = chunkPanes(paneIds.length, maxCols);
  const rows: MosaicNode<PaneId>[] = [];
  let idx = 0;
  for (const cols of shape) {
    rows.push(buildRow(paneIds.slice(idx, idx + cols)));
    idx += cols;
  }
  return buildColumn(rows);
}
