import { useEffect, useState } from "react";

import { useStore } from "../store";
import { useRunsStore } from "../store/runs";
import {
  advance,
  cancelFlow,
  skipStep,
  subscribeFlowWaiting,
} from "../lib/flowRunner";

// De stap-strook van een lopende flow. Hangt op dezelfde plek en in dezelfde
// vorm als de LimitController, want het is hetzelfde soort ding: de app stelt de
// volgende stap voor en wacht op jou.
//
// Een poort wacht altijd. "Doorgaan" is de enige knop die de pipeline verder
// duwt; "Stop" laat panes en processen bewust staan — jouw werk verdwijnt niet
// omdat de pipeline stopt.

interface Waiting {
  flowRunId: string;
  reason: "gate" | "advance" | "check-failed";
  label: string;
  nextLabel: string | null;
}

// Meer dan dit aantal strokken is schermruimte verspillen.
const MAX_VISIBLE = 3;

export function FlowController() {
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const flowRuns = useRunsStore((s) => s.flowRuns);
  const flows = useStore((s) => s.flows);

  useEffect(() => subscribeFlowWaiting(setWaiting), []);

  if (waiting.length === 0) return null;

  return (
    <>
      {waiting.slice(0, MAX_VISIBLE).map((w) => {
        const flowRun = flowRuns.find((f) => f.id === w.flowRunId);
        const flow = flowRun
          ? flows.find((f) => f.id === flowRun.flowId)
          : undefined;
        const total = flow?.steps.length ?? 0;
        const step = flowRun ? flowRun.stepIndex + 1 : 0;
        const failed = w.reason === "check-failed";

        return (
          <div
            key={w.flowRunId}
            className={`update-banner update-banner--flow${failed ? " update-banner--verify-bad" : ""}`}
            role="status"
          >
            <span className="update-banner__dot" />
            <span className="update-banner__text">
              <strong>{flow?.name ?? "Flow"}</strong>
              {total > 0 && (
                <span className="update-banner__detail">
                  {" "}
                  · stap {step}/{total}
                </span>
              )}
              {" — "}
              {w.label}
              {w.nextLabel && (
                <span className="update-banner__detail">
                  {" "}
                  · volgende: {w.nextLabel}
                </span>
              )}
            </span>
            {w.nextLabel ? (
              <button
                type="button"
                className="btn btn--cta btn--small"
                onClick={() => void advance(w.flowRunId)}
              >
                {failed ? "Toch doorgaan" : "Ga door"}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--cta btn--small"
                onClick={() => void advance(w.flowRunId)}
              >
                Afronden
              </button>
            )}
            {w.reason !== "gate" && w.nextLabel && (
              <button
                type="button"
                className="btn btn--ghost btn--small"
                title="Deze stap overslaan"
                onClick={() => void skipStep(w.flowRunId)}
              >
                Sla over
              </button>
            )}
            <button
              type="button"
              className="btn btn--ghost btn--small"
              title="Stop de flow — panes en processen blijven staan"
              onClick={() => cancelFlow(w.flowRunId)}
            >
              Stop
            </button>
          </div>
        );
      })}
    </>
  );
}
