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
function hasTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("isTauri" in window || "__TAURI_INTERNALS__" in window)
  );
}

function supabaseConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
  );
}

// Demo-modus is aan in drie gevallen:
//   1. dev-server (`pnpm dev`) met `?demo=1` — voor de productvideo's;
//   2. een expliciete demo-build (`pnpm build:demo`) met VITE_DEMO_BUILD=1;
//   3. fallback: een productiebuild die in een gewone browser draait zónder
//      Tauri- én zónder Supabase-backend. Dat kan alleen een showcase zijn (de
//      echte web-companion heeft Supabase geconfigureerd), dus tonen we de
//      werkende demo i.p.v. een "Supabase niet geconfigureerd"-fout. Zo werkt de
//      Netlify-deploy altijd, ook al draaide de build zonder de demo-vlag.
// De echte desktop-build heeft de Tauri-runtime; de echte web-build heeft
// Supabase-env — beide vallen dus nooit per ongeluk in demo-modus.
let cached: boolean | null = null;
export function isDemo(): boolean {
  if (cached !== null) return cached;
  try {
    const forced = import.meta.env.VITE_DEMO_BUILD === "1";
    const devParam =
      import.meta.env.DEV &&
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("demo");
    const webShowcase =
      import.meta.env.PROD &&
      typeof window !== "undefined" &&
      !hasTauriRuntime() &&
      !supabaseConfigured();
    cached = forced || devParam || webShowcase;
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
      return Promise.resolve(undefined as unknown as T);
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
