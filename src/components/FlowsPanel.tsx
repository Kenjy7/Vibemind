import { useState } from "react";
import { useDraggable } from "@dnd-kit/core";

import { useStore } from "../store";
import { flowPromptChars, injectingSteps } from "../lib/flows";
import { startFlow } from "../lib/flowRunner";
import type { Flow } from "../types";
import { useConfirm } from "./ConfirmModal";
import { FlowEditor } from "./FlowEditor";

// Flows bovenaan het skills-paneel. Twee manieren om er een te starten:
// slepen op een bestaande pane, of klikken voor een verse pane. Dat laatste kon
// eerder niet — een net toegevoegde pane heeft nog geen PTY, en zonder
// waitForPaneReady verdween de prompt in het niets (BUNDLES.md §8).

interface CardProps {
  flow: Flow;
  onEdit: (flow: Flow) => void;
}

function FlowCard({ flow, onEdit }: CardProps) {
  const skills = useStore((s) => s.skills);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const removeFlow = useStore((s) => s.removeFlow);
  const confirm = useConfirm();
  const [starting, setStarting] = useState(false);

  const steps = injectingSteps(flow);
  const gates = flow.steps.filter((s) => s.kind === "gate").length;
  const kTokens = Math.max(1, Math.round(flowPromptChars(flow, skills) / 4 / 1000));

  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `flow:${flow.id}`,
      data: { kind: "flow", flow },
    });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  async function start() {
    if (!activeWorkspaceId || starting) return;
    setStarting(true);
    const { error } = await startFlow(flow, activeWorkspaceId);
    setStarting(false);
    if (error) {
      await confirm({ title: "Flow starten", message: error, confirmLabel: "Ok" });
    }
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`skill flow ${isDragging ? "skill--drag" : ""}`}
      {...listeners}
      {...attributes}
    >
      <div className="skill__row">
        <span className="skill__name">{flow.name}</span>
        {flow.badge && <span className="skill__badge">{flow.badge}</span>}
      </div>
      <p className="skill__desc">{flow.description}</p>
      <div className="bundle__meta">
        {steps.length} stappen
        {gates > 0 && ` · ${gates} ${gates === 1 ? "poort" : "poorten"}`} · ~
        {kTokens}k tokens
      </div>
      <div className="skill__actions" onPointerDown={stop} onMouseDown={stop}>
        <button
          type="button"
          className="skill__action"
          title="Start in een nieuwe pane"
          disabled={!activeWorkspaceId || starting}
          onClick={(e) => {
            stop(e);
            void start();
          }}
        >
          {starting ? "…" : "start"}
        </button>
        <button
          type="button"
          className="skill__action"
          title="Stappen bekijken en aanpassen"
          onClick={(e) => {
            stop(e);
            onEdit(flow);
          }}
        >
          {flow.builtin ? "bekijk" : "edit"}
        </button>
        {!flow.builtin && (
          <button
            type="button"
            className="skill__action skill__action--danger"
            onClick={async (e) => {
              stop(e);
              const ok = await confirm({
                title: "Flow verwijderen",
                message: `"${flow.name}" verwijderen?`,
                confirmLabel: "Verwijderen",
                destructive: true,
              });
              if (ok) await removeFlow(flow.id);
            }}
          >
            delete
          </button>
        )}
      </div>
    </div>
  );
}

export function FlowsSection({ query = "" }: { query?: string }) {
  const flows = useStore((s) => s.flows);
  const [editing, setEditing] = useState<Flow | "new" | null>(null);

  const q = query.trim().toLowerCase();
  const shown = q
    ? flows.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q) ||
          (f.badge ?? "").toLowerCase().includes(q)
      )
    : flows;

  return (
    <>
      {shown.length > 0 && (
        <div className="skills-group">
          <div className="skills-group__label">
            FLOWS
            <button
              type="button"
              className="skills-group__add"
              title="Nieuwe flow"
              onClick={() => setEditing("new")}
            >
              +
            </button>
          </div>
          {shown.map((f) => (
            <FlowCard key={f.id} flow={f} onEdit={setEditing} />
          ))}
        </div>
      )}
      {editing && (
        <FlowEditor
          flow={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
