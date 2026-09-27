import { useStore } from "../store";
import { isOpen, useRunsStore } from "../store/runs";
import { usePrefsStore } from "../store/prefs";
import { enabledChecks, runVerify } from "./checks";
import { diffStat } from "./git";
import { subscribePaneState } from "./paneStateDetector";
import { dumpPaneText, getPaneActivity, subscribeIdle } from "./terminals";
import type { Run, RunVerify } from "../types";

// De levensloop van een run, gedreven door het idle-signaal dat de app al had.
//
//   injected  --pane verlaat de idle-set-->            working
//   working   --pane komt in de idle-set, ≥ MIN_RUN_MS-->  idle  (snapshot)
//   idle      --verifyMode ask|auto-->                 verifying → passed|failed
//
// Drie dingen maken dit betrouwbaar genoeg om op te bouwen:
//
// 1. We eisen een échte working→idle-overgang. Een pane die al stil was toen we
//    injecteerden, blijft tot één poll-tick in de idle-set staan; wie daar niet
//    op let, ziet een run die "onmiddellijk klaar" is.
// 2. MIN_RUN_MS als tweede vangnet voor diezelfde race.
// 3. Een sweep die de pane-activiteit rechtstreeks leest. subscribeIdle vuurt
//    namelijk alleen bij een WIJZIGING van de idle-set: een run die binnen één
//    poll-tick (500ms) begint en eindigt ziet nooit een overgang en zou eeuwig
//    "bezig" blijven. De sweep vergelijkt in plaats daarvan de chunk-teller met de
//    stand bij het starten van de run.
//
// En het belangrijkste voorbehoud: stilte betekent niet altijd klaar. Claude Code
// is óók stil terwijl het op jouw goedkeuring wacht. paneStateDetector merkt dat
// op; zolang een pane op goedkeuring wacht, ronden we de run niet af en gaat een
// flow zeker niet door.

const MIN_RUN_MS = 4000;
// Zelfde stilte-drempel als subscribeIdle gebruikt. De sweep leest de activiteit
// rechtstreeks uit, zodat hij niet van een event afhankelijk is.
const QUIET_MS = 3000;
// Een run die een half uur "loopt" is vastgelopen of vergeten; leg vast wat er
// staat in plaats van eeuwig een bezig-rij te houden.
const RUN_TIMEOUT_MS = 30 * 60 * 1000;
const SWEEP_MS = 5000;
const MAX_OUTPUT_CHARS = 32_000;

type StepDoneListener = (run: Run) => void;

const stepListeners = new Set<StepDoneListener>();

/** Meld je aan voor "een run is afgerond" — de flow-runner hangt hieraan. */
export function subscribeRunFinished(fn: StepDoneListener): () => void {
  stepListeners.add(fn);
  return () => {
    stepListeners.delete(fn);
  };
}

// Pane-tekst van vlak vóór de injectie, om te kunnen bepalen wat er nieuw is.
// Alleen in het geheugen: dit hoeft een herstart niet te overleven.
const preTextByRun = new Map<string, string>();
// Panes waarvan we een working→idle-overgang gezien hebben.
const sawWorking = new Set<string>();
// Stand van de chunk-teller bij het starten van een run. Groeit die, dan heeft de
// agent écht iets gedaan — nodig omdat een pane die al stil was anders meteen als
// "klaar" gelezen zou worden.
const chunksAtStart = new Map<string, number>();
const awaitingApproval = new Set<string>();

export function rememberPreText(runId: string, text: string) {
  preTextByRun.set(runId, text);
}

/**
 * Leg bij het starten van een run vast hoeveel output deze pane al gehad heeft, en
 * wis de overgang-vlag van de vorige run. Zonder dat laatste zou een nieuwe run in
 * een pane die net klaar was meteen als afgerond gelezen worden.
 */
export function beginTracking(runId: string, paneId: string) {
  sawWorking.delete(paneId);
  chunksAtStart.set(runId, getPaneActivity(paneId)?.dataChunks ?? 0);
}

let unsubs: (() => void)[] = [];
let sweepTimer: number | null = null;

/** Start de watcher. Eén keer bij boot aanroepen vanuit App.tsx. */
export function startRunWatcher(): () => void {
  stopRunWatcher();

  unsubs.push(
    subscribeIdle((idleIds) => {
      const runsStore = useRunsStore.getState();
      const open = runsStore.runs.filter((r) => isOpen(r.status));

      for (const run of open) {
        const idle = idleIds.has(run.paneId);

        if (!idle) {
          // De pane produceert output: de agent is bezig.
          sawWorking.add(run.paneId);
          if (run.status === "injected") {
            runsStore.patch(run.id, { status: "working" });
          }
          continue;
        }

        // Vanaf hier: de pane is stil.
        if (run.status === "verifying") continue;
        if (awaitingApproval.has(run.paneId)) continue;
        if (Date.now() - run.startedAt < MIN_RUN_MS) continue;
        if (!sawWorking.has(run.paneId)) continue;

        void finishRun(run);
      }
    })
  );

  unsubs.push(
    subscribePaneState((event) => {
      if (event.state === "awaiting-approval") {
        awaitingApproval.add(event.paneId);
      } else {
        awaitingApproval.delete(event.paneId);
      }
    })
  );

  // Vangnet voor runs die nooit een idle-overgang halen (pane gesloten, proces
  // gestopt, agent vastgelopen).
  sweepTimer = window.setInterval(sweep, SWEEP_MS);

  return stopRunWatcher;
}

export function stopRunWatcher() {
  for (const fn of unsubs) fn();
  unsubs = [];
  if (sweepTimer !== null) {
    window.clearInterval(sweepTimer);
    sweepTimer = null;
  }
  sawWorking.clear();
  awaitingApproval.clear();
  preTextByRun.clear();
  chunksAtStart.clear();
}

function sweep() {
  const runsStore = useRunsStore.getState();
  const panes = new Set(useStore.getState().panes.map((p) => p.id));
  const now = Date.now();

  for (const run of runsStore.runs) {
    if (!isOpen(run.status)) continue;
    // De pane is weg: de run kan nooit meer afgerond worden.
    if (!panes.has(run.paneId)) {
      runsStore.setStatus(run.id, "cancelled");
      cleanupRun(run);
      continue;
    }
    if (now - run.startedAt > RUN_TIMEOUT_MS) {
      runsStore.patch(run.id, { note: "afgekapt na 30 minuten" });
      void finishRun(run);
      continue;
    }
    if (run.status === "verifying") continue;
    if (awaitingApproval.has(run.paneId)) continue;
    if (now - run.startedAt < MIN_RUN_MS) continue;

    // Onafhankelijke check, want subscribeIdle vuurt alleen bij een WIJZIGING van
    // de idle-set. Een run die begint en eindigt binnen één poll-tick zou anders
    // nooit een overgang zien en eeuwig "bezig" blijven.
    const activity = getPaneActivity(run.paneId);
    if (!activity || activity.exited) continue;
    const didWork = activity.dataChunks > (chunksAtStart.get(run.id) ?? 0);
    if (didWork && now - activity.lastDataAt >= QUIET_MS) {
      void finishRun(run);
    }
  }
}

/** Snapshot nemen, diff bepalen, en de verify-poort openen. */
async function finishRun(run: Run) {
  const runsStore = useRunsStore.getState();
  // Meteen uit de "open" set halen zodat de volgende idle-tick niet opnieuw
  // afrondt terwijl we nog bezig zijn.
  runsStore.patch(run.id, { status: "idle", endedAt: Date.now() });

  await captureOutput(run);
  await captureDiff(run);
  cleanupRun(run);

  const fresh = latest(run.id) ?? run;
  const mode = usePrefsStore.getState().verifyMode;
  const ws = useStore.getState().workspaces.find((w) => w.id === run.workspaceId);
  const checks = ws ? enabledChecks(ws) : [];

  if (mode === "auto" && checks.length > 0) {
    await verifyRun(fresh);
  }

  // "ask" laat de RunController de vraag stellen; die roept verifyRun() aan.
  notifyFinished(latest(run.id) ?? fresh);
}

/**
 * Leg vast wat er op het scherm staat.
 *
 * dumpPaneText geeft de hele scrollback, niet "sinds de injectie". Groeit de
 * buffer alleen aan het eind, dan is het verschil precies de nieuwe output.
 * Hertekent de TUI in plaats (het normale geval voor Claude Code), dan is de
 * staart van het scherm juist het goede antwoord: daar staat het eindrapport.
 */
async function captureOutput(run: Run) {
  const text = dumpPaneText(run.paneId);
  if (text === null) return;
  const pre = preTextByRun.get(run.id);
  const delta =
    pre && text.startsWith(pre) ? text.slice(pre.length) : text;
  const capped =
    delta.length <= MAX_OUTPUT_CHARS ? delta : delta.slice(-MAX_OUTPUT_CHARS);
  await useRunsStore.getState().setOutput(run.id, capped.trim());
}

async function captureDiff(run: Run) {
  if (!run.checkpoint) return;
  const ws = useStore.getState().workspaces.find((w) => w.id === run.workspaceId);
  if (!ws?.cwd) return;
  try {
    const stat = await diffStat(ws.cwd, run.checkpoint);
    useRunsStore.getState().patch(run.id, { diff: stat });
  } catch (err) {
    console.error("diff-stat mislukt", err);
  }
}

/** Draai de checks van deze workspace en zet de uitslag op de run. */
export async function verifyRun(run: Run): Promise<RunVerify[]> {
  const ws = useStore.getState().workspaces.find((w) => w.id === run.workspaceId);
  if (!ws) return [];
  const runsStore = useRunsStore.getState();
  // Geen cwd betekent dat er niets te draaien valt — dat is geen rode uitslag.
  // Zonder deze guard zou een lege resultatenlijst als "failed" gelezen worden.
  if (!ws.cwd || enabledChecks(ws).length === 0) return [];

  runsStore.patch(run.id, { status: "verifying", verify: [] });
  const collected: RunVerify[] = [];
  const results = await runVerify(ws, (r) => {
    collected.push(r);
    runsStore.patch(run.id, { verify: [...collected] });
  });
  const ok = results.length > 0 && results.every((r) => r.ok);
  runsStore.patch(run.id, {
    verify: results,
    status: ok ? "passed" : "failed",
    endedAt: Date.now(),
  });
  notifyFinished(latest(run.id) ?? run);
  return results;
}

function cleanupRun(run: Run) {
  preTextByRun.delete(run.id);
  chunksAtStart.delete(run.id);
  sawWorking.delete(run.paneId);
}

function latest(id: string): Run | undefined {
  return useRunsStore.getState().runs.find((r) => r.id === id);
}

function notifyFinished(run: Run) {
  for (const fn of stepListeners) fn(run);
}

/** Wacht deze pane op een goedkeuring van de gebruiker? */
export function isPaneAwaitingApproval(paneId: string): boolean {
  return awaitingApproval.has(paneId);
}
