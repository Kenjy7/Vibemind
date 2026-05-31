import { useMemo, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";

import { useStore } from "../store";
import type { Task, TaskStatus } from "../types";
import { TaskEditor } from "./TaskEditor";

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "Todo" },
  { id: "doing", label: "Doing" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

interface CardProps {
  task: Task;
  onEdit: (task: Task) => void;
}

function TaskCard({ task, onEdit }: CardProps) {
  const panes = useStore((s) => s.panes);
  const assigned = task.assignedPaneId
    ? panes.find((p) => p.id === task.assignedPaneId)
    : undefined;

  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `task:${task.id}`,
      data: { kind: "task", task },
    });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`task-card ${isDragging ? "task-card--drag" : ""}`}
      {...listeners}
      {...attributes}
    >
      <div className="task-card__title">{task.title}</div>
      {task.body && (
        <div className="task-card__body">
          {task.body.length > 100 ? `${task.body.slice(0, 100)}…` : task.body}
        </div>
      )}
      <div className="task-card__footer" onPointerDown={stop} onMouseDown={stop}>
        {assigned && (
          <span className="task-card__pane" title="Assigned pane">
            ● {assigned.title}
          </span>
        )}
        <div className="task-card__spacer" />
        <button
          type="button"
          className="task-card__action"
          onClick={(e) => {
            stop(e);
            onEdit(task);
          }}
        >
          edit
        </button>
      </div>
    </div>
  );
}

interface ColumnProps {
  status: TaskStatus;
  label: string;
  tasks: Task[];
  onEdit: (task: Task) => void;
}

function Column({ status, label, tasks, onEdit }: ColumnProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: `task-col:${status}`,
    data: { kind: "task-col", status },
  });
  return (
    <div
      ref={setNodeRef}
      className={`task-col ${isOver ? "task-col--over" : ""}`}
    >
      <div className="task-col__header">
        <span className="task-col__label">{label}</span>
        <span className="task-col__count">{tasks.length}</span>
      </div>
      <div className="task-col__body">
        {tasks.map((t) => (
          <TaskCard key={t.id} task={t} onEdit={onEdit} />
        ))}
        {tasks.length === 0 && (
          <div className="task-col__empty">Drop or add a task</div>
        )}
      </div>
    </div>
  );
}

type EditorState = { kind: "new" } | { kind: "edit"; task: Task } | null;

export function TaskDrawer() {
  const open = useStore((s) => s.taskDrawerOpen);
  const setOpen = useStore((s) => s.setTaskDrawerOpen);
  const tasks = useStore((s) => s.tasks);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const refreshTasks = useStore((s) => s.refreshTasksFromDisk);
  const [editor, setEditor] = useState<EditorState>(null);
  const [refreshing, setRefreshing] = useState(false);

  const grouped = useMemo(() => {
    const filtered = activeWorkspaceId
      ? tasks.filter((t) => t.workspaceId === activeWorkspaceId)
      : [];
    const map: Record<TaskStatus, Task[]> = {
      todo: [],
      doing: [],
      review: [],
      done: [],
    };
    for (const t of filtered) map[t.status].push(t);
    // newest first within each column
    for (const key of Object.keys(map) as TaskStatus[]) {
      map[key].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return map;
  }, [tasks, activeWorkspaceId]);

  if (!open) return null;

  return (
    <div className="task-drawer">
      <div className="task-drawer__header">
        <span className="task-drawer__title">Tasks</span>
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={() => setEditor({ kind: "new" })}
          disabled={!activeWorkspaceId}
        >
          + New task
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--small"
          title="Reload tasks from disk (sync with MCP changes)"
          disabled={refreshing}
          onClick={async () => {
            setRefreshing(true);
            try {
              await refreshTasks();
            } finally {
              setRefreshing(false);
            }
          }}
        >
          {refreshing ? "…" : "↻"}
        </button>
        <div className="task-drawer__spacer" />
        <span className="task-drawer__hint">
          Drag a task onto a pane to assign it
        </span>
        <button
          type="button"
          className="modal__close"
          title="Close drawer"
          onClick={() => setOpen(false)}
        >
          ×
        </button>
      </div>
      <div className="task-drawer__body">
        {!activeWorkspaceId && (
          <div className="task-drawer__empty">
            Select a workspace to see its tasks.
          </div>
        )}
        {activeWorkspaceId &&
          COLUMNS.map((col) => (
            <Column
              key={col.id}
              status={col.id}
              label={col.label}
              tasks={grouped[col.id]}
              onEdit={(task) => setEditor({ kind: "edit", task })}
            />
          ))}
      </div>
      {editor && (
        <TaskEditor
          mode={editor.kind === "new" ? { kind: "new" } : { kind: "edit", task: editor.task }}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
