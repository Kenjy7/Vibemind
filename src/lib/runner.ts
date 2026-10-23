import { nanoid } from "nanoid";

import { setTaskInjector, useStore } from "../store";
import { useRunsStore } from "../store/runs";
import { usePrefsStore } from "../store/prefs";
import { checkpoint as gitCheckpoint, gitAvailable, repoInfo } from "./git";
import {
  beginTracking,
  rememberPreText,
  subscribeRunFinished,
  supersedeRun,
} from "./runWatcher";
import {
  dumpPaneText,
  getPaneActivity,
  injectSkill,
  submitPane,
  waitForPaneReady,
} from "./terminals";
import type { PaneId, Run, RunSource, Task, Workspace } from "../types";

// De enige plek waar een prompt een pane in gaat.
//
// Vóór deze module injecteerden vijf verschillende plekken los injectSkill():
// de drie takken van handleDragEnd, de skill-picker, en refreshTasksFromDisk
// (de MCP-lus). Elke injectie die niet hierlangs gaat, is een gat in het
// journaal — en dus ook een run zonder terugdraaipunt.

// Een checkpoint mag werk nooit ophouden. Duurt het langer, dan injecteren we
// zonder terugdraaipunt en zeggen we dat.
const CHECKPOINT_BUDGET_MS = 5000;
// Tijd tussen de geplakte prompt en de Enter, zodat de REPL de paste verwerkt
// heeft. Bracketed paste is één bericht, maar de TUI moet nog hertekenen.
const SUBMIT_SETTLE_MS = 200;
const BRIEFING_MAX_CHARS = 4000;

export interface StartRunOptions {
  paneId: PaneId;
  source: RunSource;
  sourceId?: string | null;
  label: string;
  /** De ruwe prompt: skill-body, bundelprompt of taak-body. */
  body: string;
  /**
   * Zelf Enter sturen? Laat leeg om de autoSubmit-pref te volgen: die staat
   * standaard op "flows", dus slepen gedraagt zich als altijd (jij verstuurt) en
   * alleen een flow verstuurt zelf — die kan anders niet doorlopen.
   */
  submit?: boolean;
  /**
   * Wachten tot de pane een prompt heeft staan.
   *
   * Standaard NEE, want slepen moet meteen voelen: wie een skill op een bezige
   * pane gooit, wil niet dat de app een halve minuut zwijgt. Claude Code zet
   * geplakte invoer zelf in de wachtrij. De flow-runner zet dit wél aan, want die
   * spawnt verse panes en moet weten dat de REPL er is.
   */
  waitReady?: boolean;
  flowRunId?: string | null;
  stepIndex?: number | null;
  /**
   * Komt deze prompt uit een MCP-taak? Zo'n body is potentieel
   * aanvaller-gestuurd en wordt daarom NOOIT automatisch verstuurd.
   */
  fromMcp?: boolean;
  /** Fix-poging voor een rode run: zie sendFailureToAgent. */
  fixOf?: string | null;
  fixAttempt?: number;
}

export interface StartRunResult {
  run: Run | null;
  error: string | null;
}

/**
 * Maak een checkpoint, voeg de briefing voor, injecteer, en leg het vast als Run.
 */
export async function startRun(o: StartRunOptions): Promise<StartRunResult> {
  const state = useStore.getState();
  const pane = state.panes.find((p) => p.id === o.paneId);
  if (!pane) return { run: null, error: "Deze pane bestaat niet meer." };
  const ws = state.workspaces.find((w) => w.id === pane.workspaceId);
  if (!ws) return { run: null, error: "Deze pane hoort bij geen workspace." };

  if (o.waitReady === true) {
    const ready = await waitForPaneReady(o.paneId);
    if (ready === "no-pane") {
      return {
        run: null,
        error: "Open eerst de workspace van deze pane, dan is de sessie er.",
      };
    }
    if (ready === "exited") {
      return { run: null, error: "Deze sessie is gestopt. Start hem opnieuw." };
    }
    // Een timeout is geen blokkade: een agent die lang bezig is, mag alsnog een
    // prompt in de wachtrij krijgen.
  } else if (!getPaneActivity(o.paneId)) {
    // Een pane uit een niet-actieve workspace staat wél in de store maar heeft
    // geen terminal: TerminalPane mount alleen voor de actieve workspace. Zonder
    // deze check zou de prompt in het niets verdwijnen.
    return {
      run: null,
      error: "Open eerst de workspace van deze pane, dan is de sessie er.",
    };
  }

  const runId = nanoid(12);
  const prefs = usePrefsStore.getState();

  // Wat stond er al op het scherm? Het verschil hiermee is straks de output van
  // deze run.
  rememberPreText(runId, dumpPaneText(o.paneId) ?? "");
  beginTracking(runId, o.paneId);

  // Checkpoint vóór de injectie: de agent mag niets geschreven hebben voordat de
  // snapshot bestaat.
  let checkpointSha: string | null = null;
  let headAtStart: string | null = null;
  let checkpointNote: string | null = null;
  if (prefs.checkpointsEnabled && ws.cwd) {
    const result = await makeCheckpoint(ws, runId, o.label);
    checkpointSha = result.sha;
    headAtStart = result.head;
    checkpointNote = result.note;
  } else if (!prefs.checkpointsEnabled) {
    checkpointNote = "checkpoints staan uit";
  } else {
    checkpointNote = "workspace heeft geen projectmap";
  }

  const preamble = buildBriefingPreamble(ws, o.paneId);
  const prompt = preamble ? `${preamble}\n${o.body}` : o.body;

  if (!injectSkill(o.paneId, prompt)) {
    return { run: null, error: "Kon niet in deze sessie schrijven." };
  }
  if (preamble) markBriefingSent(o.paneId);

  const run: Run = {
    id: runId,
    workspaceId: ws.id,
    paneId: o.paneId,
    source: o.source,
    sourceId: o.sourceId ?? null,
    label: o.label,
    promptChars: prompt.length,
    startedAt: Date.now(),
    endedAt: null,
    status: "injected",
    checkpoint: checkpointSha,
    headAtStart,
    verify: [],
    diff: null,
    hasOutput: false,
    outputTail: "",
    flowRunId: o.flowRunId ?? null,
    stepIndex: o.stepIndex ?? null,
    rating: null,
    note: checkpointNote,
    fixOf: o.fixOf ?? null,
    fixAttempt: o.fixAttempt,
  };

  const runs = useRunsStore.getState();
  // Eén open run per pane: add() sluit de vorige af. Meld dat aan de watcher,
  // anders blijft een flow die op die run wachtte eeuwig "running".
  const previous = runs.activeRunForPane(o.paneId);
  runs.add(run);
  if (previous) supersedeRun(previous);
  void runs.setPrompt(runId, prompt);

  // Versturen is een expliciete, app-gestuurde toetsaanslag — nooit iets dat uit
  // de prompt-inhoud komt. Een MCP-body verstuurt nooit automatisch, wat de pref
  // ook zegt: die tekst kan van buiten komen.
  const maySubmit = resolveSubmit(o, prefs.autoSubmit) && !o.fromMcp;
  if (maySubmit) {
    await sleep(SUBMIT_SETTLE_MS);
    if (submitPane(o.paneId)) {
      runs.patch(runId, { status: "working" });
    }
  }

  return { run, error: null };
}

function resolveSubmit(
  o: StartRunOptions,
  mode: "never" | "flows" | "always"
): boolean {
  if (o.submit !== undefined) return o.submit;
  if (mode === "always") return true;
  if (mode === "flows") return o.flowRunId != null;
  return false;
}

interface CheckpointOutcome {
  sha: string | null;
  head: string | null;
  note: string | null;
}

/**
 * Best-effort checkpoint binnen een tijdsbudget. Elke fout — geen git, midden in
 * een rebase, te groot, te traag — laat het werk gewoon doorgaan.
 */
async function makeCheckpoint(
  ws: Workspace,
  runId: string,
  label: string
): Promise<CheckpointOutcome> {
  if (!(await gitAvailable())) {
    return { sha: null, head: null, note: "git niet gevonden" };
  }
  try {
    const info = await withTimeout(repoInfo(ws.cwd), CHECKPOINT_BUDGET_MS);
    if (!info || !info.isRepo) {
      return { sha: null, head: null, note: "geen git-repo — geen terugknop" };
    }
    const cp = await withTimeout(
      gitCheckpoint(ws.cwd, runId, label),
      CHECKPOINT_BUDGET_MS
    );
    if (!cp) {
      return { sha: null, head: info.head, note: "checkpoint duurde te lang" };
    }
    return { sha: cp.sha, head: cp.head ?? info.head, note: null };
  } catch (err) {
    console.error("checkpoint mislukt", err);
    return { sha: null, head: null, note: `checkpoint mislukt: ${short(err)}` };
  }
}

// ---- Briefing ------------------------------------------------------------

// Welke panes de briefing deze sessie al gehad hebben. Claude houdt hem in
// context, dus hem bij elke stap herhalen kost alleen tokens.
const briefingSent = new Set<string>();

function markBriefingSent(paneId: string) {
  briefingSent.add(paneId);
}

export function forgetBriefing(paneId: string) {
  briefingSent.delete(paneId);
}

/**
 * De projectbriefing als prompt-voorvoegsel. In het Engels, zoals de
 * skill-bodies: de agent leest dit, de gebruiker schrijft het.
 */
export function buildBriefingPreamble(
  ws: Workspace,
  paneId?: string
): string | null {
  const prefs = usePrefsStore.getState();
  if (prefs.briefingMode === "off") return null;
  if (!ws.briefingEnabled) return null;
  const text = (ws.briefing ?? "").trim();
  if (!text) return null;
  if (
    prefs.briefingMode === "first-per-pane" &&
    paneId &&
    briefingSent.has(paneId)
  ) {
    return null;
  }
  const capped =
    text.length <= BRIEFING_MAX_CHARS
      ? text
      : `${text.slice(0, BRIEFING_MAX_CHARS)}\n[…truncated]`;
  return `# Project briefing — ${ws.name}\n${capped}\n---\n`;
}

// ---- Herbruiken ----------------------------------------------------------

/** Draai een eerdere run opnieuw, in dezelfde of een andere pane. */
export async function rerunRun(
  runId: string,
  targetPaneId?: PaneId
): Promise<StartRunResult> {
  const runs = useRunsStore.getState();
  const run = runs.runs.find((r) => r.id === runId);
  if (!run) return { run: null, error: "Deze run bestaat niet meer." };
  const body = await runs.loadText(runId, "prompt");
  if (!body) {
    return { run: null, error: "De prompt van deze run is niet meer bewaard." };
  }
  return startRun({
    paneId: targetPaneId ?? run.paneId,
    source: run.source,
    sourceId: run.sourceId,
    label: run.label,
    // De opgeslagen prompt bevat de briefing al; niet nog eens voorvoegen.
    body,
  });
}

/** Maak van een run een taak, zodat je hem later opnieuw kan oppakken. */
export async function promoteRunToTask(runId: string): Promise<Task | null> {
  const runs = useRunsStore.getState();
  const run = runs.runs.find((r) => r.id === runId);
  if (!run) return null;
  const body = await runs.loadText(runId, "prompt");
  return useStore
    .getState()
    .addTask(run.workspaceId, run.label, body || run.label);
}

// ---- Hulpjes -------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** Resolve met null als het langer duurt dan `ms`. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let done = false;
    const timer = window.setTimeout(() => {
      done = true;
      resolve(null);
    }, ms);
    promise
      .then((v) => {
        if (done) return;
        window.clearTimeout(timer);
        resolve(v);
      })
      .catch(() => {
        if (done) return;
        window.clearTimeout(timer);
        resolve(null);
      });
  });
}

function short(err: unknown): string {
  return String(err).slice(0, 120);
}
// ---- Fout terug naar de agent ---------------------------------------------

/**
 * Stuur de rode controles van een run terug naar de pane waar hij liep, als
 * nieuwe run: "dit faalt, los het op". Zo eindigt een rode build niet bij jou
 * die de fout kopieert, maar bij de agent die hem veroorzaakte.
 *
 * Verstuurt zelf (Enter): het is een expliciete keuze, via de knop of via de
 * autoFixAttempts-pref. De uitvoer komt van je eigen build, niet van buiten.
 */
export async function sendFailureToAgent(
  runId: string,
  flow?: { flowRunId: string; stepIndex: number }
): Promise<StartRunResult> {
  const run = useRunsStore.getState().runs.find((r) => r.id === runId);
  if (!run) return { run: null, error: "Deze run bestaat niet meer." };
  const failed = run.verify.filter((v) => !v.ok);
  if (failed.length === 0) {
    return { run: null, error: "Deze run heeft geen rode controles." };
  }
  const attempt = (run.fixAttempt ?? 0) + 1;
  // Altijd naar de oorspronkelijke run verwijzen, zodat de keten één label houdt.
  const original = run.fixOf
    ? useRunsStore.getState().runs.find((r) => r.id === run.fixOf) ?? run
    : run;
  return startRun({
    paneId: run.paneId,
    source: "manual",
    sourceId: null,
    label: `Fix ${attempt}: ${failed[0].label} — ${original.label}`,
    body: buildFixPrompt(original.label, failed),
    submit: true,
    flowRunId: flow?.flowRunId ?? null,
    stepIndex: flow?.stepIndex ?? null,
    fixOf: original.id,
    fixAttempt: attempt,
  });
}

/** De fix-prompt. In het Engels, zoals de skill-bodies: de agent leest dit. */
export function buildFixPrompt(label: string, failed: Run["verify"]): string {
  const sections = failed.map((v) => {
    const why = v.timedOut ? "timed out" : `exit code ${v.code ?? "?"}`;
    return [
      `## ${v.label} — \`${v.command}\` (${why})`,
      "```",
      v.tail.trim() || "(no output)",
      "```",
    ].join("\n");
  });
  return [
    `The verification checks failed after your last change ("${label}").`,
    "",
    ...sections,
    "",
    "Fix the root cause so these commands pass. Do not disable, skip or weaken",
    "checks, tests or type rules to make them pass. Run the failing command",
    "yourself to confirm, then reply with one line summarising the fix.",
  ].join("\n");
}

// Runs waarvoor we al een automatische fix stuurden. Een run kan twee keer als
// "failed" gemeld worden (verifyRun én finishRun); één poging per run.
const autoFixed = new Set<string>();

/**
 * Automatisch herstellen: een rode controle op een gewone run gaat terug naar
 * de agent, tot autoFixAttempts pogingen. Flows regelen dit zelf in hun
 * controle-stap. Eén keer bij boot aanroepen (App.tsx).
 */
export function startAutoFix(): () => void {
  return subscribeRunFinished((run) => {
    if (run.status !== "failed" || run.flowRunId) return;
    const max = usePrefsStore.getState().autoFixAttempts;
    if ((run.fixAttempt ?? 0) >= max) return;
    if (autoFixed.has(run.id)) return;
    autoFixed.add(run.id);
    void sendFailureToAgent(run.id).then(({ error }) => {
      if (error) console.warn("automatisch herstellen mislukt:", error);
    });
  });
}

// ---- MCP-lus -------------------------------------------------------------

/**
 * Laat een via MCP toegewezen taak ook door de runner lopen, zodat die injectie
 * net zo goed een checkpoint, een journaalregel en een verify krijgt.
 *
 * Eén keer bij boot aanroepen (App.tsx). fromMcp staat aan: zo'n body komt van
 * buiten en wordt daarom nooit automatisch verstuurd.
 */
export function registerMcpTaskInjector() {
  setTaskInjector(({ paneId, body, taskId, title }) => {
    void startRun({
      paneId,
      source: "task",
      sourceId: taskId,
      label: title || "Taak",
      body,
      fromMcp: true,
      // De pane bestaat al en de agent kan midden in iets zitten; niet wachten.
      waitReady: false,
    }).then(({ error }) => {
      if (error) console.warn("MCP-taak injecteren mislukt:", error);
    });
  });
}
