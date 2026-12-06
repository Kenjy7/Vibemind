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
        Pick a run in the Runs tab to see what changed.
      </div>
    );
  }
  if (!run.checkpoint) {
    return (
      <div className="task-drawer__empty">
        This run has no restore point{run.note ? ` — ${run.note}` : ""}.
      </div>
    );
  }
  if (!ws?.cwd) {
    return (
      <div className="task-drawer__empty">
        This workspace no longer has a project folder.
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
          title: "Nothing to do",
          message: "The working folder already matches this checkpoint.",
          confirmLabel: "Ok",
        });
        return;
      }
      const lines: string[] = [];
      if (plan.restore.length > 0) {
        lines.push(
          `${plan.restore.length} file(s) will be restored to the version from before this run.`
        );
      }
      if (plan.delete.length > 0) {
        lines.push(
          "",
          `⚠ ${plan.delete.length} file(s) were created after the checkpoint and will be DELETED:`,
          ...plan.delete.slice(0, 20).map((p) => `  • ${p}`),
          plan.delete.length > 20 ? `  … and ${plan.delete.length - 20} more` : ""
        );
      }
      lines.push(
        "",
        "A new checkpoint is made right before restoring, so this itself can be undone too."
      );
      const ok = await confirm({
        title: "Restore to before this run",
        message: lines.filter(Boolean).join("\n"),
        confirmLabel: "Restore",
        destructive: true,
      });
      if (!ok) return;
      const result = await restore(ws.cwd, run.checkpoint);
      await load();
      await confirm({
        title: "Restored",
        message: `${result.restored.length} restored, ${result.deleted.length} deleted. New safety checkpoint: ${result.safetySha.slice(0, 7)}.`,
        confirmLabel: "Ok",
      });
    } catch (err) {
      await confirm({
        title: "Restore failed",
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
      title: willDelete ? "Delete file" : "Restore file",
      message: willDelete
        ? `"${file.path}" was created after the checkpoint and will be DELETED.`
        : `"${file.path}" goes back to the version from before this run. Changes in this file are lost.`,
      confirmLabel: willDelete ? "Delete" : "Restore",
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
        title: "Failed",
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
          {files.length} changed · checkpoint {run.checkpoint.slice(0, 7)}
        </span>
        {endSha && (
          <div className="diff__scope" role="group" aria-label="Compare">
            <button
              type="button"
              className={`diff__scopebtn ${scope === "run" ? "diff__scopebtn--on" : ""}`}
              title="Only what this run changed (start → end of the run)"
              onClick={() => setScope("run")}
            >
              This run
            </button>
            <button
              type="button"
              className={`diff__scopebtn ${scope === "now" ? "diff__scopebtn--on" : ""}`}
              title="Everything since the start of this run, up to the working folder now"
              onClick={() => setScope("now")}
            >
              Until now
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
          Restore everything
        </button>
      </div>

      {error && <p className="run__note">{error}</p>}

      <div className="diff__body">
        <div className="diff__files">
          {loading && files.length === 0 && (
            <p className="run__note">Loading differences…</p>
          )}
          {!loading && files.length === 0 && (
            <p className="run__note">
              Nothing changed since this run started.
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
                    ? "Delete this new file"
                    : "Restore this file"
                }
                disabled={busy}
                onClick={() => void revertFile(f)}
              >
                {f.status === "A" ? "delete" : "restore"}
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
              {files.length === 0 ? "" : "Loading differences…"}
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
