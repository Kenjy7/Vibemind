import { useEffect, useState } from "react";
import { nanoid } from "nanoid";

import { useStore } from "../store";
import { detectChecks } from "../lib/checks";
import { readTextFile, writeTextFile } from "../lib/fs";
import { gitAvailable, pruneCheckpoints, repoInfo } from "../lib/git";
import { usePrefsStore } from "../store/prefs";
import type { WorkspaceCheck } from "../types";
import { useConfirm } from "./ConfirmModal";
import { Switch } from "./Switch";

// Projectinstellingen: de briefing die vóór elke prompt meegaat, en de
// controles die ná een run draaien.
//
// Waarom dit per workspace is en niet in de globale instellingen: beide horen bij
// één project. De briefing synct via Supabase (hij is voor het hele team waar);
// de controles blijven bewust lokaal — zie de uitleg in lib/checks.ts.

// Markers zodat we alleen óns deel van CLAUDE.md beheren en de rest van het
// bestand — dat de gebruiker of de agent zelf schrijft — intact laten.
const MARK_BEGIN = "<!-- vibemind:begin -->";
const MARK_END = "<!-- vibemind:end -->";

interface Props {
  workspaceId: string;
  onClose: () => void;
}

export function WorkspaceSettings({ workspaceId, onClose }: Props) {
  const workspace = useStore((s) => s.workspaces.find((w) => w.id === workspaceId));
  const setBriefing = useStore((s) => s.setWorkspaceBriefing);
  const setChecks = useStore((s) => s.setWorkspaceChecks);
  const retentionDays = usePrefsStore((s) => s.checkpointRetentionDays);
  const confirm = useConfirm();

  const [text, setText] = useState(workspace?.briefing ?? "");
  const [enabled, setEnabled] = useState(workspace?.briefingEnabled ?? false);
  const [checks, setLocalChecks] = useState<WorkspaceCheck[]>(
    workspace?.checks ?? []
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [repo, setRepo] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Laat zien of er een terugdraaipunt gemaakt kan worden voor dit project.
  useEffect(() => {
    if (!workspace?.cwd) {
      setRepo("Geen projectmap gekoppeld — geen checkpoints, geen controles.");
      return;
    }
    let cancelled = false;
    void (async () => {
      if (!(await gitAvailable())) {
        if (!cancelled) setRepo("git niet gevonden — geen terugdraaipunten.");
        return;
      }
      try {
        const info = await repoInfo(workspace.cwd);
        if (cancelled) return;
        setRepo(
          info.isRepo
            ? `git-repo op ${info.branch ?? "onbekende branch"}${info.dirty ? " (met wijzigingen)" : ""}`
            : "Geen git-repo — runs krijgen geen terugdraaipunt."
        );
      } catch {
        if (!cancelled) setRepo(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspace?.cwd]);

  if (!workspace) return null;

  function persist(patch: {
    briefing?: string;
    briefingEnabled?: boolean;
    checks?: WorkspaceCheck[];
  }) {
    if (patch.briefing !== undefined || patch.briefingEnabled !== undefined) {
      setBriefing(workspaceId, patch);
    }
    if (patch.checks) setChecks(workspaceId, patch.checks);
  }

  async function detect() {
    setBusy("detect");
    setNote(null);
    try {
      const found = await detectChecks(workspace!.cwd);
      if (found.length === 0) {
        setNote("Niets gevonden om voor te stellen (geen package.json of Cargo.toml).");
        return;
      }
      // Bestaande commando's niet dubbel toevoegen.
      const have = new Set(checks.map((c) => c.command));
      const merged = [...checks, ...found.filter((f) => !have.has(f.command))];
      setLocalChecks(merged);
      persist({ checks: merged });
      setNote(`${merged.length - checks.length} controle(s) voorgesteld.`);
    } finally {
      setBusy(null);
    }
  }

  async function exportClaudeMd() {
    setBusy("export");
    setNote(null);
    try {
      const path = `${workspace!.cwd}/CLAUDE.md`;
      const existing = await readTextFile(path).catch(() => "");
      const block = `${MARK_BEGIN}\n${text.trim()}\n${MARK_END}`;
      let next: string;
      const start = existing.indexOf(MARK_BEGIN);
      const end = existing.indexOf(MARK_END);
      if (start !== -1 && end !== -1 && end > start) {
        // Alleen ons blok vervangen; de rest van het bestand blijft staan.
        next =
          existing.slice(0, start) + block + existing.slice(end + MARK_END.length);
      } else {
        next = existing.trim() ? `${existing.trim()}\n\n${block}\n` : `${block}\n`;
      }
      await writeTextFile(path, next);
      setNote("Naar CLAUDE.md geschreven (de rest van het bestand bleef staan).");
    } catch (err) {
      setNote(`Schrijven mislukt: ${err}`);
    } finally {
      setBusy(null);
    }
  }

  async function importClaudeMd() {
    setBusy("import");
    setNote(null);
    try {
      const raw = await readTextFile(`${workspace!.cwd}/CLAUDE.md`);
      const start = raw.indexOf(MARK_BEGIN);
      const end = raw.indexOf(MARK_END);
      const body =
        start !== -1 && end !== -1 && end > start
          ? raw.slice(start + MARK_BEGIN.length, end).trim()
          : raw.trim();
      setText(body);
      persist({ briefing: body });
      setNote(
        start === -1
          ? "Hele CLAUDE.md ingelezen — knip er zelf uit wat je niet wil meesturen."
          : "Vibemind-blok uit CLAUDE.md ingelezen."
      );
    } catch (err) {
      setNote(`Lezen mislukt: ${err}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--flow" onClick={(e) => e.stopPropagation()}>
        <div className="modal__header">
          <h2 className="modal__title">Project: {workspace.name}</h2>
          <button type="button" className="modal__close" onClick={onClose} title="Sluiten">
            ×
          </button>
        </div>

        <div className="modal__body">
          {repo && <p className="field__hint">{repo}</p>}

          <div className="settings__kv">
            <span className="settings__key">Briefing meesturen</span>
            <Switch
              checked={enabled}
              onChange={(on) => {
                setEnabled(on);
                persist({ briefingEnabled: on });
              }}
            />
          </div>

          <label className="field">
            <span className="field__label">
              Projectbriefing — stack, conventies, do-nots
            </span>
            <textarea
              className="field__input field__input--mono"
              rows={9}
              value={text}
              placeholder={
                "Stack: Next 15 · Supabase · Tailwind\nConventions: server actions, no client fetching; Dutch UI\nDo NOT: run migrations on production without a dump"
              }
              onChange={(e) => setText(e.target.value)}
              onBlur={() => persist({ briefing: text })}
            />
            <span className="field__hint">
              Schrijf dit in het Engels — de agent leest het. Gaat vóór elke
              geïnjecteerde prompt mee, zo vaak als de instelling "Runs &amp;
              veiligheidsnet" zegt.
            </span>
          </label>

          <div className="field-row">
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={!workspace.cwd || busy !== null}
              onClick={() => void importClaudeMd()}
            >
              {busy === "import" ? "…" : "Lees CLAUDE.md"}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={!workspace.cwd || busy !== null}
              onClick={() => void exportClaudeMd()}
            >
              {busy === "export" ? "…" : "Schrijf naar CLAUDE.md"}
            </button>
          </div>

          <div className="field">
            <span className="field__label">
              Controles na een run
              <button
                type="button"
                className="skills-group__add"
                title="Controle toevoegen"
                onClick={() => {
                  const next = [
                    ...checks,
                    { id: nanoid(6), label: "Nieuw", command: "", enabled: true },
                  ];
                  setLocalChecks(next);
                  persist({ checks: next });
                }}
              >
                +
              </button>
            </span>
            <div className="flow-steps">
              {checks.map((c) => (
                <div key={c.id} className="flow-step">
                  <input
                    type="checkbox"
                    checked={c.enabled}
                    title="Meedraaien"
                    onChange={(e) => {
                      const next = checks.map((x) =>
                        x.id === c.id ? { ...x, enabled: e.target.checked } : x
                      );
                      setLocalChecks(next);
                      persist({ checks: next });
                    }}
                  />
                  <input
                    className="field__input field__input--tiny"
                    value={c.label}
                    placeholder="Build"
                    onChange={(e) =>
                      setLocalChecks(
                        checks.map((x) =>
                          x.id === c.id ? { ...x, label: e.target.value } : x
                        )
                      )
                    }
                    onBlur={() => persist({ checks })}
                  />
                  <input
                    className="field__input field__input--mono"
                    value={c.command}
                    placeholder="pnpm run build"
                    onChange={(e) =>
                      setLocalChecks(
                        checks.map((x) =>
                          x.id === c.id ? { ...x, command: e.target.value } : x
                        )
                      )
                    }
                    onBlur={() => persist({ checks })}
                  />
                  <button
                    type="button"
                    className="skill__action skill__action--danger"
                    title="Verwijderen"
                    onClick={() => {
                      const next = checks.filter((x) => x.id !== c.id);
                      setLocalChecks(next);
                      persist({ checks: next });
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
              {checks.length === 0 && (
                <p className="field__hint">
                  Nog geen controles. Laat Vibemind kijken wat dit project heeft.
                </p>
              )}
            </div>
            <div className="field-row">
              <button
                type="button"
                className="btn btn--ghost btn--small"
                disabled={!workspace.cwd || busy !== null}
                onClick={() => void detect()}
              >
                {busy === "detect" ? "…" : "Detecteer automatisch"}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                disabled={!workspace.cwd || busy !== null}
                onClick={async () => {
                  setBusy("prune");
                  try {
                    const removed = await pruneCheckpoints(
                      workspace.cwd,
                      retentionDays
                    );
                    setNote(`${removed} checkpoint(s) opgeruimd.`);
                  } catch (err) {
                    setNote(`Opruimen mislukt: ${err}`);
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {busy === "prune"
                  ? "…"
                  : `Checkpoints ouder dan ${retentionDays}d opruimen`}
              </button>
            </div>
            <span className="field__hint">
              Controles draaien buiten de terminal, zodat we de exit code zien.
              Ze blijven op dit apparaat en worden niet met je team gedeeld — het
              zijn commando's die hier uitgevoerd worden.
            </span>
          </div>

          {note && <p className="field__hint">{note}</p>}
        </div>

        <div className="modal__footer">
          <button
            type="button"
            className="btn btn--cta"
            onClick={async () => {
              persist({ briefing: text, briefingEnabled: enabled, checks });
              if (checks.some((c) => !c.command.trim())) {
                await confirm({
                  title: "Let op",
                  message:
                    "Eén of meer controles hebben geen commando. Die worden overgeslagen.",
                  confirmLabel: "Ok",
                });
              }
              onClose();
            }}
          >
            Klaar
          </button>
        </div>
      </div>
    </div>
  );
}
