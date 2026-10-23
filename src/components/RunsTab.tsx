import { useMemo, useState } from "react";

import { useStore } from "../store";
import { useRunsStore } from "../store/runs";
import { promoteRunToTask, rerunRun, sendFailureToAgent } from "../lib/runner";
import { verifyRun } from "../lib/runWatcher";
import { enabledChecks } from "../lib/checks";
import type { Run, RunStatus } from "../types";
import { useConfirm } from "./ConfirmModal";

// Het journaal: elke geïnjecteerde prompt met wat eruit kwam, of de build daarna
// nog groen was, en wat er in de werkmap veranderde.

const STATUS_LABEL: Record<RunStatus, string> = {
  injected: "wacht op versturen",
  working: "bezig",
  idle: "klaar",
  verifying: "controleren…",
  passed: "groen",
  failed: "rood",
  cancelled: "afgebroken",
};

interface Props {
  onOpenDiff: (runId: string) => void;
}

export function RunsTab({ onOpenDiff }: Props) {
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const panes = useStore((s) => s.panes);
  const runs = useRunsStore((s) => s.runs);
  const detailRunId = useRunsStore((s) => s.detailRunId);
  const setDetailRun = useRunsStore((s) => s.setDetailRun);
  const [query, setQuery] = useState("");
  const [allWorkspaces, setAllWorkspaces] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return runs.filter((r) => {
      if (!allWorkspaces && activeWorkspaceId && r.workspaceId !== activeWorkspaceId) {
        return false;
      }
      if (!q) return true;
      return (
        r.label.toLowerCase().includes(q) ||
        r.outputTail.toLowerCase().includes(q)
      );
    });
  }, [runs, query, allWorkspaces, activeWorkspaceId]);

  return (
    <div className="runs">
      <div className="runs__bar">
        <input
          className="runs__search input"
          placeholder="Zoek in runs en uitvoer…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="runs__scope">
          <input
            type="checkbox"
            checked={allWorkspaces}
            onChange={(e) => setAllWorkspaces(e.target.checked)}
          />
          Alle projecten
        </label>
        <span className="runs__count">
          {visible.length} {visible.length === 1 ? "run" : "runs"}
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="task-drawer__empty">
          Nog geen runs. Sleep een skill, bundel of taak op een pane — dan komt
          hij hier te staan, met een terugdraaipunt.
        </div>
      ) : (
        <div className="runs__list">
          {visible.map((run) => (
            <RunRow
              key={run.id}
              run={run}
              paneTitle={panes.find((p) => p.id === run.paneId)?.title ?? "weg"}
              expanded={detailRunId === run.id}
              onToggle={() => setDetailRun(detailRunId === run.id ? null : run.id)}
              onOpenDiff={() => onOpenDiff(run.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface RowProps {
  run: Run;
  paneTitle: string;
  expanded: boolean;
  onToggle: () => void;
  onOpenDiff: () => void;
}

function RunRow({ run, paneTitle, expanded, onToggle, onOpenDiff }: RowProps) {
  const rate = useRunsStore((s) => s.rate);
  const loadText = useRunsStore((s) => s.loadText);
  const workspace = useStore((s) =>
    s.workspaces.find((w) => w.id === run.workspaceId)
  );
  const panes = useStore((s) => s.panes);
  const [output, setOutput] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const confirm = useConfirm();

  const checks = workspace ? enabledChecks(workspace) : [];
  const failed = run.verify.filter((v) => !v.ok);

  async function openDetail() {
    onToggle();
    if (!expanded && run.hasOutput && output === null) {
      setOutput(await loadText(run.id, "output"));
    }
  }

  return (
    <div className={`run run--${run.status}`}>
      <button type="button" className="run__head" onClick={openDetail}>
        <span className={`run__dot run__dot--${run.status}`} />
        <span className="run__time">{clock(run.startedAt)}</span>
        <span className="run__label">{run.label}</span>
        <span className="run__meta">
          {paneTitle} · {duration(run)}
        </span>
        {run.verify.map((v) => (
          <span
            key={v.checkId}
            className={`run__chip run__chip--${v.ok ? "ok" : "bad"}`}
            title={v.command}
          >
            {v.ok ? "✓" : "✗"} {v.label}
          </span>
        ))}
        {run.diff && run.diff.files > 0 && (
          <span className="run__chip run__chip--diff">
            {run.diff.files}&nbsp;bestanden +{run.diff.insertions}/−
            {run.diff.deletions}
          </span>
        )}
        {!run.checkpoint && (
          <span className="run__chip run__chip--warn" title={run.note ?? ""}>
            geen terugdraaipunt
          </span>
        )}
        <span className="run__status">{STATUS_LABEL[run.status]}</span>
      </button>

      {expanded && (
        <div className="run__detail">
          <div className="run__actions">
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("rerun");
                const { error } = await rerunRun(run.id);
                setBusy(null);
                if (error) await confirm({ title: "Opnieuw draaien", message: error, confirmLabel: "Ok" });
              }}
            >
              Opnieuw draaien
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("task");
                await promoteRunToTask(run.id);
                setBusy(null);
              }}
            >
              → Taak maken
            </button>
            {run.checkpoint && (
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={onOpenDiff}
              >
                Wijzigingen bekijken
              </button>
            )}
            {checks.length > 0 && (
              <button
                type="button"
                className="btn btn--ghost btn--small"
                disabled={busy !== null || run.status === "verifying"}
                onClick={async () => {
                  setBusy("verify");
                  await verifyRun(run);
                  setBusy(null);
                }}
              >
                Controles draaien
              </button>
            )}
            <div className="task-drawer__spacer" />
            <button
              type="button"
              className={`run__rate ${run.rating === "up" ? "run__rate--on" : ""}`}
              title="Deze run deed wat je wilde"
              onClick={() => rate(run.id, run.rating === "up" ? null : "up")}
            >
              👍
            </button>
            <button
              type="button"
              className={`run__rate ${run.rating === "down" ? "run__rate--on" : ""}`}
              title="Deze run viel tegen"
              onClick={() => rate(run.id, run.rating === "down" ? null : "down")}
            >
              👎
            </button>
          </div>

          {run.note && <p className="run__note">{run.note}</p>}

          {failed.length > 0 && (
            <div className="run__fail">
              <div className="run__failbar">
                <span>
                  {run.fixAttempt
                    ? `Fix-poging ${run.fixAttempt} is nog rood.`
                    : "De agent kan dit zelf oplossen."}
                </span>
                <button
                  type="button"
                  className="btn btn--cta btn--small"
                  disabled={busy !== null || !panes.some((p) => p.id === run.paneId)}
                  title="Stuurt de foutmelding naar de pane van deze run, met de opdracht het op te lossen"
                  onClick={async () => {
                    setBusy("fix");
                    const { error } = await sendFailureToAgent(run.id);
                    setBusy(null);
                    if (error) {
                      await confirm({ title: "Fout terugsturen", message: error, confirmLabel: "Ok" });
                    }
                  }}
                >
                  Stuur fout naar agent
                </button>
              </div>
              {failed.map((v) => (
                <div key={v.checkId}>
                  <strong>
                    {v.label} — {v.timedOut ? "duurde te lang" : `exit ${v.code}`}
                  </strong>
                  <pre className="run__pre">{v.tail}</pre>
                </div>
              ))}
            </div>
          )}

          <div className="run__outputwrap">
            {run.hasOutput ? (
              <pre className="run__pre run__pre--output">
                {output ?? "Laden…"}
              </pre>
            ) : (
              <p className="run__note">
                Geen uitvoer vastgelegd (de run liep nog of de pane was leeg).
              </p>
            )}
          </div>

          <p className="run__note run__note--dim">
            {run.promptChars.toLocaleString("nl-BE")} tekens prompt ·{" "}
            {sourceLabel(run)}
            {run.checkpoint ? ` · checkpoint ${run.checkpoint.slice(0, 7)}` : ""}
            {panes.some((p) => p.id === run.paneId) ? "" : " · pane bestaat niet meer"}
          </p>
        </div>
      )}
    </div>
  );
}

function sourceLabel(run: Run): string {
  switch (run.source) {
    case "skill":
      return "skill";
    case "bundle":
      return "bundel";
    case "task":
      return "taak";
    case "flow":
      return "flow-stap";
    case "manual":
      return "losse prompt";
  }
}

function clock(ts: number): string {
  return new Date(ts).toLocaleTimeString("nl-BE", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function duration(run: Run): string {
  const end = run.endedAt ?? Date.now();
  const secs = Math.max(0, Math.round((end - run.startedAt) / 1000));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  return `${mins}m ${secs % 60}s`;
}
