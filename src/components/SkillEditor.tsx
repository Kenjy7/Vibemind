import { useEffect, useState } from "react";

import { useStore } from "../store";
import { useConfirm } from "./ConfirmModal";
import type { Skill } from "../types";

type Mode = { kind: "new" } | { kind: "edit"; skill: Skill };

interface Props {
  mode: Mode;
  onClose: () => void;
}

const KNOWN_CATEGORIES = [
  "Quality",
  "Workflow",
  "Frontend",
  "Backend",
  "Growth",
  "Custom",
];

export function SkillEditor({ mode, onClose }: Props) {
  const addSkill = useStore((s) => s.addSkill);
  const updateSkill = useStore((s) => s.updateSkill);
  const removeSkill = useStore((s) => s.removeSkill);
  const confirm = useConfirm();

  const initial =
    mode.kind === "edit"
      ? mode.skill
      : {
          name: "",
          description: "",
          body: "",
          category: "Custom",
          badge: "CUSTOM",
        };

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [body, setBody] = useState(initial.body);
  const [category, setCategory] = useState(initial.category);
  const [badge, setBadge] = useState(initial.badge ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const trimmedName = name.trim();
    const trimmedBody = body.trim();
    if (!trimmedName || !trimmedBody) return;
    const payload = {
      name: trimmedName,
      description: description.trim(),
      body: trimmedBody,
      category: category.trim() || "Custom",
      badge: badge.trim() || undefined,
    };
    setError(null);
    setSaving(true);
    try {
      if (mode.kind === "edit") {
        await updateSkill(mode.skill.id, payload);
      } else {
        await addSkill(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (mode.kind !== "edit" || saving) return;
    const ok = await confirm({
      title: "Delete skill",
      message: `Delete "${mode.skill.name}"? This cannot be undone.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setError(null);
    setSaving(true);
    try {
      await removeSkill(mode.skill.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  const canSave = name.trim().length > 0 && body.trim().length > 0 && !saving;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <div className="modal__header">
          <h2 className="modal__title">
            {mode.kind === "edit" ? "Edit skill" : "New skill"}
          </h2>
          <button
            type="button"
            className="modal__close"
            onClick={onClose}
            title="Close"
          >
            ×
          </button>
        </div>

        <div className="modal__body">
          <div className="field-row">
            <label className="field">
              <span className="field__label">Name</span>
              <input
                className="field__input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VibeMyThing"
                autoFocus
              />
            </label>
            <label className="field field--narrow">
              <span className="field__label">Badge</span>
              <input
                className="field__input"
                value={badge}
                onChange={(e) => setBadge(e.target.value.toUpperCase())}
                placeholder="OPTIONAL"
                maxLength={12}
              />
            </label>
          </div>

          <label className="field">
            <span className="field__label">Category</span>
            <input
              className="field__input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              list="skill-categories"
              placeholder="Quality, Workflow, Custom…"
            />
            <datalist id="skill-categories">
              {KNOWN_CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <label className="field">
            <span className="field__label">Description</span>
            <textarea
              className="field__input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="One-sentence summary shown on the card."
              rows={2}
            />
          </label>

          <label className="field">
            <span className="field__label">
              Body
              <span className="field__hint">
                Injected into the terminal when the card is dropped on a pane.
              </span>
            </span>
            <textarea
              className="field__input field__input--mono"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={`Act as a ...\n\n1. ...\n2. ...\n\nOutput format: ...\nDon't: ...`}
              rows={14}
            />
          </label>
        </div>

        {error && <div className="modal__error">Save failed: {error}</div>}
        <div className="modal__footer">
          {mode.kind === "edit" && (
            <button
              type="button"
              className="btn btn--danger"
              onClick={handleDelete}
              disabled={saving}
            >
              Delete
            </button>
          )}
          <div className="modal__footer-right">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={!canSave}
            >
              {saving
                ? "Saving…"
                : mode.kind === "edit"
                ? "Save changes"
                : "Create skill"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
