import { nanoid } from "nanoid";

import { useStore } from "../store";
import { useRunsStore } from "../store/runs";
import { usePrefsStore } from "../store/prefs";
import { buildBundlePrompt, DEFAULT_BUNDLES } from "./bundles";
import { buildStepPrompt } from "./flows";
import { enabledChecks } from "./checks";
import { sendFailureToAgent, startRun } from "./runner";
import { subscribeRunFinished, verifyRun } from "./runWatcher";
import { waitForPaneReady } from "./terminals";
import type { Flow, FlowRun, FlowStep, PaneId, Run } from "../types";

// De stap-runner. Eén flow = één FlowRun; elke injecterende stap = één Run, dus
// alles wat het journaal, de checkpoints en de verify al doen, geldt ook binnen
// een flow.
//
// Doorgaan gebeurt op het afronden van de vorige Run, niet op een timer: de
// runWatcher meldt wanneer een pane écht klaar is (en houdt hem tegen zolang
// Claude op jóuw goedkeuring wacht). Volgens flowAdvanceMode gaat de flow dan
// zelf door of vraagt hij het eerst.

// Hoeveel panes een parallelle stap mag openen.
export const MAX_PARALLEL_PANES = 6;

type Waiting = {
  flowRunId: string;
  reason: "gate" | "advance" | "check-failed";
  label: string;
  nextLabel: string | null;
};

type WaitListener = (waiting: Waiting[]) => void;

const waitListeners = new Set<WaitListener>();
let waiting: Waiting[] = [];

export function subscribeFlowWaiting(fn: WaitListener): () => void {
  waitListeners.add(fn);
  fn(waiting);
  return () => {
    waitListeners.delete(fn);
  };
}

function setWaiting(next: Waiting[]) {
  waiting = next;
  for (const fn of waitListeners) fn(waiting);
}

function addWaiting(w: Waiting) {
  setWaiting([...waiting.filter((x) => x.flowRunId !== w.flowRunId), w]);
}

function clearWaiting(flowRunId: string) {
  setWaiting(waiting.filter((x) => x.flowRunId !== flowRunId));
}

// De flow-definities die op dit moment lopen, zodat we per FlowRun de stappen
// kennen zonder de flows-store te hoeven raadplegen (een flow kan tijdens een
// run geëdit worden).
const activeFlows = new Map<string, Flow>();

let unsubFinished: (() => void) | null = null;

/** Eén keer bij boot aanroepen, ná startRunWatcher. */
export function startFlowRunner(): () => void {
  stopFlowRunner();
  unsubFinished = subscribeRunFinished((run) => {
    if (!run.flowRunId) return;
    void onStepFinished(run);
  });
  return stopFlowRunner;
}

export function stopFlowRunner() {
  unsubFinished?.();
  unsubFinished = null;
  activeFlows.clear();
  setWaiting([]);
}

/** Start een flow in een bestaande pane, of in een verse als paneId leeg is. */
export async function startFlow(
  flow: Flow,
  workspaceId: string,
  paneId?: PaneId
): Promise<{ flowRun: FlowRun | null; error: string | null }> {
  const store = useStore.getState();
  const ws = store.workspaces.find((w) => w.id === workspaceId);
  if (!ws) return { flowRun: null, error: "Onbekende workspace." };

  let target = paneId ?? null;
  if (!target) {
    // Klik-om-te-spawnen: verse pane, wachten tot de REPL er is, dan pas
    // injecteren. Precies de timing die dit eerder blokkeerde.
    const pane = store.addPane(workspaceId, { command: "claude", title: flow.name });
    target = pane.id;
    const ready = await waitForPaneReady(target);
    if (ready === "no-pane" || ready === "exited") {
      return { flowRun: null, error: "De nieuwe sessie kwam niet op." };
    }
  }

  const flowRun: FlowRun = {
    id: nanoid(10),
    flowId: flow.id,
    workspaceId,
    stepIndex: -1,
    status: "running",
    runIds: [],
    paneId: target,
    startedAt: Date.now(),
    endedAt: null,
  };
  activeFlows.set(flowRun.id, flow);
  useRunsStore.getState().upsertFlowRun(flowRun);

  await advance(flowRun.id);
  return { flowRun, error: null };
}

/** Ga naar de volgende stap. Gebruikt door de UI-knop en door auto-doorgaan. */
export async function advance(flowRunId: string): Promise<void> {
  clearWaiting(flowRunId);
  const runsStore = useRunsStore.getState();
  const flowRun = runsStore.flowRuns.find((f) => f.id === flowRunId);
  const flow = activeFlows.get(flowRunId);
  if (!flowRun || !flow) return;
  if (flowRun.status === "done" || flowRun.status === "cancelled") return;

  const nextIndex = flowRun.stepIndex + 1;
  if (nextIndex >= flow.steps.length) {
    finish(flowRunId, "done");
    return;
  }

  const step = flow.steps[nextIndex];
  runsStore.patchFlowRun(flowRunId, { stepIndex: nextIndex, status: "running" });

  // Een poort injecteert niets: hij wacht op de gebruiker.
  if (step.kind === "gate") {
    runsStore.patchFlowRun(flowRunId, { status: "waiting-gate" });
    addWaiting({
      flowRunId,
      reason: "gate",
      label: step.label,
      nextLabel: flow.steps[nextIndex + 1]?.label ?? null,
    });
    return;
  }

  if (step.kind === "check") {
    await runCheckStep(flowRunId, step, flow);
    return;
  }

  await runPromptStep(flowRunId, step, flow);
}

async function runPromptStep(flowRunId: string, step: FlowStep, flow: Flow) {
  const runsStore = useRunsStore.getState();
  const flowRun = runsStore.flowRuns.find((f) => f.id === flowRunId);
  if (!flowRun?.paneId) return;

  const skills = useStore.getState().skills;
  const body = buildStepPrompt(step, skills, (bundleId) => {
    const bundle = DEFAULT_BUNDLES.find((b) => b.id === bundleId);
    return bundle ? buildBundlePrompt(bundle, skills) : null;
  });

  if (!body) {
    // Een stap die naar een verwijderde skill wijst mag de flow niet doodleggen.
    console.warn(`flow-stap "${step.label}" heeft geen prompt — overgeslagen`);
    await advance(flowRunId);
    return;
  }

  let paneId = flowRun.paneId;
  if (step.target === "new") {
    const pane = useStore
      .getState()
      .addPane(flowRun.workspaceId, { command: "claude", title: step.label });
    paneId = pane.id;
    await waitForPaneReady(paneId);
    runsStore.patchFlowRun(flowRunId, { paneId });
  }

  // Tijdens het wachten op een verse pane kan de flow geannuleerd zijn.
  if (!stillRunning(flowRunId)) return;

  const { run, error } = await startRun({
    paneId,
    source: "flow",
    sourceId: flow.id,
    label: `${flow.name} · ${step.label}`,
    body,
    flowRunId,
    stepIndex: flowRun.stepIndex,
    // Binnen een flow moet er verstuurd worden, anders kan hij niet doorlopen.
    // De pref bepaalt of dat automatisch mag; "never" laat de gebruiker
    // versturen en de flow wacht gewoon.
    submit: usePrefsStore.getState().autoSubmit !== "never",
  });

  if (error || !run) {
    if (stillRunning(flowRunId)) fail(flowRunId, error ?? "Kon de stap niet starten.");
    return;
  }
  // Verse stand lezen: flowRun hierboven is van vóór de awaits.
  const fresh = useRunsStore.getState().flowRuns.find((f) => f.id === flowRunId);
  runsStore.patchFlowRun(flowRunId, {
    runIds: [...(fresh?.runIds ?? flowRun.runIds), run.id],
  });
}

function stillRunning(flowRunId: string): boolean {
  const f = useRunsStore.getState().flowRuns.find((x) => x.id === flowRunId);
  return f?.status === "running" && activeFlows.has(flowRunId);
}

async function runCheckStep(flowRunId: string, step: FlowStep, flow: Flow) {
  const runsStore = useRunsStore.getState();
  const flowRun = runsStore.flowRuns.find((f) => f.id === flowRunId);
  if (!flowRun) return;
  const ws = useStore
    .getState()
    .workspaces.find((w) => w.id === flowRun.workspaceId);

  // Geen checks ingesteld? Dan is dit geen blokkade, maar een lege stap.
  if (!ws || enabledChecks(ws).length === 0) {
    await advance(flowRunId);
    return;
  }

  // Hang de uitslag aan de laatste run van deze flow, zodat de chip op de pane
  // en de run-rij hem laten zien.
  const lastRunId = flowRun.runIds[flowRun.runIds.length - 1];
  const lastRun = runsStore.runs.find((r) => r.id === lastRunId);
  if (!lastRun) {
    await advance(flowRunId);
    return;
  }

  const results = await verifyRun(lastRun);
  const ok = results.length > 0 && results.every((r) => r.ok);
  if (ok || !step.requirePass) {
    await advance(flowRunId);
    return;
  }

  // Rood: eerst de agent zelf laten herstellen, als dat mag. De fix-run hoort
  // bij deze flow en deze stap; als hij klaar is, draait onStepFinished deze
  // controle opnieuw.
  const maxFix = usePrefsStore.getState().autoFixAttempts;
  if ((lastRun.fixAttempt ?? 0) < maxFix && stillRunning(flowRunId)) {
    const fix = await sendFailureToAgent(lastRun.id, {
      flowRunId,
      stepIndex: flowRun.stepIndex,
    });
    if (fix.run) {
      const fresh = useRunsStore.getState().flowRuns.find((f) => f.id === flowRunId);
      runsStore.patchFlowRun(flowRunId, {
        runIds: [...(fresh?.runIds ?? flowRun.runIds), fix.run.id],
      });
      return;
    }
    console.warn("automatisch herstellen mislukt:", fix.error);
  }

  // Rood en de stap eist groen: stop en laat de gebruiker kiezen.
  runsStore.patchFlowRun(flowRunId, { status: "waiting-gate" });
  const failed = results.find((r) => !r.ok);
  addWaiting({
    flowRunId,
    reason: "check-failed",
    label: failed ? `${failed.label} faalde` : "Controle faalde",
    nextLabel: flow.steps[flowRun.stepIndex + 1]?.label ?? null,
  });
}

/** Een stap-run is afgerond — doorgaan of eerst vragen. */
async function onStepFinished(run: Run) {
  const flowRunId = run.flowRunId;
  if (!flowRunId) return;
  const runsStore = useRunsStore.getState();
  const flowRun = runsStore.flowRuns.find((f) => f.id === flowRunId);
  const flow = activeFlows.get(flowRunId);
  if (!flowRun || !flow) return;
  if (flowRun.status !== "running") return;
  // Alleen de run van de huidige stap mag de flow vooruit duwen.
  if (run.stepIndex !== flowRun.stepIndex) return;
  // Een run die nog aan het verifiëren is, is nog niet klaar.
  if (run.status === "verifying") return;

  // De sessie is gestopt of de pane is weg: een volgende stap zou in het niets
  // verdwijnen.
  if (run.status === "cancelled") {
    fail(flowRunId, `Stap ${flowRun.stepIndex + 1}: ${run.note ?? "afgebroken"}`);
    return;
  }

  // Een fix-poging binnen een controle-stap is klaar: controleer opnieuw in
  // plaats van door te gaan. Was hij al groen geverifieerd (verifyMode auto),
  // dan hoeft dat niet nog eens.
  const current = flow.steps[flowRun.stepIndex];
  if (run.fixOf && current?.kind === "check") {
    if (run.status === "passed") await advance(flowRunId);
    else await runCheckStep(flowRunId, current, flow);
    return;
  }

  const mode = usePrefsStore.getState().flowAdvanceMode;
  const next = flow.steps[flowRun.stepIndex + 1];

  // Iemand heeft zelf een prompt in deze pane gezet terwijl de stap liep. Niet
  // automatisch doorgaan bovenop dat werk: wachten tot de gebruiker kiest.
  const intruder = runsStore.activeRunForPane(run.paneId);
  if (intruder && intruder.flowRunId !== flowRunId) {
    runsStore.patchFlowRun(flowRunId, { status: "waiting-gate" });
    addWaiting({
      flowRunId,
      reason: "advance",
      label: `Stap ${flowRun.stepIndex + 1} onderbroken door een eigen prompt`,
      nextLabel: next?.label ?? null,
    });
    return;
  }

  if (mode === "off") {
    runsStore.patchFlowRun(flowRunId, { status: "waiting-gate" });
    addWaiting({
      flowRunId,
      reason: "advance",
      label: `Stap ${flowRun.stepIndex + 1} klaar`,
      nextLabel: next?.label ?? null,
    });
    return;
  }

  if (mode === "ask") {
    if (!next) {
      finish(flowRunId, "done");
      return;
    }
    runsStore.patchFlowRun(flowRunId, { status: "waiting-gate" });
    addWaiting({
      flowRunId,
      reason: "advance",
      label: `Stap ${flowRun.stepIndex + 1}/${flow.steps.length} klaar`,
      nextLabel: next.label,
    });
    return;
  }

  await advance(flowRunId);
}

/** Sla de huidige stap over. */
export async function skipStep(flowRunId: string): Promise<void> {
  await advance(flowRunId);
}

export function cancelFlow(flowRunId: string) {
  // Panes en processen blijven bewust staan: het werk van de gebruiker mag niet
  // verdwijnen omdat de pipeline stopt.
  finish(flowRunId, "cancelled");
}

function finish(flowRunId: string, status: FlowRun["status"]) {
  clearWaiting(flowRunId);
  useRunsStore
    .getState()
    .patchFlowRun(flowRunId, { status, endedAt: Date.now() });
  activeFlows.delete(flowRunId);
}

function fail(flowRunId: string, message: string) {
  console.error("flow gestopt:", message);
  clearWaiting(flowRunId);
  useRunsStore.getState().patchFlowRun(flowRunId, {
    status: "failed",
    endedAt: Date.now(),
  });
  activeFlows.delete(flowRunId);
}
