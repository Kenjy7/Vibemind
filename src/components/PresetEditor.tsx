import { useEffect, useState } from "react";

import { useStore } from "../store";
import { useConfirm } from "./ConfirmModal";
import type { PanePreset } from "../types";

interface Props {
  onClose: () => void;
}

const COLORS = [
  "#34d399",
  "#60a5fa",
  "#a78bfa",
  "#f59e0b",
  "#f472b6",
  "#22d3ee",
  "#fb7185",
];

type EditState =
  | { kind: "list" }
  | { kind: "new" }
  | { kind: "edit"; preset: PanePreset };

export function PresetEditor({ onClose }: Props) {
  const presets = useStore((s) => s.presets);
  const addPreset = useStore((s) => s.addPreset);
  const updatePreset = useStore((s) => s.updatePreset);
  const removePreset = useStore((s) => s.removePreset);
  const confirm = useConfirm();

  const [view, setView] = useState<EditState>({ kind: "list" });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && view.kind === "list") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, view]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal--preset"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal__header">
          <h2 className="modal__title">
            {view.kind === "list"
              ? "Pane presets"
              : view.kind === "new"
              ? "New preset"
              : "Edit preset"}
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

        {view.kind === "list" ? (
          <ListView
            presets={presets}
            onNew={() => setView({ kind: "new" })}
            onEdit={(preset) => setView({ kind: "edit", preset })}
            onRemove={async (preset) => {
              const ok = await confirm({
                title: "Delete preset",
                message: `Delete "${preset.label}"?`,
                confirmLabel: "Delete",
                destructive: true,
              });
              if (ok) await removePreset(preset.id);
            }}
          />
        ) : (
          <PresetForm
            initial={view.kind === "edit" ? view.preset : null}
            onSave={async (data) => {
              if (view.kind === "edit") {
                await updatePreset(view.preset.id, data);
              } else {
                await addPreset(data);
              }
              setView({ kind: "list" });
            }}
            onCancel={() => setView({ kind: "list" })}
          />
        )}
      </div>
    </div>
  );
}

interface ListViewProps {
  presets: PanePreset[];
  onNew: () => void;
  onEdit: (preset: PanePreset) => void;
  onRemove: (preset: PanePreset) => void;
}

function ListView({ presets, onNew, onEdit, onRemove }: ListViewProps) {
  return (
    <>
      <div className="modal__body preset-list">
        {presets.length === 0 && (
          <div className="preset-list__empty">
            Geen presets. Klik <strong>+ New preset</strong>.
          </div>
        )}
        {presets.map((p) => (
          <div key={p.id} className="preset-row">
            <span
              className="preset-row__dot"
              style={{ background: p.color }}
            />
            <div className="preset-row__main">
              <div className="preset-row__label">{p.label}</div>
              <div className="preset-row__cmd">{p.command || "shell"}</div>
              {p.description && (
                <div className="preset-row__desc">{p.description}</div>
              )}
            </div>
            <button
              type="button"
              className="preset-row__action"
              onClick={() => onEdit(p)}
            >
              edit
            </button>
            <button
              type="button"
              className="preset-row__action preset-row__action--danger"
              onClick={() => onRemove(p)}
            >
              delete
            </button>
          </div>
        ))}
      </div>
      <div className="modal__footer">
        <div className="modal__footer-right">
          <button
            type="button"
            className="btn btn--primary"
            onClick={onNew}
          >
            + New preset
          </button>
        </div>
      </div>
    </>
  );
}

interface PresetFormProps {
  initial: PanePreset | null;
  onSave: (data: Omit<PanePreset, "id">) => Promise<void>;
  onCancel: () => void;
}

function PresetForm({ initial, onSave, onCancel }: PresetFormProps) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [command, setCommand] = useState(initial?.command ?? "");
  const [color, setColor] = useState(initial?.color ?? COLORS[0]);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const l = label.trim();
    if (!l) return;
    setSaving(true);
    try {
      await onSave({
        label: l,
        command: command.trim(),
        color,
        description: description.trim() || undefined,
      });
    } catch (err) {
      console.error("save preset failed", err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="modal__body">
        <label className="field">
          <span className="field__label">Label</span>
          <input
            className="field__input"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Aider · GPT-4o"
            autoFocus
          />
        </label>
        <label className="field">
          <span className="field__label">
            Command
            <span className="field__hint">
              Wordt in zsh-shell uitgevoerd. Leeg = plain shell.
            </span>
          </span>
          <input
            className="field__input field__input--mono"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="aider --model gpt-4o"
          />
        </label>
        <label className="field">
          <span className="field__label">Description (optional)</span>
          <input
            className="field__input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="bv. 'OpenAI key nodig in env'"
          />
        </label>
        <div className="field">
          <span className="field__label">Color</span>
          <div className="preset-colors">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`preset-color ${
                  color === c ? "preset-color--active" : ""
                }`}
                style={{ background: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="modal__footer">
        <div className="modal__footer-right">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={!label.trim() || saving}
          >
            {saving ? "Saving…" : initial ? "Save" : "Create"}
          </button>
        </div>
      </div>
    </form>
  );
}
