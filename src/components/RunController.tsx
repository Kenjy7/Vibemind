import { useEffect, useState } from "react";

import { useStore } from "../store";
import { useRunsStore } from "../store/runs";
import { usePrefsStore } from "../store/prefs";
import { enabledChecks } from "../lib/checks";
import { subscribeRunFinished, verifyRun } from "../lib/runWatcher";
import { sendFailureToAgent } from "../lib/runner";
import type { Run } from "../types";

// De poort na een run, in dezelfde vorm als de LimitController:
//  - verifyMode "off":  nooit iets vragen of draaien.
//  - "ask":  "run klaar — controles draaien?" met een knop.
//  - "auto": de runWatcher draaide ze al; hier alleen de uitslag melden.
//
// Bewust één balk tegelijk: een rij toasts is erger dan geen toast.

const RESULT_DISMISS_MS = 12_000;

type Banner =
  | { kind: "ask"; run: Run; checkLabels: string[] }
  | { kind: "result"; run: Run };

export function RunController() {
  const [banner, setBanner] = useState<Banner | null>(null);
  const panes = useStore((s) => s.panes);
  const setDetailRun = useRunsStore((s) => s.setDetailRun);
  const setTaskDrawerOpen = useStore((s) => s.setTaskDrawerOpen);

  useEffect(
    () =>
      subscribeRunFinished((run) => {
        // Modus op het moment van het event lezen, zodat een wijziging in de
        // instellingen meteen telt.
        const mode = usePrefsStore.getState().verifyMode;
        if (mode === "off") return;
        // Flow-stappen hebben hun eigen strook; niet dubbel melden.
        if (run.flowRunId) return;

        if (run.status === "passed" || run.status === "failed") {
          setBanner({ kind: "result", run });
          return;
        }
        if (mode !== "ask" || run.status !== "idle") return;

        const ws = useStore
          .getState()
          .workspaces.find((w) => w.id === run.workspaceId);
        const checks = ws ? enabledChecks(ws) : [];
        if (checks.length === 0) return;
        setBanner({
          kind: "ask",
          run,
          checkLabels: checks.map((c) => c.label),
        });
      }),
    []
  );

  // De uitslag verdwijnt zelf; de vraag blijft staan tot je kiest.
  useEffect(() => {
    if (banner?.kind !== "result") return;
    const timer = window.setTimeout(() => setBanner(null), RESULT_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [banner]);

  if (!banner) return null;

  const pane = panes.find((p) => p.id === banner.run.paneId) ?? null;

  function openRun() {
    setDetailRun(banner!.run.id);
    setTaskDrawerOpen(true);
    setBanner(null);
  }

  if (banner.kind === "result") {
    const ok = banner.run.status === "passed";
    const bad = banner.run.verify.find((v) => !v.ok);
    // Neemt automatisch herstellen dit over? Dan geen knop, wel de melding.
    const autoFixing =
      !ok &&
      (banner.run.fixAttempt ?? 0) < usePrefsStore.getState().autoFixAttempts;
    return (
      <div
        className={`update-banner update-banner--${ok ? "verify-ok" : "verify-bad"}`}
        role="status"
      >
        <span className="update-banner__dot" />
        <span className="update-banner__text">
          {ok ? (
            <>
              Alles groen na “{banner.run.label}”
              <span className="update-banner__detail">
                {" "}
                — {banner.run.verify.map((v) => v.label).join(", ")}
              </span>
            </>
          ) : (
            <>
              {bad ? `${bad.label} faalde` : "Controle faalde"} na “
              {banner.run.label}”
              {bad?.timedOut ? (
                <span className="update-banner__detail"> — duurde te lang</span>
              ) : bad ? (
                <span className="update-banner__detail">
                  {" "}
                  — exit {bad.code}
                </span>
              ) : null}
              {autoFixing && (
                <span className="update-banner__detail">
                  {" "}
                  · agent herstelt (poging {(banner.run.fixAttempt ?? 0) + 1}/
                  {usePrefsStore.getState().autoFixAttempts})
                </span>
              )}
            </>
          )}
        </span>
        {!ok && !autoFixing && (
          <button
            type="button"
            className="btn btn--cta btn--small"
            onClick={() => {
              const run = banner.run;
              setBanner(null);
              void sendFailureToAgent(run.id).then(({ error }) => {
                if (error) console.warn("fout terugsturen mislukt:", error);
              });
            }}
          >
            Laat agent fixen
          </button>
        )}
        <button
          type="button"
          className={`btn ${ok || autoFixing ? "btn--cta" : "btn--ghost"} btn--small`}
          onClick={openRun}
        >
          {ok ? "Bekijk run" : "Bekijk de fout"}
        </button>
        <button
          type="button"
          className="update-banner__close"
          title="Verberg"
          onClick={() => setBanner(null)}
        >
          ×
        </button>
      </div>
    );
  }

  return (
    <div className="update-banner update-banner--verify-ask" role="status">
      <span className="update-banner__dot" />
      <span className="update-banner__text">
        “{banner.run.label}” is klaar
        {pane ? (
          <span className="update-banner__detail"> in pane “{pane.title}”</span>
        ) : null}
        . Controles draaien?
        <span className="update-banner__detail">
          {" "}
          ({banner.checkLabels.join(", ")})
        </span>
      </span>
      <button
        type="button"
        className="btn btn--cta btn--small"
        onClick={() => {
          const run = banner.run;
          setBanner(null);
          void verifyRun(run);
        }}
      >
        Draai controles
      </button>
      <button
        type="button"
        className="btn btn--ghost btn--small"
        onClick={() => setBanner(null)}
      >
        Niet nu
      </button>
      <button
        type="button"
        className="update-banner__close"
        title="Verberg"
        onClick={() => setBanner(null)}
      >
        ×
      </button>
    </div>
  );
}
