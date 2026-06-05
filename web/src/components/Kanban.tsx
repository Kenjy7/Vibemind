import { useMemo, useState } from "react";
import {
  DndContext,
  MouseSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";

import { useTasksStore } from "../store/tasks";
import type { Member, Task, TaskStatus } from "../lib/types";
import { TaskEditor } from "./TaskEditor";

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "Todo" },
  { id: "doing", label: "Doing" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface KanbanProps {
  workspaceId: string;
}

type EditorState =
  | { kind: "new"; status?: TaskStatus }
  | { kind: "edit"; task: Task }
  | null;

export function Kanban({ workspaceId }: KanbanProps) {
  const tasks = useTasksStore((s) => s.tasks);
  const allMembers = useTasksStore((s) => s.members);
  const updateTask = useTasksStore((s) => s.updateTask);
  const createMember = useTasksStore((s) => s.createMember);
  const deleteMember = useTasksStore((s) => s.deleteMember);

  const [editor, setEditor] = useState<EditorState>(null);
  const [filterMemberId, setFilterMemberId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");

  const members = useMemo(
    () => allMembers.filter((m) => m.workspaceId === workspaceId),
    [allMembers, workspaceId]
  );

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } })
  );

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      if (t.workspaceId !== workspaceId || !t.assigneeId) continue;
      map.set(t.assigneeId, (map.get(t.assigneeId) ?? 0) + 1);
    }
    return map;
  }, [tasks, workspaceId]);

  const grouped = useMemo(() => {
    const filtered = tasks.filter(
      (t) =>
        t.workspaceId === workspaceId &&
        (!filterMemberId || t.assigneeId === filterMemberId)
    );
    const map: Record<TaskStatus, Task[]> = {
      todo: [],
      doing: [],
      review: [],
      done: [],
    };
    for (const t of filtered) map[t.status].push(t);
    for (const key of Object.keys(map) as TaskStatus[]) {
      map[key].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return map;
  }, [tasks, workspaceId, filterMemberId]);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    if (!overId.startsWith("col:")) return;
    const status = overId.slice("col:".length) as TaskStatus;
    const taskId = String(active.id).slice("task:".length);
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === status) return;
    updateTask(taskId, { status }).catch(() => undefined);
  }

  function commitNewMember() {
    const name = newName.trim();
    if (name) createMember(workspaceId, name).catch(() => undefined);
    setNewName("");
    setAdding(false);
  }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="flex h-full min-h-0 flex-col">
        {/* People bar */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--color-line-soft)] px-4 py-2">
          <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-dim)]">
            Mensen
          </span>
          {members.length === 0 && (
            <span className="text-[11px] text-[var(--color-text-muted)]">
              Voeg mensen toe en wijs ze taken toe
            </span>
          )}
          {members.map((m) => {
            const active = filterMemberId === m.id;
            return (
              <span
                key={m.id}
                className={`flex items-center overflow-hidden rounded-full border ${
                  active
                    ? "border-[var(--color-accent)] ring-1 ring-[var(--color-accent)]"
                    : "border-[var(--color-line)]"
                } bg-[var(--color-bg-elev-2)]`}
              >
                <button
                  type="button"
                  title={
                    active ? "Toon alle taken" : `Toon alleen taken van ${m.name}`
                  }
                  onClick={() => setFilterMemberId(active ? null : m.id)}
                  className="flex items-center gap-1.5 py-1 pl-1.5 pr-1 text-[11px] hover:bg-white/5"
                >
                  <Avatar member={m} />
                  {m.name}
                  <span className="min-w-[15px] rounded-full bg-[var(--color-bg)] px-1 text-center text-[9px] font-semibold text-[var(--color-text-dim)]">
                    {counts.get(m.id) ?? 0}
                  </span>
                </button>
                <button
                  type="button"
                  title={`Verwijder ${m.name}`}
                  onClick={() => {
                    if (filterMemberId === m.id) setFilterMemberId(null);
                    deleteMember(m.id).catch(() => undefined);
                  }}
                  className="self-stretch border-l border-[var(--color-line)] px-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-danger)]/10 hover:text-[#fca5a5]"
                >
                  ×
                </button>
              </span>
            );
          })}
          {adding ? (
            <input
              value={newName}
              autoFocus
              placeholder="Naam…"
              onChange={(e) => setNewName(e.target.value)}
              onBlur={commitNewMember}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitNewMember();
                if (e.key === "Escape") {
                  setNewName("");
                  setAdding(false);
                }
              }}
              className="w-28 rounded-full border border-[var(--color-accent)] bg-[var(--color-bg-elev-2)] px-2.5 py-1 text-[11px] outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="rounded-full border border-[var(--color-line)] px-2.5 py-1 text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            >
              + Persoon
            </button>
          )}
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {COLUMNS.map((col) => (
            <Column
              key={col.id}
              status={col.id}
              label={col.label}
              tasks={grouped[col.id]}
              members={members}
              onEdit={(task) => setEditor({ kind: "edit", task })}
              onAdd={(status) => setEditor({ kind: "new", status })}
            />
          ))}
        </div>
      </div>
      {editor && (
        <TaskEditor
          mode={
            editor.kind === "new"
              ? { kind: "new", workspaceId, status: editor.status }
              : { kind: "edit", task: editor.task }
          }
          members={members}
          onClose={() => setEditor(null)}
        />
      )}
    </DndContext>
  );
}

function Avatar({ member }: { member: Member }) {
  return (
    <span
      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-bold text-[#062018]"
      style={{ background: member.color }}
    >
      {initials(member.name)}
    </span>
  );
}

interface ColumnProps {
  status: TaskStatus;
  label: string;
  tasks: Task[];
  members: Member[];
  onEdit: (task: Task) => void;
  onAdd: (status: TaskStatus) => void;
}

function Column({ status, label, tasks, members, onEdit, onAdd }: ColumnProps) {
  const { isOver, setNodeRef } = useDroppable({ id: `col:${status}` });
  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-0 flex-col overflow-hidden rounded-lg border bg-[var(--color-bg)] transition ${
        isOver
          ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)]"
          : "border-[var(--color-line-soft)]"
      }`}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-[var(--color-line-soft)] px-3 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-dim)]">
          {label}
        </span>
        <span className="rounded-full bg-[var(--color-bg-elev-2)] px-2 text-[11px] text-[var(--color-text-muted)]">
          {tasks.length}
        </span>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => onAdd(status)}
          title={`Nieuwe taak in ${label}`}
          className="flex h-5 w-5 items-center justify-center rounded-md border border-[var(--color-line)] text-[var(--color-text-dim)] hover:border-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] hover:text-[var(--color-accent)]"
        >
          +
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2">
        {tasks.map((t) => (
          <TaskCard key={t.id} task={t} members={members} onEdit={onEdit} />
        ))}
        {tasks.length === 0 && (
          <button
            type="button"
            onClick={() => onAdd(status)}
            className="rounded-md border border-dashed border-[var(--color-line-soft)] p-3 text-center text-[11px] text-[var(--color-text-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
          >
            + Taak toevoegen
          </button>
        )}
      </div>
    </div>
  );
}

interface TaskCardProps {
  task: Task;
  members: Member[];
  onEdit: (task: Task) => void;
}

function TaskCard({ task, members, onEdit }: TaskCardProps) {
  const assignee = task.assigneeId
    ? members.find((m) => m.id === task.assigneeId)
    : undefined;
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: `task:${task.id}` });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`select-none cursor-grab rounded-md border bg-[var(--color-bg-elev)] p-2.5 transition active:cursor-grabbing ${
        isDragging
          ? "border-[var(--color-accent)] opacity-60"
          : "border-[var(--color-line)] hover:border-[var(--color-accent)]"
      }`}
      {...listeners}
      {...attributes}
    >
      <div className="text-[12px] font-medium leading-tight text-[var(--color-text)]">
        {task.title}
      </div>
      {task.body && (
        <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
          {task.body}
        </div>
      )}
      <div className="mt-2 flex items-center gap-1.5">
        {assignee && (
          <span className="flex items-center gap-1 text-[10px] text-[var(--color-text-dim)]">
            <Avatar member={assignee} />
            {assignee.name}
          </span>
        )}
        <div className="flex-1" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(task);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-accent)]"
        >
          edit
        </button>
      </div>
    </div>
  );
}
