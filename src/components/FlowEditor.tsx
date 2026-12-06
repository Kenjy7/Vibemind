import { useEffect, useState } from "react";
import { nanoid } from "nanoid";

import { useStore } from "../store";
import { FLOW_STEP_LABELS } from "../lib/flows";
import type { Flow, FlowStep, FlowStepKind } from "../types";

// Stappen bekijken en aanpassen. Ingebouwde flows zijn alleen-lezen: een
// FLOWS_VERSION-bump overschrijft ze, dus edits zouden stil verdwijnen. Wie er
// eigen stappen in wil, dupliceert hem.

interface Props {
  /** null = nieuwe flow. */
  flow: Flow | null;
  onClose: () => void;
}

const KINDS: FlowStepKind[] = ["skill", "prompt", "check", "gate"];

export function FlowEditor({ flow, onClose }: Props) {
  const addFlow = useStore((s) => s.addFlow);
  const updateFlow = useStore((s) => s.updateFlow);
  const skills = useStore((s) => s.skills);
  const workspaces = useStore((s) => s.workspaces);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);

  const readOnly = flow?.builtin ?? false;
  const [name, setName] = useState(flow?.name ?? "");
  const [description, setDescription] = useState(flow?.description ?? "");
  const [badge, setBadge] = useState(flow?.badge ?? "");
  const [steps, setSteps] = useState<FlowStep[]>(flow?.steps ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Checks komen van de actieve workspace — een check-stap verwijst ernaar.
  const checks =
    workspaces.find((w) => w.id === activeWorkspaceId)?.checks ?? [];

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function patchStep(id: string, patch: Partial<FlowStep>) {
    setSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch, id: s.id } : s))
    );
  }

  function addStep() {
    setSteps((prev) => [
      ...prev,
      {
        id: nanoid(6),
        kind: "skill",
        label: "New step",
        target: "same",
      },
    ]);
  }

  function move(index: number, delta: number) {
    setSteps((prev) => {
      const next = [...prev];
      const to = index + delta;
      if (to < 0 || to >= next.length) return prev;
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving || readOnly) return;
    if (!name.trim()) {
      setError("Give the flow a name.");
      return;
    }
    if (steps.length === 0) {
      setError("A flow without steps does nothing.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        badge: badge.trim() || undefined,
        steps,
      };
      if (flow) {
        await updateFlow(flow.id, payload);
      } else {
        await addFlow(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  /** Maak een aanpasbare kopie van een ingebouwde flow. */
  async function duplicate() {
    setSaving(true);
    try {
      await addFlow({
        name: `${name} (copy)`,
        description,
        badge: badge || undefined,
        steps: steps.map((s) => ({ ...s, id: nanoid(6) })),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal modal--flow"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <div className="modal__header">
          <h2 className="modal__title">
            {flow ? (readOnly ? `${flow.name} (built-in)` : "Edit flow") : "New flow"}
          </h2>
          <button type="button" className="modal__close" onClick={onClose} title="Close">
            ×
          </button>
        </div>

        <div className="modal__body">
          {readOnly && (
            <p className="field__hint">
              Built-in flows are overwritten on update, so they are read-only. Duplicate it to set your own steps.
            </p>
          )}

          <div className="field-row">
            <label className="field">
              <span className="field__label">Name</span>
              <input
                className="field__input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My pipeline"
                disabled={readOnly}
                autoFocus
              />
            </label>
            <label className="field field--narrow">
              <span className="field__label">Badge</span>
              <input
                className="field__input"
                value={badge}
                onChange={(e) => setBadge(e.target.value.toUpperCase())}
                maxLength={12}
                disabled={readOnly}
              />
            </label>
          </div>

          <label className="field">
            <span className="field__label">When to use</span>
            <input
              className="field__input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Trigger when…"
              disabled={readOnly}
            />
          </label>

          <div className="field">
            <span className="field__label">
              Steps ({steps.length})
              {!readOnly && (
                <button
                  type="button"
                  className="skills-group__add"
                  title="Add step"
                  onClick={addStep}
                >
                  +
                </button>
              )}
            </span>
            <div className="flow-steps">
              {steps.map((s, i) => (
                <div key={s.id} className="flow-step">
                  <span className="flow-step__num">{i + 1}</span>
                  <select
                    className="field__input field__input--tiny"
                    value={s.kind}
                    disabled={readOnly}
                    onChange={(e) =>
                      patchStep(s.id, { kind: e.target.value as FlowStepKind })
                    }
                  >
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {FLOW_STEP_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  <input
                    className="field__input field__input--small"
                    value={s.label}
                    placeholder="Label"
                    disabled={readOnly}
                    onChange={(e) => patchStep(s.id, { label: e.target.value })}
                  />
                  {s.kind === "skill" && (
                    <select
                      className="field__input field__input--small"
                      value={s.ref ?? ""}
                      disabled={readOnly}
                      onChange={(e) => patchStep(s.id, { ref: e.target.value })}
                    >
                      <option value="">— pick a skill —</option>
                      {skills.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {s.kind === "check" && (
                    <select
                      className="field__input field__input--small"
                      value={s.checkId ?? ""}
                      disabled={readOnly}
                      onChange={(e) => patchStep(s.id, { checkId: e.target.value })}
                    >
                      <option value="">all enabled checks</option>
                      {checks.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {s.kind === "prompt" && (
                    <textarea
                      className="field__input field__input--small"
                      rows={2}
                      value={s.prompt ?? ""}
                      placeholder="Prompt (in English, the agent reads this)"
                      disabled={readOnly}
                      onChange={(e) => patchStep(s.id, { prompt: e.target.value })}
                    />
                  )}
                  {s.kind === "check" && (
                    <label className="flow-step__toggle" title="Only continue when green">
                      <input
                        type="checkbox"
                        checked={s.requirePass ?? false}
                        disabled={readOnly}
                        onChange={(e) =>
                          patchStep(s.id, { requirePass: e.target.checked })
                        }
                      />
                      must be green
                    </label>
                  )}
                  {s.kind !== "gate" && s.kind !== "check" && (
                    <label className="flow-step__toggle" title="Run in a fresh pane">
                      <input
                        type="checkbox"
                        checked={s.target === "new"}
                        disabled={readOnly}
                        onChange={(e) =>
                          patchStep(s.id, {
                            target: e.target.checked ? "new" : "same",
                          })
                        }
                      />
                      new pane
                    </label>
                  )}
                  {!readOnly && (
                    <div className="flow-step__btns">
                      <button
                        type="button"
                        className="skill__action"
                        title="Move up"
                        onClick={() => move(i, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="skill__action"
                        title="Move down"
                        onClick={() => move(i, 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="skill__action skill__action--danger"
                        title="Remove step"
                        onClick={() =>
                          setSteps((prev) => prev.filter((x) => x.id !== s.id))
                        }
                      >
                        ×
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {steps.length === 0 && (
                <p className="field__hint">No steps yet.</p>
              )}
            </div>
          </div>

          {error && <p className="field__error">{error}</p>}
        </div>

        <div className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Close
          </button>
          {readOnly ? (
            <button
              type="button"
              className="btn btn--cta"
              disabled={saving}
              onClick={() => void duplicate()}
            >
              Duplicate to edit
            </button>
          ) : (
            <button type="submit" className="btn btn--cta" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
