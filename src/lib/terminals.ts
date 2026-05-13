import { Terminal, type ITerminalOptions } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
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

const TERM_OPTIONS: ITerminalOptions = {
  fontFamily:
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  fontSize: 12,
  lineHeight: 1.2,
  cursorBlink: true,
  allowProposedApi: true,
  scrollback: 5000,
  theme: THEME,
};

interface TerminalHandle {
  host: HTMLDivElement;
  term: Terminal;
  fit: FitAddon;
  ptyId: string | null;
  exited: boolean;
  opened: boolean;
  unlistens: UnlistenFn[];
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

    const term = new Terminal(TERM_OPTIONS);
    const fit = new FitAddon();
    term.loadAddon(fit);

    const handle: TerminalHandle = {
      host,
      term,
      fit,
      ptyId: null,
      exited: false,
      opened: false,
      unlistens: [],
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
      term.write(chunk);
    });
    const u2 = await onPtyExit(ptyId, () => {
      handle.exited = true;
      opts.onExit?.();
    });
    handle.unlistens.push(u1, u2);

    term.onData((data) => {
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

export function listLivePaneIds(): string[] {
  return Array.from(handles.keys());
}
