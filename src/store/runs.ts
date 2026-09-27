import { create } from "zustand";

import {
  clearRuns,
  deleteRunTexts,
  listRuns,
  loadRunText,
  saveRuns,
  saveRunText,
} from "../lib/runsApi";
import type { FlowRun, Run, RunStatus } from "../types";

// Runs staan BEWUST in een eigen store en niet in useStore.
//
// startAutosave (store/persist.ts) en de vier useStore.subscribe-handlers in
// store/sync.ts vuren op élke state-verandering. Een run die door vijf statussen
// tikt en daarna verify-resultaten binnenkrijgt, zou zo tientallen save_state-
// calls en Supabase-diff-scans uitlokken. Zelfde keuze als accounts.ts en
// prefs.ts: eigen store, eigen gedebouncede persist.

// Hoeveel runs we bewaren. Ouder dan dit wordt geprund, inclusief de
// tekstbestanden op schijf.
export const MAX_RUNS = 400;
const PERSIST_DEBOUNCE_MS = 500;
// Laatste stukje output dat in runs.json meegaat, zodat zoeken en de rij-preview
// niet voor elke run de schijf op hoeven.
const TAIL_CHARS = 1500;

interface RunsState {
  // Nieuwste eerst.
  runs: Run[];
  flowRuns: FlowRun[];
  loaded: boolean;
  // Welke run in het detailpaneel open staat.
  detailRunId: string | null;
}

interface RunsActions {
  bootstrap: () => Promise<void>;
  add: (run: Run) => void;
  patch: (id: string, patch: Partial<Run>) => void;
  setStatus: (id: string, status: RunStatus) => void;
  /** Snapshot wegschrijven: staart in de state, volledige tekst naar schijf. */
  setOutput: (id: string, full: string) => Promise<void>;
  setPrompt: (id: string, full: string) => Promise<void>;
  loadText: (id: string, kind: "prompt" | "output") => Promise<string>;
  rate: (id: string, rating: "up" | "down" | null) => void;
  setDetailRun: (id: string | null) => void;
  upsertFlowRun: (flowRun: FlowRun) => void;
  patchFlowRun: (id: string, patch: Partial<FlowRun>) => void;
  activeRunForPane: (paneId: string) => Run | undefined;
  clearAll: () => Promise<void>;
}

type RunsStore = RunsState & RunsActions;

// Statussen waarin een run nog "loopt" — er kan er maar één per pane zijn.
const OPEN: RunStatus[] = ["injected", "working", "verifying"];

export function isOpen(status: RunStatus): boolean {
  return OPEN.includes(status);
}

let saveTimer: number | null = null;

/** Gedebouncede persist. Runs tikken snel; schrijf niet bij elke tik. */
function schedulePersist() {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    const runs = useRunsStore.getState().runs;
    saveRuns(runs).catch((err) => console.error("runs opslaan mislukt", err));
  }, PERSIST_DEBOUNCE_MS);
}

/** Cap de historie en ruim de tekstbestanden van afgevallen runs op. */
function prune(runs: Run[]): Run[] {
  if (runs.length <= MAX_RUNS) return runs;
  const kept = runs.slice(0, MAX_RUNS);
  const dropped = runs.slice(MAX_RUNS);
  void deleteRunTexts(dropped.map((r) => r.id)).catch(() => undefined);
  return kept;
}

function tail(s: string): string {
  return s.length <= TAIL_CHARS ? s : s.slice(-TAIL_CHARS);
}

export const useRunsStore = create<RunsStore>((set, get) => ({
  runs: [],
  flowRuns: [],
  loaded: false,
  detailRunId: null,

  bootstrap: async () => {
    try {
      const runs = await listRuns();
      // Runs die "liepen" toen de app afsloot zijn nooit afgerond; markeer ze
      // zodat er geen eeuwig-bezig-rijen in het journaal blijven staan.
      const normalized = runs.map((r) =>
        isOpen(r.status)
          ? { ...r, status: "cancelled" as RunStatus, endedAt: r.endedAt ?? r.startedAt }
          : r
      );
      normalized.sort((a, b) => b.startedAt - a.startedAt);
      set({ runs: prune(normalized), loaded: true });
    } catch (err) {
      console.error("bootstrapRuns failed", err);
      set({ loaded: true });
    }
  },

  add: (run) => {
    set((s) => {
      // Eén actieve run per pane: een nieuwe injectie sluit de vorige af.
      const runs = s.runs.map((r) =>
        r.paneId === run.paneId && isOpen(r.status)
          ? { ...r, status: "idle" as RunStatus, endedAt: r.endedAt ?? Date.now() }
          : r
      );
      return { runs: prune([run, ...runs]) };
    });
    schedulePersist();
  },

  patch: (id, patch) => {
    set((s) => ({
      runs: s.runs.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
    schedulePersist();
  },

  setStatus: (id, status) => {
    const done = !isOpen(status);
    get().patch(id, done ? { status, endedAt: Date.now() } : { status });
  },

  setOutput: async (id, full) => {
    get().patch(id, { hasOutput: full.length > 0, outputTail: tail(full) });
    if (full.length === 0) return;
    await saveRunText(id, "output", full).catch((err) =>
      console.error("run-output opslaan mislukt", err)
    );
  },

  setPrompt: async (id, full) => {
    get().patch(id, { promptChars: full.length });
    await saveRunText(id, "prompt", full).catch((err) =>
      console.error("run-prompt opslaan mislukt", err)
    );
  },

  loadText: (id, kind) => loadRunText(id, kind).catch(() => ""),

  rate: (id, rating) => get().patch(id, { rating }),

  setDetailRun: (id) => set({ detailRunId: id }),

  upsertFlowRun: (flowRun) =>
    set((s) => {
      const exists = s.flowRuns.some((f) => f.id === flowRun.id);
      return {
        flowRuns: exists
          ? s.flowRuns.map((f) => (f.id === flowRun.id ? flowRun : f))
          : [flowRun, ...s.flowRuns].slice(0, 50),
      };
    }),

  patchFlowRun: (id, patch) =>
    set((s) => ({
      flowRuns: s.flowRuns.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    })),

  activeRunForPane: (paneId) =>
    get().runs.find((r) => r.paneId === paneId && isOpen(r.status)),

  clearAll: async () => {
    set({ runs: [], flowRuns: [], detailRunId: null });
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    await clearRuns().catch((err) => console.error("runs wissen mislukt", err));
  },
}));

/**
 * Wis alle run-data bij een accountwissel. Output-snapshots kunnen fragmenten
 * van terminaluitvoer bevatten, dus ze horen bij één gebruiker — net als de
 * tasks en pane-buffers die purgeLocalUserData al wist.
 */
export function purgeRuns(): Promise<void> {
  return useRunsStore.getState().clearAll();
}

/** De laatste run van een pane, lopend of niet — voor de chip op de pane. */
export function latestRunForPane(runs: Run[], paneId: string): Run | undefined {
  return runs.find((r) => r.paneId === paneId);
}
