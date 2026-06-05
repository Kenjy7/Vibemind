import { useEffect, useMemo, useState } from "react";

import { useStore } from "../store";
import { useAuthStore } from "../store/auth";
import type { Member, Task, TaskStatus } from "../types";
import { TaskEditor } from "./TaskEditor";
import { initials, PersonGroup } from "./TaskDrawer";

// Web-only task board (vibemind.jukecoding.be). Pure task management — todos,
// people and assignment — synced to the desktop app via Supabase. No terminals
// or "code" UI; those live only in the desktop app. Cards are click-to-edit
// (no drag-and-drop); status is changed in the editor.

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "Todo" },
  { id: "doing", label: "Doing" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

type EditorState =
  | { kind: "new"; status?: TaskStatus }
  | { kind: "edit"; task: Task }
  | null;

function WebCard({
  task,
  members,
  onEdit,
}: {
  task: Task;
  members: Member[];
  onEdit: (t: Task) => void;
}) {
  const assignee = task.assigneeId
    ? members.find((m) => m.id === task.assigneeId)
    : undefined;
  return (
    <button type="button" className="task-card task-card--web" onClick={() => onEdit(task)}>
      <div className="task-card__title">{task.title}</div>
      {task.body && (
        <div className="task-card__body">
          {task.body.length > 100 ? `${task.body.slice(0, 100)}…` : task.body}
        </div>
      )}
      {assignee && (
        <div className="task-card__footer">
          <span className="task-card__assignee">
            <span className="avatar" style={{ background: assignee.color }}>
              {initials(assignee.name)}
            </span>
            {assignee.name}
          </span>
        </div>
      )}
    </button>
  );
}

export function WebTaskView() {
  const workspaces = useStore((s) => s.workspaces);
  const activeWorkspaceId = useStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useStore((s) => s.setActiveWorkspace);
  const tasks = useStore((s) => s.tasks);
  const allMembers = useStore((s) => s.members);
  const addMember = useStore((s) => s.addMember);
  const removeMember = useStore((s) => s.removeMember);

  const userEmail = useAuthStore((s) => s.user?.email ?? null);
  const signOut = useAuthStore((s) => s.signOut);

  const [editor, setEditor] = useState<EditorState>(null);
  const [filterMemberId, setFilterMemberId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [view, setView] = useState<"board" | "people">("board");

  // Web has no sidebar; default to the first workspace so there's always a board.
  useEffect(() => {
    if (!activeWorkspaceId && workspaces.length > 0) {
      setActiveWorkspace(workspaces[0].id);
    }
  }, [activeWorkspaceId, workspaces, setActiveWorkspace]);

  const members = useMemo(
    () =>
      activeWorkspaceId
        ? allMembers.filter((m) => m.workspaceId === activeWorkspaceId)
        : [],
    [allMembers, activeWorkspaceId]
  );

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
    for (const key of Object.keys(map) as TaskStatus[]) {
      map[key].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return map;
  }, [tasks, activeWorkspaceId, filterMemberId]);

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
    if (unassigned.length > 0) groups.push({ member: null, tasks: unassigned });
    return groups;
  }, [tasks, members, activeWorkspaceId]);

  function commitNewMember() {
    const name = newName.trim();
    if (name && activeWorkspaceId) addMember(activeWorkspaceId, name);
    setNewName("");
    setAdding(false);
  }

  return (
    <div className="web-board">
      <header className="web-board__top">
        <span className="web-board__brand">Vibemind · Taken</span>
        {workspaces.length > 1 && (
          <select
            className="web-board__ws"
            value={activeWorkspaceId ?? ""}
            onChange={(e) => setActiveWorkspace(e.target.value)}
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="btn btn--cta"
          onClick={() => setEditor({ kind: "new" })}
          disabled={!activeWorkspaceId}
        >
          + Nieuwe taak
        </button>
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
        </div>
        <div className="web-board__spacer" />
        {userEmail && <span className="web-board__user">{userEmail}</span>}
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={() => signOut()}
        >
          Uitloggen
        </button>
      </header>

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
                title={active ? "Toon alle taken" : `Toon alleen taken van ${m.name}`}
                onClick={() => setFilterMemberId(active ? null : m.id)}
              >
                <span className="avatar" style={{ background: m.color }}>
                  {initials(m.name)}
                </span>
                {m.name}
                <span className="person-chip__count">{counts.get(m.id) ?? 0}</span>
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
            disabled={!activeWorkspaceId}
          >
            + Persoon
          </button>
        )}
      </div>

      <div className={`web-board__body ${view === "people" ? "web-board__body--people" : ""}`}>
        {!activeWorkspaceId && (
          <div className="web-board__empty">
            Nog geen workspace. Maak er een aan in de desktop-app — je taken
            verschijnen hier automatisch.
          </div>
        )}

        {activeWorkspaceId &&
          view === "board" &&
          COLUMNS.map((col) => (
            <div key={col.id} className="task-col">
              <div className="task-col__header">
                <span className="task-col__label">{col.label}</span>
                <span className="task-col__count">{grouped[col.id].length}</span>
                <button
                  type="button"
                  className="task-col__add"
                  title={`Nieuwe taak in ${col.label}`}
                  onClick={() => setEditor({ kind: "new", status: col.id })}
                >
                  +
                </button>
              </div>
              <div className="task-col__body">
                {grouped[col.id].map((t) => (
                  <WebCard
                    key={t.id}
                    task={t}
                    members={members}
                    onEdit={(task) => setEditor({ kind: "edit", task })}
                  />
                ))}
                {grouped[col.id].length === 0 && (
                  <button
                    type="button"
                    className="task-col__empty task-col__empty--add"
                    onClick={() => setEditor({ kind: "new", status: col.id })}
                  >
                    + Taak toevoegen
                  </button>
                )}
              </div>
            </div>
          ))}

        {activeWorkspaceId && view === "people" && (
          <div className="people-overview">
            {byPerson.length === 0 && (
              <div className="web-board__empty">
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
