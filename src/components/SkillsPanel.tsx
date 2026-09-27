import { useMemo, useState } from "react";
import { useDraggable } from "@dnd-kit/core";

import { useStore } from "../store";
import type { Skill } from "../types";
import { SkillEditor } from "./SkillEditor";
import { BundlesSection } from "./BundlesPanel";
import { FlowsSection } from "./FlowsPanel";
import { useConfirm } from "./ConfirmModal";

interface SkillCardProps {
  skill: Skill;
  onEdit: (skill: Skill) => void;
}

function SkillCard({ skill, onEdit }: SkillCardProps) {
  const removeSkill = useStore((s) => s.removeSkill);
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `skill:${skill.id}`,
    data: { kind: "skill", skill },
  });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  // Stop pointer-down from triggering drag when interacting with action buttons.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`skill ${isDragging ? "skill--drag" : ""}`}
      {...listeners}
      {...attributes}
    >
      <div className="skill__row">
        <span className="skill__name">{skill.name}</span>
        {skill.badge && <span className="skill__badge">{skill.badge}</span>}
      </div>
      <p className="skill__desc">{skill.description}</p>
      <div className="skill__actions" onPointerDown={stop} onMouseDown={stop}>
        <button
          type="button"
          className="skill__action"
          title="Edit skill"
          onClick={(e) => {
            stop(e);
            onEdit(skill);
          }}
        >
          edit
        </button>
        <button
          type="button"
          className="skill__action skill__action--danger"
          title="Delete skill"
          disabled={deleting}
          onClick={async (e) => {
            stop(e);
            const ok = await confirm({
              title: "Delete skill",
              message: `Delete "${skill.name}"? This cannot be undone.`,
              confirmLabel: "Delete",
              destructive: true,
            });
            if (!ok) return;
            setDeleting(true);
            removeSkill(skill.id).catch((err) => {
              console.error("delete skill failed", err);
              setDeleting(false);
            });
          }}
        >
          delete
        </button>
      </div>
    </div>
  );
}

type EditorState = { kind: "new" } | { kind: "edit"; skill: Skill } | null;

export function SkillsPanel() {
  const skills = useStore((s) => s.skills);
  const resetSkillsToDefault = useStore((s) => s.resetSkillsToDefault);
  const refreshDefaultSkills = useStore((s) => s.refreshDefaultSkills);
  const confirm = useConfirm();
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<EditorState>(null);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? skills.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.description.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q)
        )
      : skills;
    const map = new Map<string, Skill[]>();
    for (const sk of filtered) {
      const list = map.get(sk.category) ?? [];
      list.push(sk);
      map.set(sk.category, list);
    }
    return Array.from(map.entries());
  }, [skills, query]);

  return (
    <aside className="skills-panel">
      <div className="skills-panel__header">
        <span className="skills-panel__title">Skills</span>
        <span className="skills-panel__count">{skills.length}</span>
        <button
          type="button"
          className="icon-btn skills-panel__add"
          title="New skill"
          onClick={() => setEditor({ kind: "new" })}
        >
          +
        </button>
      </div>
      <input
        className="skills-panel__search"
        placeholder="Search skills"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="skills-panel__hint">
        Sleep een skill, bundel of flow op een terminal om de prompt te injecteren.
      </div>
      <div className="skills-panel__list">
        <FlowsSection query={query} />
        <BundlesSection query={query} />
        {grouped.map(([category, items]) => (
          <div key={category} className="skills-group">
            <div className="skills-group__label">{category.toUpperCase()}</div>
            {items.map((sk) => (
              <SkillCard
                key={sk.id}
                skill={sk}
                onEdit={(skill) => setEditor({ kind: "edit", skill })}
              />
            ))}
          </div>
        ))}
        {grouped.length === 0 && (
          <div className="skills-empty">No skills match "{query}".</div>
        )}
      </div>
      <div className="skills-panel__footer">
        <button
          type="button"
          className="btn btn--ghost btn--small"
          title="Haal nieuwe en verbeterde ingebouwde skills op; eigen skills blijven staan"
          onClick={async () => {
            const ok = await confirm({
              title: "Ingebouwde skills bijwerken",
              message:
                "Overschrijf de ingebouwde skills met de nieuwste versie? Nieuwe skills komen erbij, verwijderde gaan weg. Je eigen skills blijven staan; eigen wijzigingen aan ingebouwde skills gaan verloren.",
              confirmLabel: "Bijwerken",
            });
            if (!ok) return;
            refreshDefaultSkills().catch((err) =>
              console.error("refresh default skills failed", err)
            );
          }}
        >
          Update built-ins
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={async () => {
            const ok = await confirm({
              title: "Reset skills",
              message:
                "Reset all skills to defaults? Your custom skills will be removed.",
              confirmLabel: "Reset",
              destructive: true,
            });
            if (!ok) return;
            resetSkillsToDefault().catch((err) =>
              console.error("reset skills failed", err)
            );
          }}
        >
          Reset to defaults
        </button>
      </div>
      {editor && <SkillEditor mode={editor} onClose={() => setEditor(null)} />}
    </aside>
  );
}
