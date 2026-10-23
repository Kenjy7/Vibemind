import { readTextFile, registerFsRoots } from "./fs";
import { runCheck } from "./runsApi";
import { useStore } from "../store";
import type { RunVerify, Workspace, WorkspaceCheck } from "../types";

// Verificatie: draait de build/test-commando's van een project ná een run, zodat
// je meteen ziet of de agent iets gesloopt heeft.
//
// Checks zijn bewust LOKAAL (ze synchroniseren niet via Supabase, anders dan de
// briefing). Een check is een shell-commando dat op deze machine uitgevoerd
// wordt; zou het van de server komen, dan kon een teamlid — of een overgenomen
// account — code op jouw machine laten draaien zodra verifyMode op "auto" staat.
// Dat risico is niet waard wat het oplevert: `pnpm build` typ je in tien
// seconden zelf.

const DEFAULT_TIMEOUT_MS = 180_000;
// De staart is genoeg om de fout te zien zonder runs.json te laten ontploffen.
const MAX_TAIL = 4000;

function nid(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Stel checks vóór op basis van wat er in de projectmap staat. Voorstellen, niet
 * opdringen: de gebruiker bevestigt in de projectinstellingen.
 *
 * Leest via de bestaande sandboxed readTextFile, dus geen nieuw Rust nodig.
 */
export async function detectChecks(cwd: string): Promise<WorkspaceCheck[]> {
  if (!cwd) return [];
  const found: WorkspaceCheck[] = [];

  const pkgRaw = await readTextFile(`${cwd}/package.json`).catch(() => null);
  if (pkgRaw) {
    let scripts: Record<string, unknown> = {};
    let devDeps: Record<string, unknown> = {};
    try {
      const pkg = JSON.parse(pkgRaw) as {
        scripts?: Record<string, unknown>;
        devDependencies?: Record<string, unknown>;
        dependencies?: Record<string, unknown>;
      };
      scripts = pkg.scripts ?? {};
      devDeps = { ...(pkg.devDependencies ?? {}), ...(pkg.dependencies ?? {}) };
    } catch {
      // Kapotte package.json is geen reden om te falen — geen voorstellen dan.
    }
    const runner = await detectRunner(cwd);
    if (scripts.build) {
      found.push(check("Build", `${runner} run build`));
    }
    if (scripts.typecheck) {
      found.push(check("Types", `${runner} run typecheck`));
    } else if (devDeps.typescript) {
      found.push(check("Types", `${runner} exec tsc --noEmit`));
    }
    if (scripts.lint) {
      found.push(check("Lint", `${runner} run lint`, false));
    }
    // Tests staan standaard AAN: build en types vangen geen gedragsregressies.
    // Het placeholder-script van `npm init` faalt altijd en telt dus niet.
    if (typeof scripts.test === "string" && !/no test specified/i.test(scripts.test)) {
      found.push(check("Tests", `${runner} run test`));
    }
  }

  const cargoRaw = await readTextFile(`${cwd}/Cargo.toml`).catch(() => null);
  if (cargoRaw) {
    found.push(check("Cargo", "cargo check"));
  }

  return found;
}

/**
 * Stel de checks van een workspace automatisch in als dat nog nooit gebeurde.
 *
 * `checks === undefined` betekent "nooit ingesteld"; een lege lijst is een
 * bewuste keuze van de gebruiker en blijft staan. Zo werkt verificatie bij een
 * nieuw project meteen, zonder eerst de projectinstellingen in te moeten.
 */
export async function autoSetupChecks(workspaceId: string): Promise<number> {
  const ws = useStore.getState().workspaces.find((w) => w.id === workspaceId);
  if (!ws?.cwd || ws.checks !== undefined) return 0;
  // De fs-commands weigeren paden buiten geregistreerde roots; bij een vers
  // gekoppelde map kan de App-effect nog niet gedraaid hebben.
  await registerFsRoots([ws.cwd]).catch(() => undefined);
  const found = await detectChecks(ws.cwd);
  // Opnieuw lezen: de gebruiker kan intussen zelf iets ingesteld hebben.
  const fresh = useStore.getState().workspaces.find((w) => w.id === workspaceId);
  if (!fresh || fresh.checks !== undefined) return 0;
  useStore.getState().setWorkspaceChecks(workspaceId, found);
  return found.length;
}

function check(label: string, command: string, enabled = true): WorkspaceCheck {
  return { id: nid(), label, command, enabled };
}

/** Welke package manager gebruikt dit project? Afgeleid uit de lockfile. */
async function detectRunner(cwd: string): Promise<string> {
  const candidates: [string, string][] = [
    ["pnpm-lock.yaml", "pnpm"],
    ["bun.lockb", "bun"],
    ["yarn.lock", "yarn"],
    ["package-lock.json", "npm"],
  ];
  for (const [file, runner] of candidates) {
    const hit = await readTextFile(`${cwd}/${file}`).catch(() => null);
    if (hit !== null) return runner;
  }
  return "npm";
}

// Twee panes in dezelfde workspace die tegelijk `pnpm build` starten schrijven
// in dezelfde output-map en verzieken elkaars resultaat. Daarom serialiseren we
// per cwd: elke nieuwe verify-reeks wacht op de vorige in diezelfde map.
const queues = new Map<string, Promise<unknown>>();

function serialize<T>(cwd: string, job: () => Promise<T>): Promise<T> {
  const prev = queues.get(cwd) ?? Promise.resolve();
  const next = prev.then(job, job);
  // Fouten in de keten mogen de volgende job niet blokkeren.
  queues.set(
    cwd,
    next.catch(() => undefined)
  );
  return next;
}

export function enabledChecks(ws: Workspace): WorkspaceCheck[] {
  return (ws.checks ?? []).filter((c) => c.enabled && c.command.trim());
}

/**
 * Draai de aangezette checks van een workspace, één voor één, en meld elk
 * resultaat zodra het binnen is zodat de UI check-per-check kan vergroenen.
 */
export async function runVerify(
  ws: Workspace,
  onEach?: (result: RunVerify) => void
): Promise<RunVerify[]> {
  const checks = enabledChecks(ws);
  if (checks.length === 0 || !ws.cwd) return [];

  return serialize(ws.cwd, async () => {
    const results: RunVerify[] = [];
    for (const c of checks) {
      const result = await runOne(ws.cwd, c);
      results.push(result);
      onEach?.(result);
      // Faalt de build, dan is de rest ruis: stop en meld wat er stuk is.
      if (!result.ok) break;
    }
    return results;
  });
}

async function runOne(cwd: string, c: WorkspaceCheck): Promise<RunVerify> {
  const startedAt = Date.now();
  try {
    const out = await runCheck(cwd, c.command, DEFAULT_TIMEOUT_MS);
    return {
      checkId: c.id,
      label: c.label,
      command: c.command,
      code: out.code,
      ok: out.code === 0 && !out.timedOut,
      durationMs: out.durationMs,
      timedOut: out.timedOut,
      tail: tail(`${out.stdout}\n${out.stderr}`.trim()),
      ranAt: startedAt,
    };
  } catch (err) {
    // Commando niet te starten (binary ontbreekt, map weg): dat is een rood
    // resultaat met de foutmelding, geen crash.
    return {
      checkId: c.id,
      label: c.label,
      command: c.command,
      code: null,
      ok: false,
      durationMs: Date.now() - startedAt,
      timedOut: false,
      tail: String(err),
      ranAt: startedAt,
    };
  }
}

function tail(s: string): string {
  return s.length <= MAX_TAIL ? s : `…\n${s.slice(-MAX_TAIL)}`;
}
