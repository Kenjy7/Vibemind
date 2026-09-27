// Demo-modus voor de productvideo's. Bootst de app in een gewone browser
// (Playwright) alsof ze ingelogd in de desktop-app draait: een nep-Tauri-laag
// die invoke/listen opvangt, panes met gescripte "Claude"-output voedt, en
// geseede workspaces/taken teruggeeft. Alles is guarded op ?demo=1 + DEV, zodat
// de Tauri- en web-productiebuilds dit nooit activeren.
//
// Aanhaakpunten: src/lib/tauri.ts (invoke/listen → demoInvoke/demoListen). De
// rest van de app blijft ongewijzigd; pty.ts en terminals.ts lopen vanzelf via
// die wrappers.

import { CLAUDE_SCRIPTS, INJECT_ACK, SHELL_SCRIPT, type Script } from "./scripts";
import { demoPersistedState, demoTasks } from "./seed";

type DemoEvent = { event: string; id: number; payload: unknown };
type DemoHandler = (e: DemoEvent) => void;

// ── Flag ────────────────────────────────────────────────────────────────────
let cached: boolean | null = null;
export function isDemo(): boolean {
  if (cached !== null) return cached;
  try {
    cached =
      import.meta.env.DEV &&
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("demo");
  } catch {
    cached = false;
  }
  return cached;
}

// ── Mini event-bus (vervangt Tauri's event-systeem in demo) ─────────────────
const subs = new Map<string, Set<DemoHandler>>();

export function demoEmit(event: string, payload: unknown): void {
  const set = subs.get(event);
  if (!set) return;
  for (const fn of set) fn({ event, id: 0, payload });
}

export function demoListen(event: string, handler: DemoHandler): Promise<() => void> {
  let set = subs.get(event);
  if (!set) {
    set = new Set();
    subs.set(event, set);
  }
  set.add(handler);
  return Promise.resolve(() => {
    set?.delete(handler);
  });
}

// ── Gescripte PTY-streaming ─────────────────────────────────────────────────
let ptyCounter = 0;
let claudeCounter = 0;
let demoCheckpoints = 0;

// De Enter die de runner los van de geplakte prompt stuurt (submitPane).
const SUBMIT_KEY = "\r";

// Kort "de agent doet iets"-scriptje voor na een submit, zodat er echt een
// working-naar-idle-overgang te zien is in de browser.
const DEMO_WORK_SCRIPT: Script = [
  { delay: 120, text: "\r\nAan de slag...\r\n" },
  { delay: 700, text: "  - quotes.ts aanpassen\r\n" },
  { delay: 900, text: "  - btw-berekening verplaatsen\r\n" },
  { delay: 800, text: "\r\nKlaar. 3 bestanden gewijzigd.\r\n" },
];

// Gescripte diff, zodat het Wijzigingen-tabblad demoklaar is.
const DEMO_DIFF_FILES = [
  { path: "src/lib/quotes.ts", status: "M", insertions: 142, deletions: 38, untracked: false },
  { path: "src/components/Pdf.tsx", status: "M", insertions: 9, deletions: 91, untracked: false },
  { path: "src/lib/vat.ts", status: "A", insertions: 60, deletions: 0, untracked: true },
];

const DEMO_PATCH = [
  "--- a/src/lib/quotes.ts",
  "+++ b/src/lib/quotes.ts",
  "@@ -12,7 +12,9 @@ export function total(lines: Line[]) {",
  "-  return lines.reduce((n, l) => n + l.price, 0);",
  "+  const net = lines.reduce((n, l) => n + l.price * l.qty, 0);",
  "+  return net + vat(net);",
  " }",
].join("\n");

const ptyTimers = new Map<string, number[]>();

function playScript(id: string, script: Script, startAt = 150): void {
  let t = startAt;
  const timers = ptyTimers.get(id) ?? [];
  for (const chunk of script) {
    t += chunk.delay;
    const handle = window.setTimeout(() => {
      demoEmit(`pty:${id}:data`, chunk.text);
    }, t);
    timers.push(handle);
  }
  ptyTimers.set(id, timers);
}

function startPtyStream(id: string, command: string): void {
  const cmd = command.trim();
  if (cmd === "") {
    playScript(id, SHELL_SCRIPT);
    return;
  }
  // Roteer door de Claude-scripts zodat meerdere panes verschillend ogen.
  const script = CLAUDE_SCRIPTS[claudeCounter % CLAUDE_SCRIPTS.length];
  claudeCounter += 1;
  playScript(id, script);
}

function stopPty(id: string): void {
  const timers = ptyTimers.get(id);
  if (timers) for (const h of timers) window.clearTimeout(h);
  ptyTimers.delete(id);
}

const PASTE_START = "\x1b[200~";
const PASTE_END = "\x1b[201~";

// Een geïnjecteerde skill/taak (bracketed paste) in de pane tonen alsof ze
// geplakt is, gevolgd door een korte "agent pikt het op"-respons.
function echoInjection(id: string, data: string): void {
  const body = data
    .split(PASTE_START).join("")
    .split(PASTE_END).join("")
    .replace(/\n/g, "\r\n")
    .trim();
  if (!body) return;
  demoEmit(`pty:${id}:data`, `\r\n\x1b[1m❯\x1b[0m \x1b[36m${body}\x1b[0m\r\n`);
  playScript(id, INJECT_ACK, 200);
}

// ── Router: vervangt de Tauri-backend ───────────────────────────────────────
export function demoInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  switch (cmd) {
    case "load_state":
      return Promise.resolve(demoPersistedState() as unknown as T);
    case "load_tasks":
      return Promise.resolve(demoTasks() as unknown as T);
    case "list_accounts":
      // Eén gekoppeld Claude-account → de "koppel je Claude"-setupmodal blijft
      // weg en de panes ogen als correct geconfigureerd.
      return Promise.resolve([
        {
          id: "demo-anthropic",
          provider: "anthropic",
          label: "Claude (demo)",
          kind: "login",
          active: true,
          hasKey: true,
        },
      ] as unknown as T);
    case "spawn_pty": {
      ptyCounter += 1;
      const id = `demo-pty-${ptyCounter}`;
      startPtyStream(id, String(args?.command ?? ""));
      return Promise.resolve({ id } as unknown as T);
    }
    case "write_pty": {
      const data = String(args?.data ?? "");
      const id = String(args?.id ?? "");
      if (id && data.includes(PASTE_START)) echoInjection(id, data);
      // Een losse Enter is de submit van de runner/flow-runner. Speel een kort
      // "bezig"-scriptje, zodat de idle-detectie — en dus het doorlopen van een
      // flow — in de browser echt uitgeoefend wordt.
      else if (id && data === SUBMIT_KEY) playScript(id, DEMO_WORK_SCRIPT, 120);
      return Promise.resolve(undefined as unknown as T);
    }

    // ---- Runs, checkpoints en controles -----------------------------------
    // Gescript, zodat zowel het groene als het rode pad demoklaar is. De echte
    // git-logica valt hier niet te valideren: daarvoor is een echte scratch-repo
    // nodig (zie RUNS.md).
    case "load_run_text":
      return Promise.resolve(
        "Demo-uitvoer van deze run.\n\nVERDICT: SHIP" as unknown as T
      );
    case "git_available":
      return Promise.resolve(true as unknown as T);
    case "git_repo_info":
      return Promise.resolve({
        isRepo: true,
        root: "/demo/project",
        head: "1a2b3c4d5e6f7a8b9c0d",
        branch: "main",
        dirty: true,
      } as unknown as T);
    case "git_checkpoint":
      demoCheckpoints += 1;
      return Promise.resolve({
        sha: `demo${String(demoCheckpoints).padStart(4, "0")}cafebabe`,
        tree: "demotree0000",
        head: "1a2b3c4d5e6f7a8b9c0d",
      } as unknown as T);
    case "git_diff_files":
      return Promise.resolve(DEMO_DIFF_FILES as unknown as T);
    case "git_diff_stat":
      return Promise.resolve({
        files: DEMO_DIFF_FILES.length,
        insertions: 211,
        deletions: 129,
      } as unknown as T);
    case "git_diff_text":
      return Promise.resolve(DEMO_PATCH as unknown as T);
    case "git_restore_plan":
      return Promise.resolve({
        restore: ["src/lib/quotes.ts", "src/components/Pdf.tsx"],
        delete: ["src/lib/vat.ts"],
      } as unknown as T);
    case "git_restore":
      return Promise.resolve({
        restored: ["src/lib/quotes.ts", "src/components/Pdf.tsx"],
        deleted: ["src/lib/vat.ts"],
        safetySha: "demosafety00",
      } as unknown as T);
    case "git_prune_checkpoints":
      return Promise.resolve(3 as unknown as T);
    case "run_check": {
      // "build" is groen, "tsc" rood — zo zijn beide paden te filmen.
      const command = String(args?.command ?? "");
      const fails = /tsc|typecheck|types/i.test(command);
      return new Promise((resolve) =>
        window.setTimeout(
          () =>
            resolve({
              code: fails ? 2 : 0,
              stdout: fails ? "" : "vite v6  build  ✓ built in 4.09s",
              stderr: fails
                ? "src/lib/vat.ts(12,7): error TS2322: Type 'string' is not assignable to type 'number'."
                : "",
              durationMs: fails ? 2600 : 4090,
              timedOut: false,
            } as unknown as T),
          fails ? 2600 : 4090
        )
      );
    }
    case "kill_pty": {
      stopPty(String(args?.id ?? ""));
      return Promise.resolve(undefined as unknown as T);
    }
    default:
      // Onbekende commando's mogen de demo nooit breken: list-/load-achtige
      // calls geven een lege lijst, de rest een no-op resolve.
      if (/^(list|load|get)_/.test(cmd)) {
        return Promise.resolve([] as unknown as T);
      }
      return Promise.resolve(undefined as unknown as T);
  }
}
