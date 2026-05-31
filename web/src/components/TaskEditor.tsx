import { useEffect, useState } from "react";

import { useTasksStore } from "../store/tasks";
import type { Task } from "../lib/types";

type Mode =
  | { kind: "new"; workspaceId: string }
  | { kind: "edit"; task: Task };

interface Props {
  mode: Mode;
  onClose: () => void;
}

export function TaskEditor({ mode, onClose }: Props) {
  const createTask = useTasksStore((s) => s.createTask);
  const updateTask = useTasksStore((s) => s.updateTask);
  const deleteTask = useTasksStore((s) => s.deleteTask);

  const initial =
    mode.kind === "edit" ? mode.task : { title: "", body: "" };

  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const t = title.trim();
    if (!t) return;
    setSaving(true);
    setError(null);
    try {
      if (mode.kind === "edit") {
        await updateTask(mode.task.id, { title: t, body: body.trim() });
      } else {
        await createTask(mode.workspaceId, t, body.trim());
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (mode.kind !== "edit" || saving) return;
    if (!confirm(`Delete "${mode.task.title}"?`)) return;
    setSaving(true);
    try {
      await deleteTask(mode.task.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  const canSave = title.trim().length > 0 && !saving;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="flex w-full max-w-[640px] flex-col overflow-hidden rounded-xl border border-[var(--color-line)] bg-[var(--color-bg-elev)] shadow-2xl"
      >
        <div className="flex items-center border-b border-[var(--color-line-soft)] px-4 py-3">
          <h2 className="m-0 text-sm font-semibold">
            {mode.kind === "edit" ? "Edit task" : "New task"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto h-7 w-7 rounded-md text-lg text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-text)]"
          >
            ×
          </button>
        </div>
        <div className="flex flex-col gap-3 p-4">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-[var(--color-text-dim)]">
              Title
            </span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Refactor auth module"
              autoFocus
              className="rounded-md border border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-[var(--color-text-dim)]">
              Body
            </span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={10}
              placeholder="What should be done..."
              className="resize-y rounded-md border border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2 font-mono text-xs leading-relaxed outline-none focus:border-[var(--color-accent)]"
            />
          </label>
        </div>
        {error && (
          <div className="border-t border-[var(--color-line-soft)] px-4 py-3 text-xs text-[#fca5a5]">
            {error}
          </div>
        )}
        <div className="flex items-center gap-2 border-t border-[var(--color-line-soft)] px-4 py-3">
          {mode.kind === "edit" && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="rounded-md border border-[var(--color-line)] px-3 py-1.5 text-xs text-[#fca5a5] hover:bg-[var(--color-danger)]/10 disabled:opacity-50"
            >
              Delete
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-md border border-[var(--color-line)] px-3 py-1.5 text-xs hover:bg-white/5 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-[#0a0e14] transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Saving…"
                : mode.kind === "edit"
                ? "Save"
                : "Create"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
