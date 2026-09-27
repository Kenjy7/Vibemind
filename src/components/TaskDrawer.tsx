import { useMemo, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";

import { useStore } from "../store";
import { useRunsStore } from "../store/runs";
import type { Member, Task, TaskStatus } from "../types";
import { TaskEditor } from "./TaskEditor";
import { RunsTab } from "./RunsTab";
import { DiffTab } from "./DiffTab";

// De lade is niet meer alleen taken: Runs en Wijzigingen delen dezelfde
// segmented toggle in de header, zodat er geen vierde paneel om schermruimte
// hoeft te vechten en Cmd+J blijft kloppen.
type DrawerView = "board" | "people" | "runs" | "diff";

const TITLES: Record<DrawerView, string> = {
  board: "Taken",
  people: "Taken",
  runs: "Runs",
  diff: "Wijzigingen",
};

const HINTS: Record<DrawerView, string> = {
  board: "Sleep een taak op een pane om hem toe te wijzen",
  people: "Klik een taak om toe te wijzen of te bewerken",
  runs: "Elke geïnjecteerde prompt, met uitvoer en terugdraaipunt",
  diff: "Wat de agent veranderde sinds deze run begon",
};

/** Tonen we de taken-UI (board of per persoon) of een van de nieuwe tabs? */
function isTaskView(view: DrawerView): boolean {
  return view === "board" || view === "people";
}

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "Todo" },
  { id: "doing", label: "Doing" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

// CSS-variabelen zodat de kleuren op lichte thema's automatisch donkerder
// worden (felle tinten als tekst zijn daar onleesbaar).
const STATUS_META: Record<TaskStatus, { label: string; color: string }> = {
  todo: { label: "Todo", color: "var(--status-todo)" },
  doing: { label: "Doing", color: "var(--status-doing)" },
  review: { label: "Review", color: "var(--status-review)" },
  done: { label: "Done", color: "var(--status-done)" },
};

interface CardProps {
  task: Task;
  onEdit: (task: Task) => void;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function TaskCard({ task, onEdit }: CardProps) {
  const panes = useStore((s) => s.panes);
  const members = useStore((s) => s.members);
  const assigned = task.assignedPaneId
    ? panes.find((p) => p.id === task.assignedPaneId)
    : undefined;
  const assignee = task.assigneeId
    ? members.find((m) => m.id === task.assigneeId)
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
        {assignee && (
          <span
            className="task-card__assignee"
            title={`Toegewezen aan ${assignee.name}`}
          >
            <span
              className="avatar"
              style={{ background: assignee.color }}
            >
              {initials(assignee.name)}
            </span>
            {assignee.name}
          </span>
        )}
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
  onAdd: (status: TaskStatus) => void;
}

function Column({ status, label, tasks, onEdit, onAdd }: ColumnProps) {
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
        <button
          type="button"
          className="task-col__add"
          title={`Nieuwe taak in ${label}`}
          onClick={() => onAdd(status)}
        >
          +
        </button>
      </div>
      <div className="task-col__body">
        {tasks.map((t) => (
          <TaskCard key={t.id} task={t} onEdit={onEdit} />
        ))}
        {tasks.length === 0 && (
          <button
            type="button"
            className="task-col__empty task-col__empty--add"
            onClick={() => onAdd(status)}
          >
            + Taak toevoegen
          </button>
        )}
      </div>
    </div>
  );
}

interface PersonGroupProps {
  // Member, or null for the "unassigned" bucket.
  member: Member | null;
  tasks: Task[];
  onEdit: (task: Task) => void;
}

function PersonGroup({ member, tasks, onEdit }: PersonGroupProps) {
  // Open tasks (everything not done) come first, newest first within a status.
  const order: TaskStatus[] = ["doing", "review", "todo", "done"];
  const sorted = [...tasks].sort(
    (a, b) =>
      order.indexOf(a.status) - order.indexOf(b.status) ||
      b.updatedAt - a.updatedAt
  );
  const openCount = tasks.filter((t) => t.status !== "done").length;

  return (
    <div className="person-group">
      <div className="person-group__header">
        {member ? (
          <span
            className="avatar avatar--lg"
            style={{ background: member.color }}
          >
            {initials(member.name)}
          </span>
        ) : (
          <span className="avatar avatar--lg avatar--none">?</span>
        )}
        <span className="person-group__name">
          {member ? member.name : "Niet toegewezen"}
        </span>
        <span className="person-group__meta">
          {openCount} open · {tasks.length} totaal
        </span>
      </div>
      <div className="person-group__tasks">
        {sorted.map((t) => (
          <button
            key={t.id}
            type="button"
            className="task-row"
            onClick={() => onEdit(t)}
            title="Bewerk taak"
          >
            <span
              className="task-row__dot"
              style={{ background: STATUS_META[t.status].color }}
            />
            <span className="task-row__title">{t.title}</span>
            <span
              className="task-row__status"
              style={{ color: STATUS_META[t.status].color }}
            >
              {STATUS_META[t.status].label}
            </span>
          </button>
        ))}
        {tasks.length === 0 && (
          <div className="person-group__empty">Geen taken</div>
        )}
      </div>
    </div>
  );
}

type EditorState =
  | { kind: "new"; status?: TaskStatus }
  | { kind: "edit"; task: Task }
  | null;

export function TaskDrawer() {
  const open = useStore((s) => s.taskDrawerOpen);
  const setOpen = useStore((s) => s.setTaskDrawerOpen);
  const tasks = useStore((s) => s.tasks);
  const allMembers = useStore((s) => s.members);
  const addMember = useStore((s) => s.addMember);
  const removeMember = useStore((s) => s.removeMember);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const refreshTasks = useStore((s) => s.refreshTasksFromDisk);
  const [editor, setEditor] = useState<EditorState>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filterMemberId, setFilterMemberId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [view, setView] = useState<DrawerView>("board");
  const [diffRunId, setDiffRunId] = useState<string | null>(null);
  const detailRunId = useRunsStore((s) => s.detailRunId);

  // Only the active workspace's team is shown — members are per-workspace.
  const members = useMemo(
    () =>
      activeWorkspaceId
        ? allMembers.filter((m) => m.workspaceId === activeWorkspaceId)
        : [],
    [allMembers, activeWorkspaceId]
  );

  // Count tasks per member in the active workspace (for the people bar badges).
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      if (activeWorkspaceId && t.workspaceId !== activeWorkspaceId) continue;
      if (!t.assigneeId) continue;
      map.set(t.assigneeId, (map.get(t.assigneeId) ?? 0) + 1);
    }
    return map;
  }, [tasks, activeWorkspaceId]);

  const grouped = useMemo(() => {
    const filtered = activeWorkspaceId
      ? tasks.filter(
          (t) =>
            t.workspaceId === activeWorkspaceId &&
            (!filterMemberId || t.assigneeId === filterMemberId)
        )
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
  }, [tasks, activeWorkspaceId, filterMemberId]);

  // "Wie doet wat": every workspace task bucketed by assignee, plus an
  // unassigned group. Members with no tasks still show (so you can see who's
  // free); the unassigned bucket only shows when it has tasks.
  const byPerson = useMemo(() => {
    const wsTasks = activeWorkspaceId
      ? tasks.filter((t) => t.workspaceId === activeWorkspaceId)
      : [];
    const groups = members.map((m) => ({
      member: m as Member | null,
      tasks: wsTasks.filter((t) => t.assigneeId === m.id),
    }));
    const unassigned = wsTasks.filter(
      (t) => !t.assigneeId || !members.some((m) => m.id === t.assigneeId)
    );
    if (unassigned.length > 0) {
      groups.push({ member: null, tasks: unassigned });
    }
    return groups;
  }, [tasks, members, activeWorkspaceId]);

  if (!open) return null;

  function commitNewMember() {
    const name = newName.trim();
    if (name && activeWorkspaceId) addMember(activeWorkspaceId, name);
    setNewName("");
    setAdding(false);
  }

  return (
    <div className="task-drawer">
      <div className="task-drawer__header">
        <span className="task-drawer__title">{TITLES[view]}</span>
        {isTaskView(view) && (
          <button
            type="button"
            className="btn btn--cta"
            onClick={() => setEditor({ kind: "new" })}
            disabled={!activeWorkspaceId}
          >
            + Nieuwe taak
          </button>
        )}
        {isTaskView(view) && (
        <button
          type="button"
          className="btn btn--ghost btn--small"
          title="Taken opnieuw van schijf lezen (MCP-wijzigingen ophalen)"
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
        )}
        <div className="view-toggle">
          <button
            type="button"
            className={`view-toggle__btn ${view === "board" ? "view-toggle__btn--active" : ""}`}
            onClick={() => setView("board")}
          >
            Board
          </button>
          <button
            type="button"
            className={`view-toggle__btn ${view === "people" ? "view-toggle__btn--active" : ""}`}
            onClick={() => setView("people")}
          >
            Per persoon
          </button>
          <button
            type="button"
            className={`view-toggle__btn ${view === "runs" ? "view-toggle__btn--active" : ""}`}
            onClick={() => setView("runs")}
          >
            Runs
          </button>
          <button
            type="button"
            className={`view-toggle__btn ${view === "diff" ? "view-toggle__btn--active" : ""}`}
            onClick={() => setView("diff")}
          >
            Wijzigingen
          </button>
        </div>
        <div className="task-drawer__spacer" />
        <span className="task-drawer__hint">{HINTS[view]}</span>
        <button
          type="button"
          className="modal__close"
          title="Close drawer"
          onClick={() => setOpen(false)}
        >
          ×
        </button>
      </div>
      <div className="task-people">
        <span className="task-people__label">Mensen</span>
        {members.length === 0 && (
          <span className="task-people__empty">
            Voeg mensen toe en wijs ze taken toe
          </span>
        )}
        {members.map((m) => {
          const active = filterMemberId === m.id;
          return (
            <span
              key={m.id}
              className={`person-chip ${active ? "person-chip--active" : ""}`}
            >
              <button
                type="button"
                className="person-chip__main"
                title={
                  active
                    ? "Toon alle taken"
                    : `Toon alleen taken van ${m.name}`
                }
                onClick={() => setFilterMemberId(active ? null : m.id)}
              >
                <span className="avatar" style={{ background: m.color }}>
                  {initials(m.name)}
                </span>
                {m.name}
                <span className="person-chip__count">
                  {counts.get(m.id) ?? 0}
                </span>
              </button>
              <button
                type="button"
                className="person-chip__remove"
                title={`Verwijder ${m.name}`}
                onClick={() => {
                  if (filterMemberId === m.id) setFilterMemberId(null);
                  removeMember(m.id);
                }}
              >
                ×
              </button>
            </span>
          );
        })}
        {adding ? (
          <input
            className="task-people__input"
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
          />
        ) : (
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => setAdding(true)}
          >
            + Persoon
          </button>
        )}
      </div>
      <div
        className={`task-drawer__body ${
          view === "people" ? "task-drawer__body--people" : ""
        } ${isTaskView(view) ? "" : "task-drawer__body--single"}`}
      >
        {view === "runs" && (
          <RunsTab
            onOpenDiff={(runId) => {
              setDiffRunId(runId);
              setView("diff");
            }}
          />
        )}
        {view === "diff" && <DiffTab runId={diffRunId ?? detailRunId} />}
        {isTaskView(view) && !activeWorkspaceId && (
          <div className="task-drawer__empty">
            Kies een workspace om z'n taken te zien.
          </div>
        )}
        {activeWorkspaceId &&
          view === "board" &&
          COLUMNS.map((col) => (
            <Column
              key={col.id}
              status={col.id}
              label={col.label}
              tasks={grouped[col.id]}
              onEdit={(task) => setEditor({ kind: "edit", task })}
              onAdd={(status) => setEditor({ kind: "new", status })}
            />
          ))}
        {activeWorkspaceId && view === "people" && (
          <div className="people-overview">
            {members.length === 0 && byPerson.length === 0 && (
              <div className="task-drawer__empty">
                Voeg mensen toe en wijs ze taken toe om te zien wie wat doet.
              </div>
            )}
            {byPerson.map((g) => (
              <PersonGroup
                key={g.member ? g.member.id : "__unassigned"}
                member={g.member}
                tasks={g.tasks}
                onEdit={(task) => setEditor({ kind: "edit", task })}
              />
            ))}
          </div>
        )}
      </div>
      {editor && (
        <TaskEditor
          mode={
            editor.kind === "new"
              ? { kind: "new", status: editor.status }
              : { kind: "edit", task: editor.task }
          }
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
