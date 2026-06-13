import { create } from "zustand";

import { applyTerminalPrefs, type TerminalPrefs } from "../lib/terminals";

// Apparaat-voorkeuren (limiet-gedrag, terminal, notificaties). Bewust in
// localStorage en niet in vibemind.json: purgeLocalUserData wist die cache bij
// accountwissel, terwijl deze prefs bij het apparaat horen — zelfde patroon
// als het thema in lib/theme.ts.

export type LimitMode = "off" | "ask" | "auto";

export interface NotificationPrefs {
  master: boolean;
  paneReady: boolean;
  limit: boolean;
}

const STORAGE_KEY = "vibemind-prefs";

const FONT_MIN = 10;
const FONT_MAX = 18;
export const SCROLLBACK_OPTIONS = [1000, 5000, 10000, 20000];

const DEFAULT_TERMINAL: TerminalPrefs = {
  fontSize: 12,
  scrollback: 5000,
  cursorBlink: true,
};
// limit-notificatie is nieuw en opt-in; de rest spiegelt het oude gedrag.
const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  master: true,
  paneReady: true,
  limit: false,
};

interface PrefsState {
  limitMode: LimitMode;
  terminal: TerminalPrefs;
  notifications: NotificationPrefs;
}

interface PrefsActions {
  setLimitMode: (mode: LimitMode) => void;
  setTerminal: (patch: Partial<TerminalPrefs>) => void;
  setNotifications: (patch: Partial<NotificationPrefs>) => void;
}

function loadPrefs(): PrefsState {
  const defaults: PrefsState = {
    limitMode: "ask",
    terminal: { ...DEFAULT_TERMINAL },
    notifications: { ...DEFAULT_NOTIFICATIONS },
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PrefsState>;
    // Oude of corrupte waarden mogen de boot nooit breken: clamp/snap/coerce.
    const limitMode: LimitMode =
      parsed.limitMode === "off" || parsed.limitMode === "auto"
        ? parsed.limitMode
        : "ask";
    const fontSize = Math.min(
      FONT_MAX,
      Math.max(FONT_MIN, Math.round(Number(parsed.terminal?.fontSize) || DEFAULT_TERMINAL.fontSize))
    );
    const scrollback = SCROLLBACK_OPTIONS.includes(
      Number(parsed.terminal?.scrollback)
    )
      ? Number(parsed.terminal?.scrollback)
      : DEFAULT_TERMINAL.scrollback;
    return {
      limitMode,
      terminal: {
        fontSize,
        scrollback,
        cursorBlink:
          typeof parsed.terminal?.cursorBlink === "boolean"
            ? parsed.terminal.cursorBlink
            : DEFAULT_TERMINAL.cursorBlink,
      },
      notifications: {
        master:
          typeof parsed.notifications?.master === "boolean"
            ? parsed.notifications.master
            : DEFAULT_NOTIFICATIONS.master,
        paneReady:
          typeof parsed.notifications?.paneReady === "boolean"
            ? parsed.notifications.paneReady
            : DEFAULT_NOTIFICATIONS.paneReady,
        limit:
          typeof parsed.notifications?.limit === "boolean"
            ? parsed.notifications.limit
            : DEFAULT_NOTIFICATIONS.limit,
      },
    };
  } catch {
    return defaults;
  }
}

function savePrefs(state: PrefsState) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        limitMode: state.limitMode,
        terminal: state.terminal,
        notifications: state.notifications,
      })
    );
  } catch {
    // ignored — quota/private mode
  }
}

export const usePrefsStore = create<PrefsState & PrefsActions>((set, get) => ({
  ...loadPrefs(),

  setLimitMode: (mode) => {
    set({ limitMode: mode });
    savePrefs(get());
  },

  setTerminal: (patch) => {
    const terminal = { ...get().terminal, ...patch };
    set({ terminal });
    savePrefs(get());
    applyTerminalPrefs(terminal);
  },

  setNotifications: (patch) => {
    const notifications = { ...get().notifications, ...patch };
    set({ notifications });
    savePrefs(get());
  },
}));

// Eén keer bij boot aanroepen (main.tsx) zodat nieuwe terminals meteen met de
// bewaarde voorkeuren spawnen.
export function initPrefs() {
  applyTerminalPrefs(usePrefsStore.getState().terminal);
}
