import { invoke } from "./tauri";
import type { Flow, Run } from "../types";

// Runs en flows op schijf. Metadata gaat als één array in runs.json/flows.json;
// de zware tekst (prompt + output-snapshot) staat per run apart, zodat runs.json
// klein blijft en bij elke mutatie goedkoop te herschrijven is.

export async function listRuns(): Promise<Run[]> {
  const raw = await invoke<unknown>("load_runs");
  if (!Array.isArray(raw)) return [];
  return raw as Run[];
}

export function saveRuns(runs: Run[]): Promise<void> {
  return invoke("save_runs", { runs });
}

export async function listFlows(): Promise<Flow[]> {
  const raw = await invoke<unknown>("load_flows");
  if (!Array.isArray(raw)) return [];
  return raw as Flow[];
}

export function saveFlows(flows: Flow[]): Promise<void> {
  return invoke("save_flows", { flows });
}

export type RunTextKind = "prompt" | "output";

export function saveRunText(
  runId: string,
  kind: RunTextKind,
  content: string
): Promise<void> {
  return invoke("save_run_text", { runId, kind, content });
}

export function loadRunText(runId: string, kind: RunTextKind): Promise<string> {
  return invoke<string>("load_run_text", { runId, kind });
}

/** Ruim de tekstbestanden op van runs die door de retentie zijn afgevallen. */
export function deleteRunTexts(runIds: string[]): Promise<number> {
  return invoke<number>("delete_run_texts", { runIds });
}

/** Wis alle run-data. Gebruikt bij een accountwissel en door "Runs wissen". */
export function clearRuns(): Promise<void> {
  return invoke("clear_runs");
}

export interface CheckOutput {
  code: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
}

/**
 * Draai één verificatie-commando en geef de exit code terug.
 *
 * Moet buiten een PTY: de PTY-laag levert geen exit code (het `pty:<id>:exit`
 * event heeft een lege payload), en een build hoort de zichtbare terminal van de
 * gebruiker niet vol te schrijven.
 */
export function runCheck(
  cwd: string,
  command: string,
  timeoutMs: number
): Promise<CheckOutput> {
  return invoke<CheckOutput>("run_check", { cwd, command, timeoutMs });
}
