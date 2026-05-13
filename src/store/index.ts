import { create } from "zustand";
import { nanoid } from "nanoid";
import type { MosaicNode } from "react-mosaic-component";

import type { Pane, PaneId, PersistedState, Skill, Workspace } from "../types";
import { DEFAULT_SKILLS } from "../lib/skills";

const SKILLS_VERSION = 3;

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
  activeWorkspaceId: string | null;
  hydrated: boolean;
}

interface StoreActions {
  hydrate: (state: PersistedState | null) => void;
  setActiveWorkspace: (id: string | null) => void;
  addWorkspace: (name: string, cwd: string) => Workspace;
  removeWorkspace: (id: string) => void;
  renameWorkspace: (id: string, name: string) => void;
  addPane: (workspaceId: string, opts?: { command?: string; title?: string }) => Pane;
  removePane: (id: PaneId) => void;
  setPaneCommand: (id: PaneId, command: string) => void;
  setPanePty: (id: PaneId, ptyId: string | null) => void;
  setPaneExited: (id: PaneId, exited: boolean) => void;
  setLayout: (workspaceId: string, layout: MosaicNode<PaneId> | null) => void;
  addSkill: (skill: Omit<Skill, "id">) => Skill;
  updateSkill: (id: string, patch: Partial<Skill>) => void;
  removeSkill: (id: string) => void;
  resetSkillsToDefault: () => void;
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
  skills: DEFAULT_SKILLS,
  activeWorkspaceId: null,
  hydrated: false,

  hydrate: (state) => {
    if (!state) {
      set({ hydrated: true });
      return;
    }
    const persistedSkills = state.skills ?? [];
    const persistedIds = new Set(persistedSkills.map((s) => s.id));
    let skillsCurrent: Skill[];
    if (state.skillsVersion !== SKILLS_VERSION) {
      // Version bump: re-seed full defaults but preserve user-created (ids not in defaults).
      const defaultIds = new Set(DEFAULT_SKILLS.map((s) => s.id));
      const userAdded = persistedSkills.filter((s) => !defaultIds.has(s.id));
      skillsCurrent = [...DEFAULT_SKILLS, ...userAdded];
    } else {
      // Same version: keep persisted skills (so UI edits win), but merge in any
      // brand-new default skills that didn't exist last time.
      const newDefaults = DEFAULT_SKILLS.filter((s) => !persistedIds.has(s.id));
      skillsCurrent = persistedSkills.length
        ? [...persistedSkills, ...newDefaults]
        : DEFAULT_SKILLS;
    }
    set({
      workspaces: state.workspaces ?? [],
      panes: (state.panes ?? []).map((p) => ({ ...p, ptyId: null, exited: false })),
      skills: skillsCurrent,
      activeWorkspaceId: state.activeWorkspaceId ?? null,
      hydrated: true,
    });
  },

  setActiveWorkspace: (id) => set({ activeWorkspaceId: id }),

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
      return {
        workspaces: remainingWorkspaces,
        panes: remainingPanes,
        activeWorkspaceId: next,
      };
    });
  },

  renameWorkspace: (id, name) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, name } : w)),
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
      };
    });
    return pane;
  },

  removePane: (id) => {
    set((s) => {
      const pane = s.panes.find((p) => p.id === id);
      if (!pane) return s;
      const workspaces = s.workspaces.map((w) => {
        if (w.id !== pane.workspaceId) return w;
        const paneIds = w.paneIds.filter((pid) => pid !== id);
        return { ...w, paneIds, layout: buildGridLayout(paneIds) };
      });
      return {
        workspaces,
        panes: s.panes.filter((p) => p.id !== id),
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

  setLayout: (workspaceId, layout) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === workspaceId ? { ...w, layout } : w)),
    })),

  addSkill: (skill) => {
    const created: Skill = { id: nanoid(8), ...skill };
    set((s) => ({ skills: [...s.skills, created] }));
    return created;
  },

  updateSkill: (id, patch) =>
    set((s) => ({
      skills: s.skills.map((sk) => (sk.id === id ? { ...sk, ...patch } : sk)),
    })),

  removeSkill: (id) =>
    set((s) => ({ skills: s.skills.filter((sk) => sk.id !== id) })),

  resetSkillsToDefault: () => set({ skills: DEFAULT_SKILLS }),

  snapshot: () => {
    const s = get();
    return {
      workspaces: s.workspaces,
      panes: s.panes.map((p) => ({ ...p, ptyId: null, exited: false })),
      skills: s.skills,
      activeWorkspaceId: s.activeWorkspaceId,
      version: 1,
      skillsVersion: SKILLS_VERSION,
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
