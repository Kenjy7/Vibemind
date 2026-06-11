import { useEffect, useState } from "react";

import {
  THEMES,
  applyAccent,
  applyTheme,
  getAccent,
  getTheme,
  type ThemeDef,
} from "../lib/theme";
import { listSecretKeys, setSecret } from "../lib/secrets";
import { submitFeedback } from "../lib/feedback";
import { track } from "../lib/analytics";
import { useAuthStore } from "../store/auth";

type Section = "appearance" | "account" | "shortcuts" | "keys" | "feedback";

interface Props {
  onClose: () => void;
  // Opens the first-run guide (folder + keys + spawn walkthrough).
  onOpenGuide: () => void;
}

const NAV: { id: Section; icon: string; label: string }[] = [
  { id: "account", icon: "👤", label: "Account" },
  { id: "appearance", icon: "🎨", label: "Weergave" },
  { id: "shortcuts", icon: "⌨️", label: "Sneltoetsen" },
  { id: "keys", icon: "🔑", label: "API-keys" },
  { id: "feedback", icon: "💬", label: "Feedback" },
];

const API_KEYS: { env: string; label: string; hint: string }[] = [
  {
    env: "ANTHROPIC_API_KEY",
    label: "Anthropic API-key",
    hint: "Voor Claude Code-agents. console.anthropic.com → API keys.",
  },
  {
    env: "OPENAI_API_KEY",
    label: "OpenAI API-key",
    hint: "Voor Aider en spraak-invoer. platform.openai.com → API keys.",
  },
];

export function SettingsModal({ onClose, onOpenGuide }: Props) {
  const [section, setSection] = useState<Section>("appearance");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--settings" onClick={(e) => e.stopPropagation()}>
        <div className="modal__header">
          <h2 className="modal__title">Instellingen</h2>
          <button type="button" className="modal__close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="settings">
          <nav className="settings__nav">
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings__nav-item ${
                  section === item.id ? "settings__nav-item--active" : ""
                }`}
                onClick={() => setSection(item.id)}
              >
                <span className="settings__nav-icon">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </nav>
          <div className="settings__content">
            {section === "appearance" && <AppearanceSection />}
            {section === "account" && <AccountSection />}
            {section === "shortcuts" && <ShortcutsSection />}
            {section === "keys" && (
              <KeysSection
                onOpenGuide={() => {
                  onClose();
                  onOpenGuide();
                }}
              />
            )}
            {section === "feedback" && <FeedbackSection />}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---- Weergave ---- */

function ThemeCard({
  theme,
  active,
  onPick,
}: {
  theme: ThemeDef;
  active: boolean;
  onPick: () => void;
}) {
  const p = theme.preview;
  return (
    <button
      type="button"
      className={`theme-card ${active ? "theme-card--active" : ""}`}
      onClick={onPick}
    >
      <div className="theme-card__preview" style={{ background: p.bg }}>
        <div
          className="theme-card__window"
          style={{ background: p.surface, borderColor: p.line }}
        >
          <div className="theme-card__dots">
            <span className="theme-card__dot" style={{ background: p.text }} />
            <span className="theme-card__dot" style={{ background: p.text }} />
            <span className="theme-card__dot" style={{ background: p.text }} />
          </div>
          <span
            className="theme-card__bar"
            style={{ background: p.text, width: "70%" }}
          />
          <span
            className="theme-card__bar"
            style={{ background: p.text, width: "45%" }}
          />
          <span className="theme-card__btn" style={{ background: p.accent }} />
        </div>
      </div>
      <div className="theme-card__meta">
        <span className="theme-card__name">{theme.label}</span>
        <span className="theme-card__kind">
          {theme.kind === "dark" ? "donker thema" : "licht thema"}
        </span>
      </div>
      {active && <span className="theme-card__check">✓</span>}
    </button>
  );
}

function AppearanceSection() {
  const [theme, setTheme] = useState(getTheme());
  const [accent, setAccent] = useState<string | null>(getAccent());

  function pickTheme(id: string) {
    applyTheme(id);
    setTheme(id);
  }
  function pickAccent(hex: string | null) {
    applyAccent(hex);
    setAccent(hex);
  }

  const darkThemes = THEMES.filter((t) => t.kind === "dark");
  const lightThemes = THEMES.filter((t) => t.kind === "light");

  return (
    <>
      <h3 className="settings__section-title">Weergave</h3>
      <p className="settings__section-sub">
        Kies een thema voor de hele app. Met de accentkleur overschrijf je de
        standaardkleur van het thema.
      </p>

      <div className="settings__group-label">Donkere thema's</div>
      <div className="theme-grid">
        {darkThemes.map((t) => (
          <ThemeCard
            key={t.id}
            theme={t}
            active={theme === t.id}
            onPick={() => pickTheme(t.id)}
          />
        ))}
      </div>

      <div className="settings__group-label">Lichte thema's</div>
      <div className="theme-grid">
        {lightThemes.map((t) => (
          <ThemeCard
            key={t.id}
            theme={t}
            active={theme === t.id}
            onPick={() => pickTheme(t.id)}
          />
        ))}
      </div>

      <div className="settings__group-label">Accentkleur</div>
      <div className="settings__accent">
        <input
          type="color"
          className="settings__accent-color"
          value={accent ?? "#34d399"}
          onChange={(e) => pickAccent(e.target.value)}
        />
        <span className="settings__accent-label">
          {accent ?? "themastandaard"}
        </span>
        {accent && (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => pickAccent(null)}
          >
            Reset
          </button>
        )}
      </div>
    </>
  );
}

/* ---- Account ---- */

function AccountSection() {
  const user = useAuthStore((s) => s.user);
  const teams = useAuthStore((s) => s.teams);
  const accessExpiresAt = useAuthStore((s) => s.accessExpiresAt);
  const hasAccess = useAuthStore((s) => s.hasAccess);
  const signOut = useAuthStore((s) => s.signOut);

  const name =
    (user?.user_metadata?.user_name as string | undefined) ??
    (user?.user_metadata?.full_name as string | undefined) ??
    user?.email?.split("@")[0] ??
    "Onbekend";
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;

  const accessLabel = !hasAccess
    ? "Geen toegang"
    : accessExpiresAt === null
      ? "Permanent"
      : `Proefperiode tot ${new Date(accessExpiresAt).toLocaleDateString(
          "nl-BE",
          { day: "numeric", month: "long", year: "numeric" }
        )}`;

  return (
    <>
      <h3 className="settings__section-title">Account</h3>
      <p className="settings__section-sub">
        Je bent ingelogd via GitHub. Workspaces, taken en skills worden
        gesynchroniseerd met je team.
      </p>

      <div className="settings__account">
        {avatarUrl ? (
          <img className="settings__avatar" src={avatarUrl} alt="" />
        ) : (
          <span className="settings__avatar settings__avatar--placeholder">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="settings__account-main">
          <div className="settings__account-name">{name}</div>
          <div className="settings__account-email">{user?.email ?? "—"}</div>
        </div>
        <button
          type="button"
          className="btn btn--danger btn--small"
          onClick={() => void signOut()}
        >
          Uitloggen
        </button>
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">Toegang</span>
        <span className="settings__kv-value">
          <span className="settings__badge">{accessLabel}</span>
        </span>
      </div>
      {teams.map((t) => (
        <div className="settings__kv" key={t.id}>
          <span className="settings__kv-key">Team</span>
          <span className="settings__kv-value">
            {t.name} <span style={{ opacity: 0.6 }}>({t.role})</span>
          </span>
        </div>
      ))}
    </>
  );
}

/* ---- Sneltoetsen ---- */

const IS_MAC =
  typeof navigator !== "undefined" && /Mac/i.test(navigator.userAgent);
const MOD = IS_MAC ? "⌘" : "Ctrl";

const SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: "Skill-picker openen", keys: [MOD, "P"] },
  { label: "Spraak-invoer", keys: [MOD, "M"] },
  { label: "Taken openen/sluiten", keys: [MOD, "J"] },
  { label: "Zoeken in actieve pane", keys: [MOD, "F"] },
  { label: "Nieuwe Claude-agent", keys: [MOD, "T"] },
  { label: "Nieuwe shell", keys: [MOD, "Shift", "T"] },
  { label: "Pane sluiten", keys: [MOD, "W"] },
  { label: "Vorige / volgende pane", keys: [MOD, "[ of ]"] },
  { label: "Wissel naar workspace 1–9", keys: [MOD, "1…9"] },
  { label: "Instellingen", keys: [MOD, ","] },
];

function ShortcutsSection() {
  return (
    <>
      <h3 className="settings__section-title">Sneltoetsen</h3>
      <p className="settings__section-sub">
        Alle sneltoetsen werken overal in de app, behalve wanneer een ander
        venster invoer vasthoudt.
      </p>
      {SHORTCUTS.map((s) => (
        <div className="shortcut-row" key={s.label}>
          <span className="shortcut-row__label">{s.label}</span>
          <span className="shortcut-row__keys">
            {s.keys.map((k) => (
              <kbd className="shortcut-key" key={k}>
                {k}
              </kbd>
            ))}
          </span>
        </div>
      ))}
    </>
  );
}

/* ---- API-keys ---- */

function KeysSection({ onOpenGuide }: { onOpenGuide: () => void }) {
  const [keySet, setKeySet] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  async function refreshKeys() {
    try {
      setKeySet(new Set(await listSecretKeys()));
    } catch {
      /* not in Tauri / no file yet */
    }
  }
  useEffect(() => {
    void refreshKeys();
  }, []);

  async function saveKey(env: string) {
    const value = (drafts[env] ?? "").trim();
    if (!value) return;
    await setSecret(env, value);
    setDrafts((d) => ({ ...d, [env]: "" }));
    await refreshKeys();
  }

  return (
    <>
      <h3 className="settings__section-title">API-keys</h3>
      <p className="settings__section-sub">
        Keys worden lokaal en versleuteld bewaard. Agents pikken ze automatisch
        op als omgevingsvariabele.
      </p>
      {API_KEYS.map((k) => (
        <div className="settings__key" key={k.env}>
          <div className="settings__key-head">
            {k.label}
            {keySet.has(k.env) && (
              <span className="settings__badge">ingesteld</span>
            )}
          </div>
          <div className="settings__key-row">
            <input
              type="password"
              className="field__input"
              placeholder={keySet.has(k.env) ? "•••••• (vervangen)" : "sk-…"}
              value={drafts[k.env] ?? ""}
              onChange={(e) =>
                setDrafts((d) => ({ ...d, [k.env]: e.target.value }))
              }
            />
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => void saveKey(k.env)}
              disabled={!(drafts[k.env] ?? "").trim()}
            >
              Opslaan
            </button>
          </div>
          <div className="settings__key-hint">{k.hint}</div>
        </div>
      ))}
      <p className="settings__footer-note">
        Nieuw hier? De setup-gids loodst je door projectmap, keys en je eerste
        agent.{" "}
        <button type="button" className="btn btn--ghost btn--small" onClick={onOpenGuide}>
          Open setup-gids
        </button>
      </p>
    </>
  );
}

/* ---- Feedback ---- */

function FeedbackSection() {
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const m = message.trim();
    if (!m || busy) return;
    setBusy(true);
    setError(null);
    try {
      await submitFeedback(m, email);
      track("feedback_sent");
      setDone(true);
      setMessage("");
      setEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h3 className="settings__section-title">Feedback</h3>
      <p className="settings__section-sub">
        Bug gevonden of een idee? Laat het weten — alles wordt gelezen.
      </p>
      {done ? (
        <p>
          Bedankt! Je feedback is verstuurd. 🙏{" "}
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => setDone(false)}
          >
            Nog iets versturen
          </button>
        </p>
      ) : (
        <>
          <label className="field" style={{ marginBottom: 12 }}>
            <span className="field__label">Wat wil je kwijt?</span>
            <textarea
              className="field__input field__input--mono"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Bug, idee, wat je mist…"
              rows={6}
            />
          </label>
          <label className="field" style={{ marginBottom: 12 }}>
            <span className="field__label">
              E-mail (optioneel, voor terugkoppeling)
            </span>
            <input
              className="field__input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jij@example.com"
            />
          </label>
          {error && <div className="modal__error">{error}</div>}
          <button
            type="button"
            className="btn btn--cta"
            onClick={() => void send()}
            disabled={!message.trim() || busy}
          >
            {busy ? "Versturen…" : "Versturen"}
          </button>
        </>
      )}
    </>
  );
}
