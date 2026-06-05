import { useEffect, useMemo, useState } from "react";

import { useStore } from "../store";
import { useConfirm } from "./ConfirmModal";
import type { Task, TaskStatus } from "../types";

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "Todo" },
  { value: "doing", label: "Doing" },
  { value: "review", label: "Review" },
  { value: "done", label: "Done" },
];

type Mode = { kind: "new"; status?: TaskStatus } | { kind: "edit"; task: Task };

interface Props {
  mode: Mode;
  onClose: () => void;
}

export function TaskEditor({ mode, onClose }: Props) {
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const addTask = useStore((s) => s.addTask);
  const updateTask = useStore((s) => s.updateTask);
  const removeTask = useStore((s) => s.removeTask);
  // Select the stable array reference and filter in a memo. Filtering INSIDE
  // the selector would return a new array each render → infinite re-render loop.
  const allMembers = useStore((s) => s.members);
  const members = useMemo(
    () => allMembers.filter((m) => m.workspaceId === activeWorkspaceId),
    [allMembers, activeWorkspaceId]
  );
  const confirm = useConfirm();

  const initial =
    mode.kind === "edit"
      ? mode.task
      : {
          title: "",
          body: "",
          assigneeId: null as string | null,
          status: (mode.status ?? "todo") as TaskStatus,
        };

  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [assigneeId, setAssigneeId] = useState<string | null>(
    initial.assigneeId ?? null
  );
  const [status, setStatus] = useState<TaskStatus>(initial.status ?? "todo");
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
    const t = title.trim();
    const b = body.trim();
    if (!t) return;
    setError(null);
    setSaving(true);
    try {
      if (mode.kind === "edit") {
        await updateTask(mode.task.id, { title: t, body: b, assigneeId, status });
      } else {
        if (!activeWorkspaceId) {
          setError("No active workspace");
          setSaving(false);
          return;
        }
        const created = await addTask(activeWorkspaceId, t, b);
        const patch: Partial<Task> = {};
        if (assigneeId) patch.assigneeId = assigneeId;
        if (status !== "todo") patch.status = status;
        if (Object.keys(patch).length > 0) await updateTask(created.id, patch);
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
      title: "Delete task",
      message: `Delete "${mode.task.title}"? This cannot be undone.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setError(null);
    setSaving(true);
    try {
      await removeTask(mode.task.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  const canSave = title.trim().length > 0 && !saving;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <div className="modal__header">
          <h2 className="modal__title">
            {mode.kind === "edit" ? "Edit task" : "New task"}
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
          <label className="field">
            <span className="field__label">Title</span>
            <input
              className="field__input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Refactor auth module"
              autoFocus
            />
          </label>

          <label className="field">
            <span className="field__label">
              Body
              <span className="field__hint">
                Injected into the pane when this task is dropped on it.
              </span>
            </span>
            <textarea
              className="field__input field__input--mono"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={`Describe what Claude should do...`}
              rows={12}
            />
          </label>

          <label className="field">
            <span className="field__label">
              Toegewezen aan
              <span className="field__hint">
                Wie is verantwoordelijk voor deze taak.
              </span>
            </span>
            <select
              className="field__input"
              value={assigneeId ?? ""}
              onChange={(e) => setAssigneeId(e.target.value || null)}
            >
              <option value="">— Niemand —</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            {members.length === 0 && (
              <span className="field__hint">
                Nog geen mensen. Voeg ze toe in de Mensen-balk.
              </span>
            )}
          </label>

          <label className="field">
            <span className="field__label">Status</span>
            <select
              className="field__input"
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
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
                : "Create task"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
