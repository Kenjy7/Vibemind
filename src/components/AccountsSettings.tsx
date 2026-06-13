import { useEffect, useState } from "react";

import {
  PROVIDERS,
  PROVIDER_IDS,
  providerForCommand,
  type Account,
  type AccountKind,
  type Provider,
} from "../lib/accounts";
import { useAccountsStore } from "../store/accounts";
import { useStore } from "../store";
import { usePrefsStore, type LimitMode } from "../store/prefs";
import { useConfirm } from "./ConfirmModal";

// Accounts-beheer per provider: meerdere API-keys of abonnement-logins,
// waarvan er één actief is. Vervangt de oude één-key-per-provider sectie;
// de key-values zelf blijven in Rust (secrets.env).

interface Props {
  onOpenGuide: () => void;
  // Sluit de instellingen, bv. nadat een login-pane is gestart.
  onCloseModal: () => void;
}

const LIMIT_MODES: { id: LimitMode; label: string; hint: string }[] = [
  {
    id: "off",
    label: "Uit",
    hint: "Limiet-meldingen worden genegeerd — geen banner, geen wissel.",
  },
  {
    id: "ask",
    label: "Vragen",
    hint: "Toont een banner met een wissel-knop wanneer een limiet wordt gedetecteerd.",
  },
  {
    id: "auto",
    label: "Automatisch",
    hint: "Wisselt zelf naar het volgende beschikbare account en herstart de pane. Je kunt het meteen ongedaan maken.",
  },
];

export function AccountsSection({ onOpenGuide, onCloseModal }: Props) {
  const accounts = useAccountsStore((s) => s.accounts);
  const refresh = useAccountsStore((s) => s.refresh);
  const limitMode = usePrefsStore((s) => s.limitMode);
  const setLimitMode = usePrefsStore((s) => s.setLimitMode);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <>
      <h3 className="settings__section-title">API-keys & accounts</h3>
      <p className="settings__section-sub">
        Voeg per provider meerdere accounts toe (API-keys of logins) en wissel
        welk account actief is — handig wanneer je een gebruikslimiet raakt.
        Keys worden lokaal bewaard en alleen aan agents doorgegeven.
      </p>
      <div className="settings__group-label">Bij gebruikslimiet</div>
      <div className="settings__key">
        <div className="view-toggle">
          {LIMIT_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`view-toggle__btn ${
                limitMode === m.id ? "view-toggle__btn--active" : ""
              }`}
              onClick={() => setLimitMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="settings__key-hint">
          {LIMIT_MODES.find((m) => m.id === limitMode)?.hint}
        </p>
      </div>
      <div className="settings__group-label">Accounts</div>
      {PROVIDER_IDS.map((provider) => (
        <ProviderGroup
          key={provider}
          provider={provider}
          accounts={accounts.filter((a) => a.provider === provider)}
          onCloseModal={onCloseModal}
        />
      ))}
      <p className="settings__footer-note">
        Nieuw hier? De setup-gids loodst je door projectmap, keys en je eerste
        agent.{" "}
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={onOpenGuide}
        >
          Open setup-gids
        </button>
      </p>
    </>
  );
}

function ProviderGroup({
  provider,
  accounts,
  onCloseModal,
}: {
  provider: Provider;
  accounts: Account[];
  onCloseModal: () => void;
}) {
  const info = PROVIDERS[provider];
  const setActive = useAccountsStore((s) => s.setActive);
  const add = useAccountsStore((s) => s.add);

  const [adding, setAdding] = useState(false);
  const [addLabel, setAddLabel] = useState("");
  const [addKind, setAddKind] = useState<AccountKind>("api-key");
  const [switched, setSwitched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeAccount = accounts.find((a) => a.active) ?? null;

  async function activate(id: string) {
    setError(null);
    try {
      await setActive(id);
      setSwitched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function submitAdd() {
    const label = addLabel.trim() || `Account ${accounts.length + 1}`;
    setError(null);
    try {
      await add(provider, label, addKind);
      setAdding(false);
      setAddLabel("");
      setAddKind("api-key");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="settings__key">
      <div className="settings__key-head">
        {info.label}
        {accounts.length === 0 && (
          <span className="settings__key-hint" style={{ marginTop: 0 }}>
            nog geen account
          </span>
        )}
      </div>
      {accounts.map((account) => (
        <AccountRow
          key={account.id}
          account={account}
          onActivate={() => void activate(account.id)}
          onCloseModal={onCloseModal}
        />
      ))}
      {provider === "openai" &&
        activeAccount?.kind === "login" && (
          <div className="settings__key-hint">
            ⚠️ Met een actief login-account is er geen OPENAI_API_KEY meer voor
            Aider en spraak-invoer. Wissel naar een API-key-account als je die
            nodig hebt.
          </div>
        )}
      {switched && (
        <RestartPanesPrompt
          provider={provider}
          onDismiss={() => setSwitched(false)}
        />
      )}
      {adding ? (
        <div className="settings__key-row" style={{ marginTop: 8 }}>
          <input
            className="field__input"
            placeholder="Naam (bv. Werk, Privé)"
            value={addLabel}
            autoFocus
            onChange={(e) => setAddLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submitAdd();
            }}
          />
          {info.supportsLogin && (
            <select
              className="field__input"
              style={{ flex: "0 0 auto", width: "auto" }}
              value={addKind}
              onChange={(e) => setAddKind(e.target.value as AccountKind)}
            >
              <option value="api-key">API-key</option>
              <option value="login">Login (abonnement)</option>
            </select>
          )}
          <button
            type="button"
            className="btn btn--cta btn--small"
            onClick={() => void submitAdd()}
          >
            Toevoegen
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => setAdding(false)}
          >
            Annuleer
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn btn--ghost btn--small"
          style={{ marginTop: 4 }}
          onClick={() => setAdding(true)}
        >
          + Account toevoegen
        </button>
      )}
      {error && <div className="modal__error">{error}</div>}
      <div className="settings__key-hint">{info.hint}</div>
    </div>
  );
}

function AccountRow({
  account,
  onActivate,
  onCloseModal,
}: {
  account: Account;
  onActivate: () => void;
  onCloseModal: () => void;
}) {
  const info = PROVIDERS[account.provider];
  const rename = useAccountsStore((s) => s.rename);
  const remove = useAccountsStore((s) => s.remove);
  const setKey = useAccountsStore((s) => s.setKey);
  const addPane = useStore((s) => s.addPane);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const confirm = useConfirm();

  const [keyDraft, setKeyDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(account.label);

  async function saveKey() {
    const value = keyDraft.trim();
    if (!value) return;
    await setKey(account.id, value);
    setKeyDraft("");
  }

  async function submitRename() {
    const label = renameDraft.trim();
    setRenaming(false);
    if (label && label !== account.label) {
      await rename(account.id, label);
    }
  }

  async function removeMe() {
    const ok = await confirm({
      title: "Account verwijderen",
      message:
        account.kind === "login"
          ? `"${account.label}" verwijderen? De opgeslagen login-gegevens van dit account worden ook gewist.`
          : `"${account.label}" en de bijbehorende API-key verwijderen?`,
      confirmLabel: "Verwijderen",
      destructive: true,
    });
    if (ok) await remove(account.id, true);
  }

  function startLoginPane() {
    if (!activeWorkspaceId || !info.loginCommand) return;
    addPane(activeWorkspaceId, {
      command: info.loginCommand,
      title: `login · ${account.label}`,
    });
    onCloseModal();
  }

  return (
    <div className="account-row">
      <label className="account-row__active" title="Maak dit het actieve account">
        <input
          type="radio"
          checked={account.active}
          onChange={onActivate}
        />
      </label>
      <div className="account-row__main">
        <div className="account-row__head">
          {renaming ? (
            <input
              className="field__input"
              value={renameDraft}
              autoFocus
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => void submitRename()}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitRename();
                if (e.key === "Escape") {
                  setRenameDraft(account.label);
                  setRenaming(false);
                }
              }}
            />
          ) : (
            <button
              type="button"
              className="account-row__name"
              title="Klik om te hernoemen"
              onClick={() => {
                setRenameDraft(account.label);
                setRenaming(true);
              }}
            >
              {account.label}
            </button>
          )}
          {account.active && <span className="settings__badge">actief</span>}
          {account.kind === "login" ? (
            <span className="settings__badge settings__badge--muted">
              login
            </span>
          ) : (
            account.hasKey && (
              <span className="settings__badge settings__badge--muted">
                key ingesteld
              </span>
            )
          )}
        </div>
        {account.kind === "api-key" ? (
          <div className="settings__key-row">
            <input
              type="password"
              className="field__input"
              placeholder={account.hasKey ? "•••••• (vervangen)" : "sk-…"}
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void saveKey();
              }}
            />
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => void saveKey()}
              disabled={!keyDraft.trim()}
            >
              Opslaan
            </button>
          </div>
        ) : (
          <div className="settings__key-row">
            <span className="settings__key-hint" style={{ marginTop: 0, flex: 1 }}>
              {info.loginHint}
            </span>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={!account.active}
              title={
                account.active
                  ? undefined
                  : "Maak dit account eerst actief; de login-pane gebruikt het actieve account."
              }
              onClick={startLoginPane}
            >
              Start login-pane
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        className="account-row__remove"
        title="Account verwijderen"
        onClick={() => void removeMe()}
      >
        ×
      </button>
    </div>
  );
}

// Na een switch draait een al geopende pane nog met het oude account (env vars
// gaan alleen mee bij spawn) — bied per pane een herstart aan.
function RestartPanesPrompt({
  provider,
  onDismiss,
}: {
  provider: Provider;
  onDismiss: () => void;
}) {
  const panes = useStore((s) => s.panes);
  const respawnPane = useStore((s) => s.respawnPane);

  const affected = panes.filter(
    (p) => !p.exited && providerForCommand(p.command) === provider
  );
  if (affected.length === 0) return null;

  return (
    <div className="account-restart">
      <div className="account-restart__text">
        {affected.length === 1
          ? "1 pane draait nog met het vorige account."
          : `${affected.length} panes draaien nog met het vorige account.`}
      </div>
      <div className="account-restart__actions">
        {affected.map((p) => (
          <button
            key={p.id}
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => respawnPane(p.id, p.command)}
          >
            ↻ {p.title}
          </button>
        ))}
        {affected.length > 1 && (
          <button
            type="button"
            className="btn btn--cta btn--small"
            onClick={() => {
              for (const p of affected) respawnPane(p.id, p.command);
              onDismiss();
            }}
          >
            Herstart alle
          </button>
        )}
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={onDismiss}
        >
          Later
        </button>
      </div>
    </div>
  );
}
