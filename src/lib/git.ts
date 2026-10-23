import { invoke } from "./tauri";

// Frontend-kant van het git-veiligheidsnet. Alle commando's draaien in Rust
// (src-tauri/src/git.rs) en zijn daar gebonden aan de FsRoots-allowlist, dus
// alleen binnen een gekoppelde workspace-map.

export interface RepoInfo {
  isRepo: boolean;
  root: string | null;
  head: string | null;
  branch: string | null;
  dirty: boolean;
}

export interface CheckpointRef {
  sha: string;
  tree: string;
  head: string | null;
}

export interface DiffStat {
  files: number;
  insertions: number;
  deletions: number;
}

export interface DiffFile {
  path: string;
  /** "M" gewijzigd · "A" nieuw · "D" verwijderd */
  status: string;
  insertions: number;
  deletions: number;
  untracked: boolean;
}

export interface RestorePlan {
  restore: string[];
  /** Bestanden die ná het checkpoint zijn ontstaan en dus VERDWIJNEN. */
  delete: string[];
}

export interface RestoreResult {
  restored: string[];
  deleted: string[];
  /** Checkpoint van vlak vóór het terugdraaien — undo van de undo. */
  safetySha: string;
}

// Eén keer vaststellen of git er is; het antwoord verandert niet tijdens een
// sessie en elke check kost een procesopstart.
let availablePromise: Promise<boolean> | null = null;

export function gitAvailable(): Promise<boolean> {
  if (!availablePromise) {
    availablePromise = invoke<boolean>("git_available").catch(() => false);
  }
  return availablePromise;
}

export function repoInfo(cwd: string): Promise<RepoInfo> {
  return invoke<RepoInfo>("git_repo_info", { cwd });
}

/**
 * Leg de volledige werkmap vast op refs/vibemind/checkpoints/<runId>.
 *
 * Raakt de index, HEAD, de werkmap en de stash van de gebruiker niet aan — zie
 * de uitleg boven src-tauri/src/git.rs.
 */
export function checkpoint(
  cwd: string,
  runId: string,
  label: string
): Promise<CheckpointRef> {
  return invoke<CheckpointRef>("git_checkpoint", { cwd, runId, label });
}

// `toSha` leeg = vergelijk met de werkmap zoals die NU is.

export function diffFiles(
  cwd: string,
  fromSha: string,
  toSha?: string | null
): Promise<DiffFile[]> {
  return invoke<DiffFile[]>("git_diff_files", { cwd, fromSha, toSha: toSha ?? null });
}

export function diffStat(
  cwd: string,
  fromSha: string,
  toSha?: string | null
): Promise<DiffStat> {
  return invoke<DiffStat>("git_diff_stat", { cwd, fromSha, toSha: toSha ?? null });
}

export function diffText(
  cwd: string,
  fromSha: string,
  toSha?: string | null,
  path?: string
): Promise<string> {
  return invoke<string>("git_diff_text", {
    cwd,
    fromSha,
    toSha: toSha ?? null,
    path: path ?? null,
  });
}

/**
 * Wat zou terugdraaien doen? Puur lezend, zodat de gebruiker de exacte lijst
 * ziet vóór er iets gebeurt — met name wélke bestanden verdwijnen.
 */
export function restorePlan(cwd: string, sha: string): Promise<RestorePlan> {
  return invoke<RestorePlan>("git_restore_plan", { cwd, sha });
}

/**
 * Zet de werkmap terug naar `sha`. Maakt eerst zelf een checkpoint.
 *
 * Dit VERWIJDERT bestanden die ná het checkpoint zijn ontstaan; roep altijd
 * eerst restorePlan aan en laat de gebruiker die lijst bevestigen.
 */
export function restore(
  cwd: string,
  sha: string,
  paths?: string[]
): Promise<RestoreResult> {
  return invoke<RestoreResult>("git_restore", {
    cwd,
    sha,
    paths: paths ?? null,
  });
}

export function pruneCheckpoints(cwd: string, keepDays: number): Promise<number> {
  return invoke<number>("git_prune_checkpoints", { cwd, keepDays });
}
