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
import type { Task, TaskStatus } from "../lib/types";
import { TaskEditor } from "./TaskEditor";

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "Todo" },
  { id: "doing", label: "Doing" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

interface KanbanProps {
  workspaceId: string;
}

type EditorState = { kind: "new" } | { kind: "edit"; task: Task } | null;

export function Kanban({ workspaceId }: KanbanProps) {
  const tasks = useTasksStore((s) => s.tasks);
  const updateTask = useTasksStore((s) => s.updateTask);
  const [editor, setEditor] = useState<EditorState>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } })
  );

  const grouped = useMemo(() => {
    const filtered = tasks.filter((t) => t.workspaceId === workspaceId);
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
  }, [tasks, workspaceId]);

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

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="grid h-full grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {COLUMNS.map((col) => (
          <Column
            key={col.id}
            status={col.id}
            label={col.label}
            tasks={grouped[col.id]}
            onEdit={(task) => setEditor({ kind: "edit", task })}
            onAdd={() => setEditor({ kind: "new" })}
          />
        ))}
      </div>
      {editor && (
        <TaskEditor
          mode={
            editor.kind === "new"
              ? { kind: "new", workspaceId }
              : { kind: "edit", task: editor.task }
          }
          onClose={() => setEditor(null)}
        />
      )}
    </DndContext>
  );
}

interface ColumnProps {
  status: TaskStatus;
  label: string;
  tasks: Task[];
  onEdit: (task: Task) => void;
  onAdd: () => void;
}

function Column({ status, label, tasks, onEdit, onAdd }: ColumnProps) {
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
        {status === "todo" && (
          <button
            type="button"
            onClick={onAdd}
            className="rounded-md px-2 py-1 text-[11px] text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-text)]"
          >
            + new
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2">
        {tasks.map((t) => (
          <TaskCard key={t.id} task={t} onEdit={onEdit} />
        ))}
        {tasks.length === 0 && (
          <div className="rounded-md border border-dashed border-[var(--color-line-soft)] p-3 text-center text-[11px] text-[var(--color-text-muted)]">
            Drop or add a task
          </div>
        )}
      </div>
    </div>
  );
}

interface TaskCardProps {
  task: Task;
  onEdit: (task: Task) => void;
}

function TaskCard({ task, onEdit }: TaskCardProps) {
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
      <div className="mt-2 flex items-center">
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
