import { useState } from "react";
import { useDraggable } from "@dnd-kit/core";

import { useStore } from "../store";
import type { Bundle } from "../types";
import { DEFAULT_BUNDLES, getBundleSkills } from "../lib/bundles";
import { flowFromBundle } from "../lib/flows";
import { startFlow } from "../lib/flowRunner";
import { useConfirm } from "./ConfirmModal";

interface BundleCardProps {
  bundle: Bundle;
}

function BundleCard({ bundle }: BundleCardProps) {
  // Bouw de drag-payload op de LIVE skills uit de store (zo tellen edits/tags
  // mee), niet op de gebundelde defaults.
  const skills = useStore((s) => s.skills);
  const members = getBundleSkills(bundle, skills);
  // Ruwe token-schatting (~4 tekens/token) zodat de gebruiker vóór het runnen
  // ziet hoe zwaar de bundel is — opt-in zonder verrassing.
  const kTokens = Math.max(
    1,
    Math.round(members.reduce((n, s) => n + s.body.length, 0) / 4 / 1000)
  );

  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const confirm = useConfirm();
  const [starting, setStarting] = useState(false);

  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `bundle:${bundle.id}`,
      data: { kind: "bundle", bundle },
    });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`skill bundle ${isDragging ? "skill--drag" : ""}`}
      {...listeners}
      {...attributes}
    >
      <div className="skill__row">
        <span className="skill__name">{bundle.name}</span>
        {bundle.badge && <span className="skill__badge">{bundle.badge}</span>}
      </div>
      <p className="skill__desc">{bundle.description}</p>
      <div className="bundle__meta">
        {members.length} lenzen · ~{kTokens}k tokens
      </div>
      <div
        className="skill__actions"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Slepen = de conductor-prompt in één pane, zoals altijd. Deze knop
            draait dezelfde bundel als stap-pipeline in een verse pane: één stap
            per lens, met een poort ertussen. Dat was het open punt in
            BUNDLES.md §8 — het wachtte op waitForPaneReady. */}
        <button
          type="button"
          className="skill__action"
          title="Draai de lenzen één voor één in een nieuwe pane, met poorten ertussen"
          disabled={!activeWorkspaceId || starting}
          onClick={async (e) => {
            e.stopPropagation();
            if (!activeWorkspaceId) return;
            setStarting(true);
            const flow = flowFromBundle(bundle, skills);
            const { error } = await startFlow(flow, activeWorkspaceId);
            setStarting(false);
            if (error) {
              await confirm({
                title: "Als stappen draaien",
                message: error,
                confirmLabel: "Ok",
              });
            }
          }}
        >
          {starting ? "…" : "als stappen"}
        </button>
      </div>
    </div>
  );
}

export function BundlesSection({ query = "" }: { query?: string }) {
  // Bundels doen mee met de zoekbalk van het skills-paneel: bij een zoekterm
  // filteren op naam, badge en omschrijving in plaats van de hele strook te
  // verbergen (anders vind je "pre-launch" nooit terug via zoeken).
  const q = query.trim().toLowerCase();
  const shown = q
    ? DEFAULT_BUNDLES.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q) ||
          (b.badge ?? "").toLowerCase().includes(q)
      )
    : DEFAULT_BUNDLES;

  if (shown.length === 0) return null;

  return (
    <div className="skills-group">
      <div className="skills-group__label">BUNDELS</div>
      {shown.map((b) => (
        <BundleCard key={b.id} bundle={b} />
      ))}
    </div>
  );
}
