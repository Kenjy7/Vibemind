import { create } from "zustand";

import { applyTerminalPrefs, type TerminalPrefs } from "../lib/terminals";

// Apparaat-voorkeuren (limiet-gedrag, terminal, notificaties). Bewust in
// localStorage en niet in vibemind.json: purgeLocalUserData wist die cache bij
// accountwissel, terwijl deze prefs bij het apparaat horen — zelfde patroon
// als het thema in lib/theme.ts.

export type LimitMode = "off" | "ask" | "auto";

// Hoe ver de app zelf mag gaan zonder te vragen. Bewust dezelfde drietrap als
// LimitMode: voorstellen-en-wachten is het patroon dat de gebruiker al kent van
// de limiet-controller.
export type GateMode = "off" | "ask" | "auto";

// Wanneer de app zelf Enter mag sturen na een geplakte prompt. injectSkill plakt
// bewust zonder Enter — de gebruiker beoordeelt en verstuurt. Een flow kan alleen
// doorlopen als er iemand verstuurt, en "flows" staat dat alleen daar toe.
export type AutoSubmit = "never" | "flows" | "always";

// Hoe vaak de projectbriefing meegestuurd wordt. Claude houdt hem in
// sessiecontext, dus hem bij elke stap herhalen kost alleen tokens.
export type BriefingMode = "off" | "first-per-pane" | "always";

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
  // Git-snapshot vóór elke injectie. Staat aan: het raakt de werkmap niet en is
  // het enige dat een kapotte run omkeerbaar maakt.
  checkpointsEnabled: boolean;
  verifyMode: GateMode;
  flowAdvanceMode: GateMode;
  autoSubmit: AutoSubmit;
  briefingMode: BriefingMode;
  checkpointRetentionDays: number;
  // Hoe vaak de app een rode controle zelf terugstuurt naar de agent ("fix
  // dit") voor hij stopt en het aan jou laat. 0 = nooit; standaard uit, want
  // elke poging kost tokens.
  autoFixAttempts: number;
}

interface PrefsActions {
  setLimitMode: (mode: LimitMode) => void;
  setCheckpointsEnabled: (on: boolean) => void;
  setVerifyMode: (mode: GateMode) => void;
  setFlowAdvanceMode: (mode: GateMode) => void;
  setAutoSubmit: (mode: AutoSubmit) => void;
  setBriefingMode: (mode: BriefingMode) => void;
  setCheckpointRetentionDays: (days: number) => void;
  setAutoFixAttempts: (n: number) => void;
  setTerminal: (patch: Partial<TerminalPrefs>) => void;
  setNotifications: (patch: Partial<NotificationPrefs>) => void;
}

function gate(value: unknown, fallback: GateMode): GateMode {
  return value === "off" || value === "ask" || value === "auto" ? value : fallback;
}

export const MAX_AUTO_FIX = 3;

function clampFix(value: unknown): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(MAX_AUTO_FIX, Math.max(0, n)) : 0;
}

function loadPrefs(): PrefsState {
  const defaults: PrefsState = {
    limitMode: "ask",
    terminal: { ...DEFAULT_TERMINAL },
    notifications: { ...DEFAULT_NOTIFICATIONS },
    checkpointsEnabled: true,
    verifyMode: "ask",
    flowAdvanceMode: "ask",
    autoSubmit: "flows",
    briefingMode: "first-per-pane",
    checkpointRetentionDays: 14,
    autoFixAttempts: 0,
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
      checkpointsEnabled:
        typeof parsed.checkpointsEnabled === "boolean"
          ? parsed.checkpointsEnabled
          : defaults.checkpointsEnabled,
      verifyMode: gate(parsed.verifyMode, defaults.verifyMode),
      flowAdvanceMode: gate(parsed.flowAdvanceMode, defaults.flowAdvanceMode),
      autoSubmit:
        parsed.autoSubmit === "never" ||
        parsed.autoSubmit === "flows" ||
        parsed.autoSubmit === "always"
          ? parsed.autoSubmit
          : defaults.autoSubmit,
      briefingMode:
        parsed.briefingMode === "off" ||
        parsed.briefingMode === "first-per-pane" ||
        parsed.briefingMode === "always"
          ? parsed.briefingMode
          : defaults.briefingMode,
      checkpointRetentionDays: Math.min(
        365,
        Math.max(
          1,
          Math.round(Number(parsed.checkpointRetentionDays)) ||
            defaults.checkpointRetentionDays
        )
      ),
      autoFixAttempts: clampFix(parsed.autoFixAttempts),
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
        checkpointsEnabled: state.checkpointsEnabled,
        verifyMode: state.verifyMode,
        flowAdvanceMode: state.flowAdvanceMode,
        autoSubmit: state.autoSubmit,
        briefingMode: state.briefingMode,
        checkpointRetentionDays: state.checkpointRetentionDays,
        autoFixAttempts: state.autoFixAttempts,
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

  setCheckpointsEnabled: (on) => {
    set({ checkpointsEnabled: on });
    savePrefs(get());
  },

  setVerifyMode: (mode) => {
    set({ verifyMode: mode });
    savePrefs(get());
  },

  setAutoFixAttempts: (n) => {
    set({ autoFixAttempts: clampFix(n) });
    savePrefs(get());
  },

  setFlowAdvanceMode: (mode) => {
    set({ flowAdvanceMode: mode });
    savePrefs(get());
  },

  setAutoSubmit: (mode) => {
    set({ autoSubmit: mode });
    savePrefs(get());
  },

  setBriefingMode: (mode) => {
    set({ briefingMode: mode });
    savePrefs(get());
  },

  setCheckpointRetentionDays: (days) => {
    set({ checkpointRetentionDays: days });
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
