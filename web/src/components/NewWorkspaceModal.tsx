import { useEffect, useState } from "react";

import { useAuthStore } from "../store/auth";
import { useTasksStore } from "../store/tasks";

const COLORS = [
  "#60a5fa",
  "#34d399",
  "#a78bfa",
  "#f59e0b",
  "#f472b6",
  "#22d3ee",
  "#fb7185",
];

interface Props {
  onClose: () => void;
  onCreated?: (workspaceId: string) => void;
}

export function NewWorkspaceModal({ onClose, onCreated }: Props) {
  const teamId = useAuthStore((s) => s.currentTeamId);
  const createWorkspace = useTasksStore((s) => s.createWorkspace);

  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]);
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
    if (saving || !teamId) return;
    const t = name.trim();
    if (!t) return;
    setSaving(true);
    setError(null);
    try {
      const ws = await createWorkspace(teamId, t, color);
      if (ws) {
        onCreated?.(ws.id);
        onClose();
      } else {
        setError("Aanmaken mislukt — probeer opnieuw");
        setSaving(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="flex w-full max-w-[440px] flex-col overflow-hidden rounded-xl border border-[var(--color-line)] bg-[var(--color-bg-elev)] shadow-2xl"
      >
        <div className="flex items-center border-b border-[var(--color-line-soft)] px-4 py-3">
          <h2 className="m-0 text-sm font-semibold">New workspace</h2>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto h-7 w-7 rounded-md text-lg text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-text)]"
          >
            ×
          </button>
        </div>
        <div className="flex flex-col gap-4 p-4">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-[var(--color-text-dim)]">
              Name
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="bv. syndicus, beheerly, project-alpha"
              autoFocus
              className="rounded-md border border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
            />
          </label>
          <div className="flex flex-col gap-2">
            <span className="text-[11px] uppercase tracking-wider text-[var(--color-text-dim)]">
              Color
            </span>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-8 w-8 rounded-full border-2 transition ${
                    color === c ? "border-white" : "border-transparent"
                  }`}
                  style={{ background: c }}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">
            Een workspace is een project of klant — taken worden hieronder
            georganiseerd. Op desktop koppel je later een lokale folder zodat
            Claude-panes daarin kunnen draaien.
          </p>
        </div>
        {error && (
          <div className="border-t border-[var(--color-line-soft)] px-4 py-3 text-xs text-[#fca5a5]">
            {error}
          </div>
        )}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-line-soft)] px-4 py-3">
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
            disabled={!name.trim() || saving || !teamId}
            className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-xs font-medium text-[#0a0e14] transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Creating…" : "Create workspace"}
          </button>
        </div>
      </form>
    </div>
  );
}
