import { Terminal, type ITerminalOptions } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import type { UnlistenFn } from "@tauri-apps/api/event";

import "@xterm/xterm/css/xterm.css";

import {
  spawnPty,
  writePty,
  resizePty,
  killPty,
  onPtyData,
  onPtyExit,
} from "./pty";
import { clearLimitDetector, feedLimitDetector } from "./limitDetector";
import { clearPaneState, feedPaneState } from "./paneStateDetector";

const THEME = {
  background: "#0c0f14",
  foreground: "#e6edf3",
  cursor: "#7dd3fc",
  cursorAccent: "#0c0f14",
  selectionBackground: "#264f78",
  black: "#0c0f14",
  red: "#f87171",
  green: "#34d399",
  yellow: "#fbbf24",
  blue: "#60a5fa",
  magenta: "#c084fc",
  cyan: "#22d3ee",
  white: "#e6edf3",
  brightBlack: "#475569",
  brightRed: "#fca5a5",
  brightGreen: "#6ee7b7",
  brightYellow: "#fde68a",
  brightBlue: "#93c5fd",
  brightMagenta: "#d8b4fe",
  brightCyan: "#67e8f9",
  brightWhite: "#f8fafc",
};

const BASE_OPTIONS: ITerminalOptions = {
  fontFamily:
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  lineHeight: 1.2,
  allowProposedApi: true,
  theme: THEME,
};

// Door de gebruiker instelbare terminal-opties (Instellingen → Terminal).
// Gevoed via applyTerminalPrefs vanuit de prefs-store; dit bestand importeert
// bewust niets uit de store om een import-cycle te vermijden.
export interface TerminalPrefs {
  fontSize: number;
  scrollback: number;
  cursorBlink: boolean;
}

let termPrefs: TerminalPrefs = {
  fontSize: 12,
  scrollback: 5000,
  cursorBlink: true,
};

export function applyTerminalPrefs(p: TerminalPrefs) {
  termPrefs = { ...p };
  for (const handle of handles.values()) {
    handle.term.options.fontSize = p.fontSize;
    handle.term.options.scrollback = p.scrollback;
    handle.term.options.cursorBlink = p.cursorBlink;
    if (handle.opened) {
      try {
        handle.fit.fit();
      } catch {
        // ignored — premature fit
      }
    }
  }
}

interface TerminalHandle {
  host: HTMLDivElement;
  term: Terminal;
  fit: FitAddon;
  search: SearchAddon;
  ptyId: string | null;
  exited: boolean;
  opened: boolean;
  unlistens: UnlistenFn[];
  lastDataAt: number;
  everHadData: boolean;
  // Loopt op bij elke chunk PTY-output. De runner legt de stand vast bij het
  // versturen en wacht op groei, zodat een pane die toevallig al stil was
  // niet als "klaar" gelezen wordt.
  dataChunks: number;
  // Hoe vaak er Enter ging (door de gebruiker of via submitPane), en de stand
  // van dataChunks op dat moment. Een gesleepte prompt die nog niet verstuurd
  // is, is nog geen werk: alleen output NA een submit telt.
  submits: number;
  chunksAtSubmit: number;
}

const handles = new Map<string, TerminalHandle>();
const inflight = new Map<string, Promise<TerminalHandle>>();

let offscreen: HTMLDivElement | null = null;
function getOffscreen(): HTMLDivElement {
  if (offscreen) return offscreen;
  offscreen = document.createElement("div");
  offscreen.id = "vibemind-term-offscreen";
  offscreen.style.cssText =
    "position:fixed;left:-9999px;top:-9999px;width:800px;height:600px;overflow:hidden;pointer-events:none;visibility:hidden;";
  document.body.appendChild(offscreen);
  return offscreen;
}

export interface EnsureOptions {
  paneId: string;
  cwd: string;
  command: string;
  onPtyId?: (id: string) => void;
  onExit?: () => void;
}

export function ensureTerminal(opts: EnsureOptions): Promise<TerminalHandle> {
  const existing = inflight.get(opts.paneId);
  if (existing) return existing;

  const promise = (async () => {
    const host = document.createElement("div");
    host.className = "term-host";
    host.style.cssText = "width:100%;height:100%;";
    getOffscreen().appendChild(host);

    const term = new Terminal({ ...BASE_OPTIONS, ...termPrefs });
    const fit = new FitAddon();
    const search = new SearchAddon();
    term.loadAddon(fit);
    term.loadAddon(search);

    const handle: TerminalHandle = {
      host,
      term,
      fit,
      search,
      ptyId: null,
      exited: false,
      opened: false,
      unlistens: [],
      lastDataAt: Date.now(),
      everHadData: false,
      dataChunks: 0,
      submits: 0,
      chunksAtSubmit: 0,
    };
    handles.set(opts.paneId, handle);

    const ptyId = await spawnPty({
      cwd: opts.cwd,
      command: opts.command,
      cols: 80,
      rows: 24,
    });
    handle.ptyId = ptyId;
    opts.onPtyId?.(ptyId);

    const u1 = await onPtyData(ptyId, (chunk) => {
      handle.lastDataAt = Date.now();
      handle.everHadData = true;
      handle.dataChunks += 1;
      term.write(chunk);
      feedLimitDetector(opts.paneId, chunk);
      feedPaneState(opts.paneId, chunk);
    });
    const u2 = await onPtyExit(ptyId, () => {
      handle.exited = true;
      opts.onExit?.();
    });
    handle.unlistens.push(u1, u2);

    term.onData((data) => {
      // Enter van de gebruiker. Een (bracketed) paste telt niet: xterm zet de
      // newlines daarin ook om naar \r.
      if (data.includes("\r") && !data.startsWith("\x1b[200~")) {
        markSubmitted(handle);
      }
      writePty(ptyId, data).catch(() => undefined);
    });
    term.onResize(({ cols, rows }) => {
      resizePty(ptyId, cols, rows).catch(() => undefined);
    });

    return handle;
  })();

  inflight.set(opts.paneId, promise);
  promise.catch((err) => {
    console.error("ensureTerminal failed", opts.paneId, err);
    inflight.delete(opts.paneId);
    handles.delete(opts.paneId);
  });
  return promise;
}

export interface MountResult {
  unmount: () => void;
  fit: () => void;
  focus: () => void;
}

const NOOP_MOUNT: MountResult = {
  unmount: () => undefined,
  fit: () => undefined,
  focus: () => undefined,
};

export function mountTerminal(paneId: string, slot: HTMLElement): MountResult {
  const handle = handles.get(paneId);
  if (!handle) return NOOP_MOUNT;

  slot.appendChild(handle.host);
  if (!handle.opened) {
    try {
      handle.term.open(handle.host);
      handle.opened = true;
    } catch (err) {
      console.error("term.open failed", err);
    }
  }

  const fit = () => {
    try {
      handle.fit.fit();
    } catch {
      // ignored — premature fit
    }
  };
  // Defer first fit so the slot has its final layout dimensions.
  requestAnimationFrame(fit);

  const ro = new ResizeObserver(fit);
  ro.observe(slot);

  return {
    unmount: () => {
      ro.disconnect();
      try {
        getOffscreen().appendChild(handle.host);
      } catch {
        // ignored — DOM gone
      }
    },
    fit,
    focus: () => handle.term.focus(),
  };
}

export function destroyTerminal(paneId: string) {
  const handle = handles.get(paneId);
  if (!handle) return;
  handles.delete(paneId);
  inflight.delete(paneId);
  clearLimitDetector(paneId);
  clearPaneState(paneId);
  for (const u of handle.unlistens) {
    try {
      u();
    } catch {
      // ignored
    }
  }
  if (handle.ptyId) killPty(handle.ptyId).catch(() => undefined);
  try {
    handle.term.dispose();
  } catch {
    // ignored — see xterm dispose bug in addon disposal path
  }
  try {
    handle.host.remove();
  } catch {
    // ignored
  }
}

export function injectInput(paneId: string, data: string) {
  const handle = handles.get(paneId);
  if (handle?.ptyId) {
    writePty(handle.ptyId, data).catch((err) =>
      console.error("injectInput failed", err)
    );
  }
}

// Maak een te injecteren body veilig: normaliseer newlines en strip C0
// control-tekens (behalve \n en \t) en DEL. Dat verwijdert o.a. ESC, zodat een
// body — die van een MCP-taak kan komen, dus potentieel aanvaller-gestuurd —
// geen eigen `\x1b[201~` kan bevatten om uit de bracketed-paste te breken, en
// geen losse \r kan smokkelen die de REPL meteen laat submitten.
function sanitizeInjectedBody(body: string): string {
  return body
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
}

// Wrap the body in bracketed paste mode so REPLs (Claude Code, python, node)
// treat it as a single paste rather than firing on each \n. We deliberately
// do NOT append \r — the user reviews and submits.
export function injectSkill(paneId: string, body: string): boolean {
  const handle = handles.get(paneId);
  if (!handle?.ptyId || handle.exited) return false;
  const PASTE_START = "\x1b[200~";
  const PASTE_END = "\x1b[201~";
  const normalized = sanitizeInjectedBody(body);
  writePty(handle.ptyId, `${PASTE_START}${normalized}${PASTE_END}`).catch(
    (err) => console.error("injectSkill failed", err)
  );
  return true;
}

// Quote zoals een gewone terminal dat bij file-drop doet: alleen wanneer het
// pad spaties of shell-gevoelige tekens bevat.
function quotePath(p: string): string {
  return /[\s"'()&;]/.test(p) ? `"${p.replace(/"/g, '\\"')}"` : p;
}

// OS file-drop op een pane: plak de paden alsof de gebruiker ze typte/plakte.
// term.paste() regelt bracketed paste zelf (alleen als de app erom vroeg) en
// loopt via term.onData → writePty, dus identiek aan een echte paste.
export function pastePaths(paneId: string, paths: string[]): boolean {
  const handle = handles.get(paneId);
  if (!handle?.ptyId || paths.length === 0) return false;
  handle.term.paste(paths.map(quotePath).join(" ") + " ");
  handle.term.focus();
  return true;
}

export function focusTerminal(paneId: string) {
  const handle = handles.get(paneId);
  handle?.term.focus();
}

// Find the next / previous occurrence of `query` in the pane's scrollback.
// Highlight is handled by the xterm SearchAddon.
export function searchPane(
  paneId: string,
  query: string,
  direction: "next" | "prev"
): boolean {
  const handle = handles.get(paneId);
  if (!handle || !query) return false;
  const opts = { regex: false, wholeWord: false, caseSensitive: false };
  return direction === "next"
    ? handle.search.findNext(query, opts)
    : handle.search.findPrevious(query, opts);
}

export function clearSearch(paneId: string) {
  const handle = handles.get(paneId);
  handle?.search.clearDecorations();
}

/**
 * De onderste `rows` regels van wat de pane nu toont (het zichtbare scherm, niet
 * de scrollback). Een TUI-dialoog als "Do you want to proceed?" staat daar in
 * z'n geheel, ook als de PTY hem in twee chunks stuurde.
 */
export function screenTail(paneId: string, rows = 12): string | null {
  const handle = handles.get(paneId);
  if (!handle) return null;
  const buf = handle.term.buffer.active;
  const end = buf.baseY + handle.term.rows;
  const lines: string[] = [];
  for (let i = Math.max(0, end - rows); i < end; i++) {
    const line = buf.getLine(i);
    if (line) lines.push(line.translateToString(true));
  }
  return lines.join("\n");
}

// Snapshot the rendered text from the xterm buffer (no ANSI escapes), suitable
// for piping to MCP read_pane_output. Returns null if the pane isn't ready.
export function dumpPaneText(paneId: string): string | null {
  const handle = handles.get(paneId);
  if (!handle || !handle.opened) return null;
  const buf = handle.term.buffer.active;
  const lines: string[] = [];
  for (let i = 0; i < buf.length; i++) {
    const line = buf.getLine(i);
    if (line) lines.push(line.translateToString(true));
  }
  // Trim trailing blank lines to keep the dump compact.
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") {
    lines.pop();
  }
  return lines.join("\n");
}

export function listLivePaneIds(): string[] {
  return Array.from(handles.keys());
}

// ---- Idle detection ----
// "Idle" = the PTY has produced output at least once and then nothing for
// IDLE_MS. That's the most reliable signal that the process is waiting on the
// user (prompt sitting there, Claude finished a turn, etc.).

const IDLE_MS = 3000;
const POLL_MS = 500;

type IdleListener = (idle: ReadonlySet<string>) => void;
const idleListeners = new Set<IdleListener>();
let idleSet = new Set<string>();
let pollHandle: number | null = null;

function computeIdle(): Set<string> {
  const now = Date.now();
  const next = new Set<string>();
  for (const [paneId, handle] of handles) {
    if (handle.exited) continue;
    if (!handle.everHadData) continue;
    if (now - handle.lastDataAt >= IDLE_MS) next.add(paneId);
  }
  return next;
}

function setsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

function poll() {
  const next = computeIdle();
  if (setsEqual(next, idleSet)) return;
  idleSet = next;
  for (const fn of idleListeners) fn(idleSet);
}

export function subscribeIdle(fn: IdleListener): () => void {
  idleListeners.add(fn);
  fn(idleSet);
  if (pollHandle === null) {
    pollHandle = window.setInterval(poll, POLL_MS);
  }
  return () => {
    idleListeners.delete(fn);
    if (idleListeners.size === 0 && pollHandle !== null) {
      window.clearInterval(pollHandle);
      pollHandle = null;
    }
  };
}
// ---- Pane-gereedheid en versturen ----------------------------------------
// Een pane bestaat in de store zodra addPane() klaar is, maar de PTY wordt pas
// gespawnd wanneer TerminalPane mount en ensureTerminal aanroept. Wie meteen na
// addPane injecteert, plakt dus in het niets. waitForPaneReady overbrugt dat —
// het is de timing-blokkade die klik-om-te-spawnen tegenhield (BUNDLES.md §8).

// "Klaar" = eerste output gezien én even stil: de shell of REPL heeft z'n prompt
// getekend en wacht op ons.
const READY_QUIET_MS = 800;
// Ruimte voor React om TerminalPane te mounten en ensureTerminal te starten.
const READY_APPEAR_MS = 8000;
const READY_TIMEOUT_MS = 25000;
const READY_POLL_MS = 150;

export type PaneReady = "ready" | "no-pane" | "exited" | "timeout";

export interface PaneActivity {
  everHadData: boolean;
  lastDataAt: number;
  dataChunks: number;
  submits: number;
  chunksAtSubmit: number;
  exited: boolean;
  opened: boolean;
  hasPty: boolean;
}

/** Momentopname van de activiteit van een pane, of null als er geen terminal is. */
export function getPaneActivity(paneId: string): PaneActivity | null {
  const handle = handles.get(paneId);
  if (!handle) return null;
  return {
    everHadData: handle.everHadData,
    lastDataAt: handle.lastDataAt,
    dataChunks: handle.dataChunks,
    submits: handle.submits,
    chunksAtSubmit: handle.chunksAtSubmit,
    exited: handle.exited,
    opened: handle.opened,
    hasPty: handle.ptyId !== null,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Wacht tot een pane een prompt heeft staan en klaar is voor injectie.
 *
 * Drie fasen met één gedeeld tijdsbudget: (1) wachten tot er überhaupt een
 * terminal-handle bestaat, (2) de spawn-promise afwachten, (3) wachten tot er
 * output was en de pane even stil is.
 */
export async function waitForPaneReady(
  paneId: string,
  timeoutMs = READY_TIMEOUT_MS
): Promise<PaneReady> {
  const deadline = Date.now() + timeoutMs;

  // Fase 1 — de handle verschijnt pas als TerminalPane ensureTerminal aanroept.
  const appearBy = Math.min(deadline, Date.now() + READY_APPEAR_MS);
  while (!handles.has(paneId) && !inflight.has(paneId)) {
    if (Date.now() >= appearBy) return "no-pane";
    await sleep(READY_POLL_MS);
  }

  // Fase 2 — de PTY is gespawnd zodra ensureTerminal resolved.
  const pending = inflight.get(paneId);
  if (pending) {
    try {
      await pending;
    } catch {
      return "no-pane";
    }
  }

  // Fase 3 — wachten op een getekende prompt.
  for (;;) {
    const handle = handles.get(paneId);
    if (!handle) return "no-pane";
    if (handle.exited) return "exited";
    if (handle.everHadData && Date.now() - handle.lastDataAt >= READY_QUIET_MS) {
      return "ready";
    }
    if (Date.now() >= deadline) return "timeout";
    await sleep(READY_POLL_MS);
  }
}

/**
 * Stuur de Enter-toets naar een pane, als APARTE write ná de geplakte prompt.
 *
 * Bewust gescheiden van injectSkill: sanitizeInjectedBody blijft Enter uit de body
 * strippen, zodat een prompt-inhoud (die van een MCP-taak kan komen, dus
 * potentieel aanvaller-gestuurd) nooit zelf kan versturen. De enige Enter die de
 * PTY ooit ziet, is er één die de app zélf besloot te sturen.
 */
export function submitPane(paneId: string): boolean {
  const handle = handles.get(paneId);
  if (!handle?.ptyId || handle.exited) return false;
  markSubmitted(handle);
  writePty(handle.ptyId, "\r").catch((err) =>
    console.error("submitPane failed", err)
  );
  return true;
}

function markSubmitted(handle: TerminalHandle) {
  handle.submits += 1;
  handle.chunksAtSubmit = handle.dataChunks;
}
