import type { Provider } from "./accounts";

// Detecteert usage-limit-meldingen (Claude Code, OpenAI) in de ruwe
// PTY-output. Gevoed vanuit terminals.ts; meldt via subscribe() aan de UI
// (LimitToast). Bewust conservatief: liever een gemiste melding dan een
// vals alarm bij elke toevallige "limit" in een bestand.

export interface LimitEvent {
  paneId: string;
  provider: Provider;
  matchedLine: string;
}

interface LimitPattern {
  provider: Provider;
  re: RegExp;
}

const PATTERNS: LimitPattern[] = [
  // Claude Code / Anthropic
  { provider: "anthropic", re: /claude (?:ai )?usage limit reached/i },
  { provider: "anthropic", re: /\b5-hour limit reached\b/i },
  { provider: "anthropic", re: /\bweekly limit reached\b/i },
  { provider: "anthropic", re: /usage limit reached\b.{0,40}(?:resets|\|)/i },
  { provider: "anthropic", re: /\brate_limit_error\b/i },
  // OpenAI (Aider, Codex, API-fouten)
  { provider: "openai", re: /\binsufficient_quota\b/i },
  { provider: "openai", re: /you exceeded your current quota/i },
  { provider: "openai", re: /rate limit reached for/i },
  { provider: "openai", re: /\b429\b.{0,80}(?:too many requests|rate.?limit|quota)/i },
  // Bewust géén overloaded_error/529: dat is providercapaciteit, een ander
  // account wisselen helpt daar niet tegen.
];

// CSI-, OSC- en losse ESC-sequences strippen zodat de regexes op platte
// tekst matchen (TUI's zoals Claude Code kleuren/herpositioneren constant).
// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-_]/g;

const PANE_COOLDOWN_MS = 5 * 60 * 1000; // TUI-repaints matchen dezelfde regel telkens opnieuw
const PROVIDER_COOLDOWN_MS = 60 * 1000; // meerdere panes die tegelijk de limiet raken → één toast
const MAX_TAIL = 500;

type LimitListener = (event: LimitEvent) => void;

const listeners = new Set<LimitListener>();
const tails = new Map<string, string>();
const paneCooldownUntil = new Map<string, number>();
const providerCooldownUntil = new Map<Provider, number>();

export function subscribeLimits(fn: LimitListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function feedLimitDetector(paneId: string, chunk: string) {
  if (listeners.size === 0) return;

  const now = Date.now();
  if ((paneCooldownUntil.get(paneId) ?? 0) > now) return;

  const text = ((tails.get(paneId) ?? "") + chunk).replace(ANSI_RE, "");
  const parts = text.split(/\r\n|\n|\r/);
  // Laatste (mogelijk onafgemaakte) regel bewaren voor de volgende chunk.
  tails.set(paneId, parts[parts.length - 1].slice(-MAX_TAIL));

  for (const line of parts) {
    if (!line) continue;
    for (const { provider, re } of PATTERNS) {
      if (!re.test(line)) continue;
      paneCooldownUntil.set(paneId, now + PANE_COOLDOWN_MS);
      if ((providerCooldownUntil.get(provider) ?? 0) > now) return;
      providerCooldownUntil.set(provider, now + PROVIDER_COOLDOWN_MS);
      const event: LimitEvent = {
        paneId,
        provider,
        matchedLine: line.trim().slice(0, 200),
      };
      for (const fn of listeners) fn(event);
      return;
    }
  }
}

export function clearLimitDetector(paneId: string) {
  tails.delete(paneId);
  paneCooldownUntil.delete(paneId);
}
