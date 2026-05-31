import { create } from "zustand";
import { nanoid } from "nanoid";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "../lib/supabase";
import type { Task, TaskStatus, Workspace } from "../lib/types";

interface ServerTask {
  id: string;
  workspace_id: string;
  title: string;
  body: string;
  status: TaskStatus;
  assigned_pane_id: string | null;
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

function serverToTask(s: ServerTask): Task {
  return {
    id: s.id,
    workspaceId: s.workspace_id,
    title: s.title,
    body: s.body,
    status: s.status,
    assignedPaneId: s.assigned_pane_id,
    createdAt: new Date(s.created_at).getTime(),
    updatedAt: new Date(s.updated_at).getTime(),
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
  loading: boolean;
  error: string | null;
  recentPushes: Map<string, number>;
  channel: RealtimeChannel | null;
}

interface TasksActions {
  loadFor: (teamId: string) => Promise<void>;
  stop: () => void;
  createWorkspace: (teamId: string, name: string, color: string) => Promise<Workspace | null>;
  createTask: (workspaceId: string, title: string, body: string) => Promise<void>;
  updateTask: (id: string, patch: Partial<Pick<Task, "title" | "body" | "status" | "assignedPaneId">>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
}

export const useTasksStore = create<TasksState & TasksActions>((set, get) => ({
  workspaces: [],
  tasks: [],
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
      if (serverWs.length > 0) {
        const { data: tData, error: tErr } = await supabase
          .from("tasks")
          .select("*")
          .in("workspace_id", serverWs.map((w) => w.id));
        if (tErr) throw tErr;
        serverTasks = (tData ?? []) as ServerTask[];
      }
      const tasks = serverTasks.map(serverToTask);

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
        .subscribe();

      set({ workspaces, tasks, loading: false, channel });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ loading: false, error: msg });
    }
  },

  stop: () => {
    const { channel } = get();
    channel?.unsubscribe();
    set({ channel: null, workspaces: [], tasks: [] });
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

  createTask: async (workspaceId, title, body) => {
    if (!supabase) return;
    const id = nanoid(8);
    markSelfPush(get().recentPushes, `task:${id}`);
    const { error } = await supabase.from("tasks").insert({
      id,
      workspace_id: workspaceId,
      title,
      body,
      status: "todo",
      assigned_pane_id: null,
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
          status: "todo",
          assignedPaneId: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
    }));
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
