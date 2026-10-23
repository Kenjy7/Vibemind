// Detecteert of een pane op een GOEDKEURING van de gebruiker wacht.
//
// Waarom dit bestaat: "idle" (3s geen output) is onze enige klaar-signaal, maar
// Claude Code is óók 3 seconden stil terwijl het wacht tot jij een Bash-commando
// goedkeurt. Zonder deze detector zou een flow op dat moment denken dat de stap
// klaar is en de volgende prompt bovenop een geblokkeerde sessie stapelen.
//
// Zelfde opzet als limitDetector.ts: ANSI strippen, per pane een staart
// bijhouden, conservatief matchen. Een gemiste detectie is niet erg — dan klikt
// de gebruiker zelf "Volgende stap". Een vals alarm is erger, want dan blijft
// een flow onnodig wachten.

export type PaneWaitState = "working" | "awaiting-approval";

export interface PaneStateEvent {
  paneId: string;
  state: PaneWaitState;
  matchedLine: string;
}

// Patronen die erop wijzen dat de agent (of een CLI) op input wacht. Bewust
// smal: alleen expliciete vraag-om-toestemming, geen algemene vraagtekens.
const APPROVAL_PATTERNS: RegExp[] = [
  /do you want to (proceed|continue|make this edit|create)/i,
  /\bwil je (doorgaan|verdergaan)\b/i,
  // Claude Code's keuzemenu: "❯ 1. Yes" / "› 1. Ja"
  /[❯›>]\s*1\.\s*(yes|ja)\b/i,
  /\(y\/n\)\s*$/i,
  /\[y\/N\]\s*$/i,
  /press enter to continue/i,
  /waiting for (your )?approval/i,
  /approve this (tool|command|edit)/i,
];

// CSI-, OSC- en losse ESC-sequences strippen zodat de regexes op platte tekst
// matchen (TUI's kleuren en herpositioneren constant).
// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-_]/g;

const MAX_TAIL = 500;
// Een TUI hertekent dezelfde regel telkens opnieuw; zonder cooldown vuurt één
// prompt tientallen events.
const PANE_COOLDOWN_MS = 1500;

type Listener = (event: PaneStateEvent) => void;

const listeners = new Set<Listener>();
const tails = new Map<string, string>();
const lastEmitAt = new Map<string, number>();
const states = new Map<string, PaneWaitState>();

export function subscribePaneState(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Wacht deze pane op een goedkeuring? */
export function isAwaitingApproval(paneId: string): boolean {
  return states.get(paneId) === "awaiting-approval";
}

export function feedPaneState(paneId: string, chunk: string) {
  const text = ((tails.get(paneId) ?? "") + chunk).replace(ANSI_RE, "");
  const parts = text.split(/\r\n|\n|\r/);
  // Laatste (mogelijk onafgemaakte) regel bewaren voor de volgende chunk.
  tails.set(paneId, parts[parts.length - 1].slice(-MAX_TAIL));

  let matched: string | null = null;
  for (const line of parts) {
    if (!line.trim()) continue;
    if (APPROVAL_PATTERNS.some((re) => re.test(line))) {
      matched = line.trim().slice(0, 200);
      break;
    }
  }

  const next: PaneWaitState = matched ? "awaiting-approval" : "working";
  const prev = states.get(paneId) ?? "working";

  // Nieuwe output zonder goedkeuringsvraag betekent dat de agent weer bezig is.
  if (next === "working") {
    if (prev !== "working") {
      states.set(paneId, "working");
      emit({ paneId, state: "working", matchedLine: "" });
    }
    return;
  }

  const now = Date.now();
  states.set(paneId, "awaiting-approval");
  if (prev === "awaiting-approval" && (lastEmitAt.get(paneId) ?? 0) > now - PANE_COOLDOWN_MS) {
    return;
  }
  lastEmitAt.set(paneId, now);
  emit({ paneId, state: "awaiting-approval", matchedLine: matched ?? "" });
}

/**
 * Tweede mening op basis van het gerenderde scherm, voor als een pane stil valt.
 *
 * feedPaneState ziet alleen losse PTY-chunks; een grote edit-preview kan over
 * twee chunks verdeeld binnenkomen, waarna de tweede (zonder match) de pane weer
 * op "working" zet. Het scherm zelf heeft dat probleem niet. Geeft true als de
 * pane op goedkeuring wacht (en meldt dat dan, net als feedPaneState).
 */
export function confirmFromScreen(paneId: string, screen: string): boolean {
  if (states.get(paneId) === "awaiting-approval") return true;
  let matched: string | null = null;
  for (const line of screen.split("\n")) {
    if (!line.trim()) continue;
    if (APPROVAL_PATTERNS.some((re) => re.test(line))) {
      matched = line.trim().slice(0, 200);
      break;
    }
  }
  if (!matched) return false;
  states.set(paneId, "awaiting-approval");
  lastEmitAt.set(paneId, Date.now());
  emit({ paneId, state: "awaiting-approval", matchedLine: matched });
  return true;
}

function emit(event: PaneStateEvent) {
  for (const fn of listeners) fn(event);
}

export function clearPaneState(paneId: string) {
  tails.delete(paneId);
  lastEmitAt.delete(paneId);
  states.delete(paneId);
}
