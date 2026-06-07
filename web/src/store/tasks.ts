import { create } from "zustand";
import { nanoid } from "nanoid";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "../lib/supabase";
import { track } from "../lib/analytics";
import type { Member, Task, TaskStatus, Workspace } from "../lib/types";

const MEMBER_COLORS = [
  "#60a5fa",
  "#34d399",
  "#a78bfa",
  "#f59e0b",
  "#f472b6",
  "#22d3ee",
  "#fb7185",
];

interface ServerTask {
  id: string;
  workspace_id: string;
  title: string;
  body: string;
  status: TaskStatus;
  assigned_pane_id: string | null;
  member_id: string | null;
  created_at: string;
  updated_at: string;
}

interface ServerWorkspace {
  id: string;
  team_id: string;
  name: string;
  color: string | null;
  cwd: string | null;
}

interface ServerMember {
  id: string;
  workspace_id: string;
  name: string;
  color: string;
}

function serverToTask(s: ServerTask): Task {
  return {
    id: s.id,
    workspaceId: s.workspace_id,
    title: s.title,
    body: s.body,
    status: s.status,
    assignedPaneId: s.assigned_pane_id,
    assigneeId: s.member_id,
    createdAt: new Date(s.created_at).getTime(),
    updatedAt: new Date(s.updated_at).getTime(),
  };
}

function serverToMember(s: ServerMember): Member {
  return {
    id: s.id,
    workspaceId: s.workspace_id,
    name: s.name,
    color: s.color,
  };
}

function serverToWorkspace(s: ServerWorkspace): Workspace {
  return {
    id: s.id,
    name: s.name,
    color: s.color ?? "#60a5fa",
    cwd: s.cwd,
  };
}

const SELF_ECHO_MS = 2500;

interface TasksState {
  workspaces: Workspace[];
  tasks: Task[];
  members: Member[];
  loading: boolean;
  error: string | null;
  recentPushes: Map<string, number>;
  channel: RealtimeChannel | null;
}

interface TasksActions {
  loadFor: (teamId: string) => Promise<void>;
  stop: () => void;
  createWorkspace: (teamId: string, name: string, color: string) => Promise<Workspace | null>;
  createTask: (
    workspaceId: string,
    title: string,
    body: string,
    opts?: { status?: TaskStatus; assigneeId?: string | null }
  ) => Promise<void>;
  updateTask: (
    id: string,
    patch: Partial<Pick<Task, "title" | "body" | "status" | "assignedPaneId" | "assigneeId">>
  ) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  createMember: (workspaceId: string, name: string) => Promise<void>;
  deleteMember: (id: string) => Promise<void>;
}

export const useTasksStore = create<TasksState & TasksActions>((set, get) => ({
  workspaces: [],
  tasks: [],
  members: [],
  loading: false,
  error: null,
  recentPushes: new Map(),
  channel: null,

  loadFor: async (teamId) => {
    if (!supabase) return;
    set({ loading: true, error: null });
    try {
      const { data: wsData, error: wsErr } = await supabase
        .from("workspaces")
        .select("*")
        .eq("team_id", teamId);
      if (wsErr) throw wsErr;
      const serverWs = (wsData ?? []) as ServerWorkspace[];
      const workspaces = serverWs.map(serverToWorkspace);

      let serverTasks: ServerTask[] = [];
      let serverMembers: ServerMember[] = [];
      if (serverWs.length > 0) {
        const ids = serverWs.map((w) => w.id);
        const { data: tData, error: tErr } = await supabase
          .from("tasks")
          .select("*")
          .in("workspace_id", ids);
        if (tErr) throw tErr;
        serverTasks = (tData ?? []) as ServerTask[];

        const { data: mData, error: mErr } = await supabase
          .from("members")
          .select("*")
          .in("workspace_id", ids);
        if (mErr) throw mErr;
        serverMembers = (mData ?? []) as ServerMember[];
      }
      const tasks = serverTasks.map(serverToTask);
      const members = serverMembers.map(serverToMember);

      // Subscribe to realtime (replace any previous channel)
      get().channel?.unsubscribe();
      const channel = supabase
        .channel(`team:${teamId}:web-sync`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "workspaces",
            filter: `team_id=eq.${teamId}`,
          },
          (payload) =>
            handleWorkspaceChange(payload as unknown as RtPayload, set, get)
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "tasks" },
          (payload) => handleTaskChange(payload as unknown as RtPayload, set, get)
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "members" },
          (payload) => handleMemberChange(payload as unknown as RtPayload, set, get)
        )
        .subscribe();

      set({ workspaces, tasks, members, loading: false, channel });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ loading: false, error: msg });
    }
  },

  stop: () => {
    const { channel } = get();
    channel?.unsubscribe();
    set({ channel: null, workspaces: [], tasks: [], members: [] });
  },

  createWorkspace: async (teamId, name, color) => {
    if (!supabase) return null;
    const id = nanoid(8);
    markSelfPush(get().recentPushes, `ws:${id}`);
    const { error } = await supabase.from("workspaces").insert({
      id,
      team_id: teamId,
      name,
      color,
      cwd: null,
    });
    if (error) {
      set({ error: error.message });
      return null;
    }
    const ws: Workspace = { id, name, color, cwd: null };
    set((s) => ({ workspaces: [...s.workspaces, ws] }));
    return ws;
  },

  createTask: async (workspaceId, title, body, opts) => {
    if (!supabase) return;
    const id = nanoid(8);
    const status = opts?.status ?? "todo";
    const assigneeId = opts?.assigneeId ?? null;
    markSelfPush(get().recentPushes, `task:${id}`);
    const { error } = await supabase.from("tasks").insert({
      id,
      workspace_id: workspaceId,
      title,
      body,
      status,
      assigned_pane_id: null,
      member_id: assigneeId,
    });
    if (error) {
      set({ error: error.message });
      return;
    }
    // Optimistic local insert (realtime echo will be skipped via self-push map)
    const now = Date.now();
    set((s) => ({
      tasks: [
        ...s.tasks,
        {
          id,
          workspaceId,
          title,
          body,
          status,
          assignedPaneId: null,
          assigneeId,
          createdAt: now,
          updatedAt: now,
        },
      ],
    }));
    track("task_created");
  },

  updateTask: async (id, patch) => {
    if (!supabase) return;
    markSelfPush(get().recentPushes, `task:${id}`);
    const serverPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) serverPatch.title = patch.title;
    if (patch.body !== undefined) serverPatch.body = patch.body;
    if (patch.status !== undefined) serverPatch.status = patch.status;
    if (patch.assignedPaneId !== undefined)
      serverPatch.assigned_pane_id = patch.assignedPaneId;
    if (patch.assigneeId !== undefined)
      serverPatch.member_id = patch.assigneeId;

    const { error } = await supabase
      .from("tasks")
      .update(serverPatch)
      .eq("id", id);
    if (error) {
      set({ error: error.message });
      return;
    }
    const now = Date.now();
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: now } : t
      ),
    }));
  },

  deleteTask: async (id) => {
    if (!supabase) return;
    markSelfPush(get().recentPushes, `task:${id}`);
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) {
      set({ error: error.message });
      return;
    }
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
  },

  createMember: async (workspaceId, name) => {
    if (!supabase) return;
    const id = nanoid(8);
    const inWs = get().members.filter((m) => m.workspaceId === workspaceId);
    const color = MEMBER_COLORS[inWs.length % MEMBER_COLORS.length];
    markSelfPush(get().recentPushes, `member:${id}`);
    const { error } = await supabase.from("members").insert({
      id,
      workspace_id: workspaceId,
      name: name.trim(),
      color,
    });
    if (error) {
      set({ error: error.message });
      return;
    }
    set((s) => ({
      members: [...s.members, { id, workspaceId, name: name.trim(), color }],
    }));
    track("member_added");
  },

  deleteMember: async (id) => {
    if (!supabase) return;
    markSelfPush(get().recentPushes, `member:${id}`);
    const { error } = await supabase.from("members").delete().eq("id", id);
    if (error) {
      set({ error: error.message });
      return;
    }
    // Unassign locally; the desktop/server FK is a plain text column.
    set((s) => ({
      members: s.members.filter((m) => m.id !== id),
      tasks: s.tasks.map((t) =>
        t.assigneeId === id ? { ...t, assigneeId: null } : t
      ),
    }));
  },
}));

function markSelfPush(map: Map<string, number>, key: string) {
  map.set(key, Date.now());
  const cutoff = Date.now() - SELF_ECHO_MS;
  for (const [k, t] of map) {
    if (t < cutoff) map.delete(k);
  }
}

function isSelfEcho(map: Map<string, number>, key: string): boolean {
  const t = map.get(key);
  return t !== undefined && Date.now() - t < SELF_ECHO_MS;
}

type RtPayload = {
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new?: Record<string, unknown>;
  old?: Record<string, unknown>;
};

function handleTaskChange(
  payload: RtPayload,
  set: (
    update: (s: TasksState & TasksActions) => Partial<TasksState>
  ) => void,
  get: () => TasksState & TasksActions
) {
  const event = payload.eventType;
  const newRow =
    payload.new && Object.keys(payload.new).length > 0
      ? (payload.new as unknown as ServerTask)
      : undefined;
  const oldRow =
    payload.old && Object.keys(payload.old).length > 0
      ? (payload.old as unknown as ServerTask)
      : undefined;
  const id = newRow?.id ?? oldRow?.id;
  if (!id) return;
  if (isSelfEcho(get().recentPushes, `task:${id}`)) return;

  if (event === "DELETE" && oldRow) {
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== oldRow.id) }));
    return;
  }
  if ((event === "INSERT" || event === "UPDATE") && newRow) {
    const local = serverToTask(newRow);
    set((s) => {
      const idx = s.tasks.findIndex((t) => t.id === local.id);
      if (idx >= 0) {
        const next = s.tasks.slice();
        next[idx] = local;
        return { tasks: next };
      }
      return { tasks: [...s.tasks, local] };
    });
  }
}

function handleWorkspaceChange(
  payload: RtPayload,
  set: (
    update: (s: TasksState & TasksActions) => Partial<TasksState>
  ) => void,
  get: () => TasksState & TasksActions
) {
  const event = payload.eventType;
  const newRow =
    payload.new && Object.keys(payload.new).length > 0
      ? (payload.new as unknown as ServerWorkspace)
      : undefined;
  const oldRow =
    payload.old && Object.keys(payload.old).length > 0
      ? (payload.old as unknown as ServerWorkspace)
      : undefined;
  const id = newRow?.id ?? oldRow?.id;
  if (!id) return;
  if (isSelfEcho(get().recentPushes, `ws:${id}`)) return;

  if (event === "DELETE" && oldRow) {
    set((s) => ({
      workspaces: s.workspaces.filter((w) => w.id !== oldRow.id),
      tasks: s.tasks.filter((t) => t.workspaceId !== oldRow.id),
    }));
    return;
  }
  if ((event === "INSERT" || event === "UPDATE") && newRow) {
    const local = serverToWorkspace(newRow);
    set((s) => {
      const idx = s.workspaces.findIndex((w) => w.id === local.id);
      if (idx >= 0) {
        const next = s.workspaces.slice();
        next[idx] = local;
        return { workspaces: next };
      }
      return { workspaces: [...s.workspaces, local] };
    });
  }
}

function handleMemberChange(
  payload: RtPayload,
  set: (
    update: (s: TasksState & TasksActions) => Partial<TasksState>
  ) => void,
  get: () => TasksState & TasksActions
) {
  const event = payload.eventType;
  const newRow =
    payload.new && Object.keys(payload.new).length > 0
      ? (payload.new as unknown as ServerMember)
      : undefined;
  const oldRow =
    payload.old && Object.keys(payload.old).length > 0
      ? (payload.old as unknown as ServerMember)
      : undefined;
  const id = newRow?.id ?? oldRow?.id;
  if (!id) return;
  if (isSelfEcho(get().recentPushes, `member:${id}`)) return;

  if (event === "DELETE" && oldRow) {
    set((s) => ({
      members: s.members.filter((m) => m.id !== oldRow.id),
      tasks: s.tasks.map((t) =>
        t.assigneeId === oldRow.id ? { ...t, assigneeId: null } : t
      ),
    }));
    return;
  }
  if ((event === "INSERT" || event === "UPDATE") && newRow) {
    const local = serverToMember(newRow);
    set((s) => {
      const idx = s.members.findIndex((m) => m.id === local.id);
      if (idx >= 0) {
        const next = s.members.slice();
        next[idx] = local;
        return { members: next };
      }
      return { members: [...s.members, local] };
    });
  }
}
