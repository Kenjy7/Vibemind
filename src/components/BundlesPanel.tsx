import { useDraggable } from "@dnd-kit/core";

import { useStore } from "../store";
import type { Bundle } from "../types";
import { DEFAULT_BUNDLES, getBundleSkills } from "../lib/bundles";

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
    </div>
  );
}

export function BundlesSection() {
  return (
    <div className="skills-group">
      <div className="skills-group__label">BUNDELS</div>
      {DEFAULT_BUNDLES.map((b) => (
        <BundleCard key={b.id} bundle={b} />
      ))}
    </div>
  );
}
