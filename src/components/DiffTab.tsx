import { useCallback, useEffect, useState } from "react";

import { useStore } from "../store";
import { useRunsStore } from "../store/runs";
import {
  diffFiles,
  diffText,
  restore,
  restorePlan,
  type DiffFile,
} from "../lib/git";
import { useConfirm } from "./ConfirmModal";

// Wat heeft de agent veranderd sinds het checkpoint van deze run — en hoe draai
// je het terug.
//
// Terugdraaien is de gevaarlijkste actie in de app: bestanden die ná het
// checkpoint zijn gemaakt, verdwijnen. Daarom staat het achter een bevestiging
// met de exacte lijst erin, en maakt de Rust-kant er altijd eerst z'n eigen
// checkpoint van (de undo van de undo).

interface Props {
  runId: string | null;
}

export function DiffTab({ runId }: Props) {
  const runs = useRunsStore((s) => s.runs);
  const workspaces = useStore((s) => s.workspaces);
  const confirm = useConfirm();

  const run = runs.find((r) => r.id === runId) ?? null;
  const ws = run ? workspaces.find((w) => w.id === run.workspaceId) : null;

  const [files, setFiles] = useState<DiffFile[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [patch, setPatch] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // "run" = wat déze run deed (start → eind-snapshot). "now" = alles sinds de
  // start, inclusief wat er daarna nog veranderde (andere runs, andere panes).
  const [scope, setScope] = useState<"run" | "now">("run");
  const endSha = run?.endCheckpoint ?? null;
  const toSha = scope === "run" ? endSha : null;

  const load = useCallback(async () => {
    if (!run?.checkpoint || !ws?.cwd) {
      setFiles([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setFiles(await diffFiles(ws.cwd, run.checkpoint, toSha));
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [run?.checkpoint, ws?.cwd, toSha]);

  useEffect(() => {
    setSelected(null);
    setPatch("");
    void load();
  }, [load]);

  useEffect(() => {
    if (!run?.checkpoint || !ws?.cwd || files.length === 0) {
      setPatch("");
      return;
    }
    let cancelled = false;
    // Geen bestand gekozen: de volledige patch, zodat je de run in één keer
    // kan doorlezen.
    void diffText(ws.cwd, run.checkpoint, toSha, selected ?? undefined)
      .then((text) => {
        if (!cancelled) setPatch(text);
      })
      .catch((err) => {
        if (!cancelled) setPatch(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [selected, run?.checkpoint, ws?.cwd, toSha, files]);

  if (!run) {
    return (
      <div className="task-drawer__empty">
        Kies een run in het Runs-tabblad om te zien wat er veranderde.
      </div>
    );
  }
  if (!run.checkpoint) {
    return (
      <div className="task-drawer__empty">
        Deze run heeft geen terugdraaipunt{run.note ? ` — ${run.note}` : ""}.
      </div>
    );
  }
  if (!ws?.cwd) {
    return (
      <div className="task-drawer__empty">
        Deze workspace heeft geen projectmap meer.
      </div>
    );
  }

  async function revertAll() {
    if (!run?.checkpoint || !ws?.cwd) return;
    setBusy(true);
    try {
      const plan = await restorePlan(ws.cwd, run.checkpoint);
      if (plan.restore.length === 0 && plan.delete.length === 0) {
        await confirm({
          title: "Niets te doen",
          message: "De werkmap is al gelijk aan dit checkpoint.",
          confirmLabel: "Ok",
        });
        return;
      }
      const lines: string[] = [];
      if (plan.restore.length > 0) {
        lines.push(
          `${plan.restore.length} bestand(en) worden teruggezet naar de versie van vóór deze run.`
        );
      }
      if (plan.delete.length > 0) {
        lines.push(
          "",
          `⚠ ${plan.delete.length} bestand(en) zijn ná het checkpoint ontstaan en worden VERWIJDERD:`,
          ...plan.delete.slice(0, 20).map((p) => `  • ${p}`),
          plan.delete.length > 20 ? `  … en ${plan.delete.length - 20} meer` : ""
        );
      }
      lines.push(
        "",
        "Vlak vóór het terugdraaien wordt er een nieuw checkpoint gemaakt, dus dit is zelf ook omkeerbaar."
      );
      const ok = await confirm({
        title: "Terugdraaien naar vóór deze run",
        message: lines.filter(Boolean).join("\n"),
        confirmLabel: "Terugdraaien",
        destructive: true,
      });
      if (!ok) return;
      const result = await restore(ws.cwd, run.checkpoint);
      await load();
      await confirm({
        title: "Teruggedraaid",
        message: `${result.restored.length} teruggezet, ${result.deleted.length} verwijderd. Nieuw veiligheidscheckpoint: ${result.safetySha.slice(0, 7)}.`,
        confirmLabel: "Ok",
      });
    } catch (err) {
      await confirm({
        title: "Terugdraaien mislukt",
        message: String(err),
        confirmLabel: "Ok",
      });
    } finally {
      setBusy(false);
    }
  }

  async function revertFile(file: DiffFile) {
    if (!run?.checkpoint || !ws?.cwd) return;
    const willDelete = file.status === "A";
    const ok = await confirm({
      title: willDelete ? "Bestand verwijderen" : "Bestand terugzetten",
      message: willDelete
        ? `"${file.path}" is ná het checkpoint gemaakt en wordt VERWIJDERD.`
        : `"${file.path}" gaat terug naar de versie van vóór deze run. Wijzigingen in dit bestand gaan verloren.`,
      confirmLabel: willDelete ? "Verwijderen" : "Terugzetten",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await restore(ws.cwd, run.checkpoint, [file.path]);
      if (selected === file.path) setSelected(null);
      await load();
    } catch (err) {
      await confirm({
        title: "Mislukt",
        message: String(err),
        confirmLabel: "Ok",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="diff">
      <div className="diff__bar">
        <span className="diff__title">{run.label}</span>
        <span className="runs__count">
          {files.length} gewijzigd · checkpoint {run.checkpoint.slice(0, 7)}
        </span>
        {endSha && (
          <div className="diff__scope" role="group" aria-label="Vergelijken">
            <button
              type="button"
              className={`diff__scopebtn ${scope === "run" ? "diff__scopebtn--on" : ""}`}
              title="Alleen wat deze run veranderde (start → einde van de run)"
              onClick={() => setScope("run")}
            >
              Deze run
            </button>
            <button
              type="button"
              className={`diff__scopebtn ${scope === "now" ? "diff__scopebtn--on" : ""}`}
              title="Alles sinds de start van deze run, tot de werkmap van nu"
              onClick={() => setScope("now")}
            >
              Tot nu
            </button>
          </div>
        )}
        <div className="task-drawer__spacer" />
        <button
          type="button"
          className="btn btn--ghost btn--small"
          disabled={busy || loading}
          onClick={() => void load()}
        >
          ↻
        </button>
        <button
          type="button"
          className="btn btn--danger btn--small"
          disabled={busy || files.length === 0}
          onClick={() => void revertAll()}
        >
          Alles terugdraaien
        </button>
      </div>

      {error && <p className="run__note">{error}</p>}

      <div className="diff__body">
        <div className="diff__files">
          {loading && files.length === 0 && (
            <p className="run__note">Verschillen ophalen…</p>
          )}
          {!loading && files.length === 0 && (
            <p className="run__note">
              Niets veranderd sinds deze run begon.
            </p>
          )}
          {files.map((f) => (
            <div
              key={f.path}
              className={`diff__file ${selected === f.path ? "diff__file--active" : ""}`}
            >
              <button
                type="button"
                className="diff__filebtn"
                onClick={() => setSelected(selected === f.path ? null : f.path)}
              >
                <span className={`diff__badge diff__badge--${f.status}`}>
                  {f.status}
                </span>
                <span className="diff__path">{f.path}</span>
                <span className="diff__nums">
                  +{f.insertions}/−{f.deletions}
                </span>
              </button>
              <button
                type="button"
                className="skill__action skill__action--danger"
                title={
                  f.status === "A"
                    ? "Dit nieuwe bestand verwijderen"
                    : "Dit bestand terugzetten"
                }
                disabled={busy}
                onClick={() => void revertFile(f)}
              >
                {f.status === "A" ? "verwijder" : "terug"}
              </button>
            </div>
          ))}
        </div>

        <div className="diff__patch">
          {patch ? (
            <pre className="diff__pre">
              {patch.split("\n").map((line, i) => (
                <span key={i} className={`diff__line ${lineClass(line)}`}>
                  {line || " "}
                  {"\n"}
                </span>
              ))}
            </pre>
          ) : (
            <p className="run__note">
              {files.length === 0 ? "" : "Verschillen ophalen…"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Kleur per diff-regel. Bewust met CSS i.p.v. een extra editor-dependency. */
function lineClass(line: string): string {
  if (line.startsWith("+++") || line.startsWith("---")) return "diff__line--file";
  if (line.startsWith("@@")) return "diff__line--hunk";
  if (line.startsWith("+")) return "diff__line--add";
  if (line.startsWith("-")) return "diff__line--del";
  return "";
}
