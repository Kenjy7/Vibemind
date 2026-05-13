import { useEffect, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";

import { useStore } from "../store";
import { ensureTerminal, mountTerminal } from "../lib/terminals";

type Status = "starting" | "live" | "exited" | "error";

interface Props {
  paneId: string;
}

export function TerminalPane({ paneId }: Props) {
  const pane = useStore((s) => s.panes.find((p) => p.id === paneId));
  const workspace = useStore((s) =>
    pane ? s.workspaces.find((w) => w.id === pane.workspaceId) : undefined
  );
  const setPanePty = useStore((s) => s.setPanePty);
  const setPaneExited = useStore((s) => s.setPaneExited);
  const removePane = useStore((s) => s.removePane);

  const slotRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<Status>("starting");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { isOver, setNodeRef } = useDroppable({ id: `pane:${paneId}` });

  useEffect(() => {
    if (!pane || !workspace) return;
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    (async () => {
      try {
        await ensureTerminal({
          paneId,
          cwd: workspace.cwd,
          command: pane.command,
          onPtyId: (id) => {
            if (cancelled) return;
            setPanePty(paneId, id);
            setStatus("live");
          },
          onExit: () => {
            setPaneExited(paneId, true);
            setStatus("exited");
          },
        });
        if (cancelled) return;
        const slot = slotRef.current;
        if (!slot) return;
        const handle = mountTerminal(paneId, slot);
        cleanup = handle.unmount;
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(String((err as Error)?.message ?? err));
        setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      if (cleanup) cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneId]);

  if (!pane || !workspace) {
    return <div className="pane pane-missing">Pane not found</div>;
  }

  return (
    <div
      ref={setNodeRef}
      className={`pane ${isOver ? "pane--drop" : ""} pane--${status}`}
    >
      <div className="pane__chrome">
        <span className="pane__dot" style={{ background: workspace.color }} />
        <span className="pane__title">{pane.title}</span>
        <span className="pane__cmd">{pane.command || "shell"}</span>
        <div className="pane__spacer" />
        <span className={`pane__status pane__status--${status}`}>
          {status === "live" ? "live" : status === "starting" ? "…" : status}
        </span>
        <button
          className="pane__close"
          title="Close pane"
          onClick={() => removePane(paneId)}
        >
          ×
        </button>
      </div>
      <div ref={slotRef} className="pane__slot" />
      {errorMsg && <div className="pane__error">{errorMsg}</div>}
    </div>
  );
}
