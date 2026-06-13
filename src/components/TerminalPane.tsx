import { useEffect, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";

import { useStore } from "../store";
import {
  clearSearch,
  dumpPaneText,
  ensureTerminal,
  focusTerminal,
  mountTerminal,
  searchPane,
} from "../lib/terminals";
import { savePaneBuffer } from "../lib/paneBuffer";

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
  const respawnPane = useStore((s) => s.respawnPane);
  const focused = useStore((s) => s.focusedPaneId === paneId);
  const setFocusedPane = useStore((s) => s.setFocusedPane);
  const idle = useStore((s) => s.idlePaneIds.has(paneId));
  const currentTask = useStore((s) =>
    s.tasks.find(
      (t) => t.assignedPaneId === paneId && t.status === "doing"
    )
  );
  const setTaskStatus = useStore((s) => s.setTaskStatus);
  const searchOpen = useStore((s) => s.searchActivePaneId === paneId);
  const setSearchActivePane = useStore((s) => s.setSearchActivePane);
  const [searchQuery, setSearchQuery] = useState("");

  const slotRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<Status>("starting");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { isOver, setNodeRef } = useDroppable({ id: `pane:${paneId}` });

  useEffect(() => {
    if (focused && status === "live") focusTerminal(paneId);
  }, [focused, status, paneId]);

  // Periodically snapshot the pane's rendered text so MCP read_pane_output
  // can answer "what is pane X showing right now?".
  useEffect(() => {
    if (status !== "live") return;
    let lastDump = "";
    const interval = window.setInterval(() => {
      const text = dumpPaneText(paneId);
      if (text === null || text === lastDump) return;
      lastDump = text;
      savePaneBuffer(paneId, text).catch((err) =>
        console.error("savePaneBuffer failed", err)
      );
    }, 5000);
    return () => window.clearInterval(interval);
  }, [paneId, status]);

  useEffect(() => {
    if (!pane || !workspace) return;
    setStatus("starting");
    setErrorMsg(null);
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
  }, [paneId, pane?.respawnNonce]);

  if (!pane || !workspace) {
    return <div className="pane pane-missing">Pane not found</div>;
  }

  return (
    <div
      ref={setNodeRef}
      data-pane-id={paneId}
      className={`pane ${isOver ? "pane--drop" : ""} ${
        focused ? "pane--focused" : ""
      } ${idle && status === "live" ? "pane--idle" : ""} pane--${status}`}
      onMouseDown={() => setFocusedPane(paneId)}
    >
      <div className="pane__chrome">
        <span className="pane__dot" style={{ background: workspace.color }} />
        <span className="pane__title">{pane.title}</span>
        <span className="pane__cmd">{pane.command || "shell"}</span>
        {currentTask && (
          <button
            type="button"
            className="pane__task"
            title="Mark task done"
            onClick={(e) => {
              e.stopPropagation();
              setTaskStatus(currentTask.id, "done").catch((err) =>
                console.error("setTaskStatus failed", err)
              );
            }}
          >
            ● {currentTask.title}
          </button>
        )}
        <div className="pane__spacer" />
        {idle && status === "live" && (
          <span className="pane__status pane__status--ready" title="Awaiting input">
            ready
          </span>
        )}
        <span className={`pane__status pane__status--${status}`}>
          {status === "live" ? "live" : status === "starting" ? "…" : status}
        </span>
        {pane.command.startsWith("claude") && (
          <button
            className="pane__icon-btn"
            title="Resume last Claude session (claude --continue)"
            onClick={(e) => {
              e.stopPropagation();
              respawnPane(paneId, "claude --continue");
            }}
          >
            ↻
          </button>
        )}
        <button
          className="pane__close"
          title="Close pane"
          onClick={() => removePane(paneId)}
        >
          ×
        </button>
      </div>
      <div ref={slotRef} className="pane__slot" />
      {searchOpen && (
        <SearchBar
          query={searchQuery}
          setQuery={setSearchQuery}
          onNext={() => searchPane(paneId, searchQuery, "next")}
          onPrev={() => searchPane(paneId, searchQuery, "prev")}
          onClose={() => {
            clearSearch(paneId);
            setSearchQuery("");
            setSearchActivePane(null);
          }}
        />
      )}
      {errorMsg && <div className="pane__error">{errorMsg}</div>}
    </div>
  );
}

interface SearchBarProps {
  query: string;
  setQuery: (q: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

function SearchBar({ query, setQuery, onNext, onPrev, onClose }: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  return (
    <div className="pane-search" onMouseDown={(e) => e.stopPropagation()}>
      <input
        ref={inputRef}
        className="pane-search__input"
        placeholder="Find in pane"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
            return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            if (e.shiftKey) onPrev();
            else onNext();
          }
        }}
      />
      <button
        type="button"
        className="pane-search__btn"
        title="Previous (Shift+Enter)"
        onClick={onPrev}
      >
        ↑
      </button>
      <button
        type="button"
        className="pane-search__btn"
        title="Next (Enter)"
        onClick={onNext}
      >
        ↓
      </button>
      <button
        type="button"
        className="pane-search__btn"
        title="Close (Esc)"
        onClick={onClose}
      >
        ×
      </button>
    </div>
  );
}
