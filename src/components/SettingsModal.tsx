import { useEffect, useState } from "react";

import {
  THEMES,
  applyAccent,
  applyTheme,
  getAccent,
  getTheme,
  type ThemeDef,
} from "../lib/theme";
import { openUrl } from "@tauri-apps/plugin-opener";
import { isSupabaseConfigured } from "../lib/supabase";
import { ISSUES_URL } from "../lib/community";
import { useAuthStore } from "../store/auth";
import { AccountsSection } from "./AccountsSettings";
import { TerminalSection } from "./TerminalSettings";
import { NotificationsSection } from "./NotificationSettings";
import { McpSection } from "./McpSettings";
import { RunSettings } from "./RunSettings";

export type Section =
  | "appearance"
  | "account"
  | "terminal"
  | "runs"
  | "notifications"
  | "shortcuts"
  | "keys"
  | "mcp"
  | "feedback";

interface Props {
  onClose: () => void;
  // Opens the first-run guide (folder + keys + spawn walkthrough).
  onOpenGuide: () => void;
  // Open direct op een sectie (bv. "keys" vanuit de limit-toast).
  initialSection?: Section;
}

const NAV: { id: Section; icon: string; label: string }[] = [
  { id: "account", icon: "👤", label: "Account" },
  { id: "appearance", icon: "🎨", label: "Weergave" },
  { id: "terminal", icon: "🖥️", label: "Terminal" },
  { id: "runs", icon: "🧪", label: "Runs & veiligheidsnet" },
  { id: "notifications", icon: "🔔", label: "Notificaties" },
  { id: "shortcuts", icon: "⌨️", label: "Sneltoetsen" },
  { id: "keys", icon: "🔑", label: "API-keys & accounts" },
  { id: "mcp", icon: "🔌", label: "MCP-servers" },
  { id: "feedback", icon: "💬", label: "Feedback" },
];

export function SettingsModal({ onClose, onOpenGuide, initialSection }: Props) {
  const [section, setSection] = useState<Section>(
    initialSection ?? "appearance"
  );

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
            {section === "terminal" && <TerminalSection />}
            {section === "runs" && <RunSettings />}
            {section === "notifications" && <NotificationsSection />}
            {section === "shortcuts" && <ShortcutsSection />}
            {section === "keys" && (
              <AccountsSection
                onOpenGuide={() => {
                  onClose();
                  onOpenGuide();
                }}
                onCloseModal={onClose}
              />
            )}
            {section === "mcp" && <McpSection />}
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
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const teams = useAuthStore((s) => s.teams);
  const errorMessage = useAuthStore((s) => s.errorMessage);
  const signIn = useAuthStore((s) => s.signInWithGitHub);
  const signOut = useAuthStore((s) => s.signOut);

  if (status !== "signed-in") {
    const busy = status === "signing-in";
    return (
      <>
        <h3 className="settings__section-title">Account</h3>
        <p className="settings__section-sub">
          Je werkt lokaal: workspaces, taken, skills en panes staan op deze
          computer. Een account is niet nodig.
        </p>
        {isSupabaseConfigured() ? (
          <>
            <p className="settings__section-sub">
              Optioneel: log in om taken en workspaces met je team te delen via
              je eigen Supabase-project.
            </p>
            <button
              type="button"
              className="btn btn--small"
              disabled={busy}
              onClick={() => void signIn()}
            >
              {busy ? "Wachten op browser…" : "Inloggen met GitHub"}
            </button>
            {errorMessage && (
              <p className="settings__section-sub">
                Inloggen mislukt: {errorMessage}
              </p>
            )}
          </>
        ) : (
          <p className="settings__section-sub">
            Team-sync is niet ingesteld. Wil je taken delen met een team, koppel
            dan je eigen Supabase-project (zie docs/SUPABASE_SETUP.md).
          </p>
        )}
      </>
    );
  }

  const name =
    (user?.user_metadata?.user_name as string | undefined) ??
    (user?.user_metadata?.full_name as string | undefined) ??
    user?.email?.split("@")[0] ??
    "Onbekend";
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;

  return (
    <>
      <h3 className="settings__section-title">Account</h3>
      <p className="settings__section-sub">
        Je bent ingelogd via GitHub. Workspaces, taken en eigen skills worden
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

/* ---- Feedback ---- */

function FeedbackSection() {
  return (
    <>
      <h3 className="settings__section-title">Feedback</h3>
      <p className="settings__section-sub">
        Bug gevonden of een idee? Vibemind is open source en groeit met jouw
        feedback. Open een issue op GitHub, of stuur meteen een pull request.
      </p>
      <button
        type="button"
        className="btn btn--small"
        onClick={() => void openUrl(ISSUES_URL).catch(() => undefined)}
      >
        Feedback geven op GitHub
      </button>
    </>
  );
}
