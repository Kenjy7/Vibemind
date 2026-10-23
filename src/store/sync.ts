// Bidirectional sync between the local zustand store and Supabase.
//
// Strategy:
//   - On signin: pull workspaces + tasks for the active team. If the server is
//     empty and we have local data → upload it (one-time migration). Otherwise
//     server wins.
//   - Realtime: subscribe to postgres_changes on tasks + workspaces. On any
//     remote event, mirror it into the local store (skipping our own echoes).
//   - Local mutations: zustand subscribe detects diffs and pushes upserts /
//     deletes back to Supabase.
//
// Last-write-wins. Self-echo suppression via a short-lived recent-pushes map
// avoids a write-loop with the realtime subscription.

import type { RealtimeChannel, RealtimePostgresChangesPayload } from "@supabase/supabase-js";

import { supabase } from "../lib/supabase";
import { useAuthStore } from "./auth";
import { useStore } from "./index";
import { saveSkill, deleteSkill } from "../lib/skillsApi";
import { SKILL_TAGS } from "../types";
import type {
  Member,
  Skill,
  SkillTag,
  Task,
  TaskStatus,
  Workspace,
} from "../types";

// Default skills (vibe-*) ship with the app; only user-created skills sync.
const isCustomSkill = (s: Skill) => !s.id.startsWith("vibe-");

interface ServerTask {
  id: string;
  workspace_id: string;
  title: string;
  body: string;
  status: TaskStatus;
  // Lightweight assignee → public.members.id (text). Distinct from assignee_id
  // (uuid → auth.users), which this app's people feature does not use.
  member_id: string | null;
  assigned_pane_id: string | null;
  injected_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ServerMember {
  id: string;
  workspace_id: string;
  name: string;
  color: string;
  created_at: string;
  updated_at: string;
}

interface ServerSkill {
  id: string;
  team_id: string;
  name: string;
  description: string;
  body: string;
  category: string;
  badge: string | null;
  tags: string[] | null;
  created_at: string;
  updated_at: string;
}

interface ServerWorkspace {
  id: string;
  team_id: string;
  name: string;
  cwd: string | null;
  color: string | null;
  // Projectbriefing: team-breed, i.t.t. cwd. Zie migratie 0014.
  briefing: string | null;
  briefing_enabled: boolean | null;
  created_at: string;
  updated_at: string;
}

const SELF_ECHO_MS = 2500;
const recentPushes = new Map<string, number>();

let channel: RealtimeChannel | null = null;
let storeUnsubs: (() => void)[] = [];
let running = false;
// Elke stopSync verhoogt de generatie. Een startSync die nog aan het pullen was
// toen hij gestopt werd (snelle teamwissel, effect-cleanup), ziet dat na z'n
// awaits en haakt af — anders eindig je met twee kanalen en dubbele pushes, of
// met de data van het vorige team.
let syncGeneration = 0;
let startingGen: number | null = null;

function markSelfPush(key: string) {
  recentPushes.set(key, Date.now());
  const cutoff = Date.now() - SELF_ECHO_MS;
  for (const [k, t] of recentPushes) {
    if (t < cutoff) recentPushes.delete(k);
  }
}

function isSelfEcho(key: string): boolean {
  const t = recentPushes.get(key);
  return t !== undefined && Date.now() - t < SELF_ECHO_MS;
}

function serverToLocalTask(s: ServerTask): Task {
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

function localToServerTask(t: Task) {
  return {
    id: t.id,
    workspace_id: t.workspaceId,
    title: t.title,
    body: t.body,
    status: t.status,
    assigned_pane_id: t.assignedPaneId,
    member_id: t.assigneeId,
  };
}

function serverToLocalMember(s: ServerMember): Member {
  return {
    id: s.id,
    workspaceId: s.workspace_id,
    name: s.name,
    color: s.color,
  };
}

function localToServerMember(m: Member) {
  return {
    id: m.id,
    workspace_id: m.workspaceId,
    name: m.name,
    color: m.color,
  };
}

function serverToLocalSkill(s: ServerSkill): Skill {
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    body: s.body,
    category: s.category,
    badge: s.badge ?? undefined,
    tags: normalizeTags(s.tags),
  };
}

// Het vocabulaire staat in types.ts; filter onbekende waarden zodat een tag uit
// een oudere client de UI-filters niet vervuilt.
const KNOWN_TAGS = new Set<string>(SKILL_TAGS);

function normalizeTags(raw: string[] | null): SkillTag[] | undefined {
  if (!raw || raw.length === 0) return undefined;
  const tags = raw.filter((t): t is SkillTag => KNOWN_TAGS.has(t));
  return tags.length > 0 ? tags : undefined;
}

function localToServerSkill(s: Skill, teamId: string) {
  return {
    id: s.id,
    team_id: teamId,
    name: s.name,
    description: s.description,
    body: s.body,
    category: s.category,
    badge: s.badge ?? null,
    tags: s.tags ?? [],
  };
}

async function pullSkills(teamId: string): Promise<ServerSkill[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("skills")
    .select("*")
    .eq("team_id", teamId);
  if (error) {
    console.error("[sync] pull skills failed", error);
    return [];
  }
  return (data ?? []) as ServerSkill[];
}

// Merge cloud custom skills with the locally-seeded defaults: upload any
// local-only custom skills, pull down cloud ones (and cache them locally so
// they survive offline), then set the store to defaults + the union.
async function reconcileSkills(teamId: string): Promise<void> {
  if (!supabase) return;
  const cloud = (await pullSkills(teamId)).map(serverToLocalSkill);
  const local = useStore.getState().skills;
  const localCustom = local.filter(isCustomSkill);
  const cloudIds = new Set(cloud.map((s) => s.id));

  const localOnly = localCustom.filter((s) => !cloudIds.has(s.id));
  if (localOnly.length > 0) {
    for (const s of localOnly) markSelfPush(`skill:${s.id}`);
    const { error } = await supabase
      .from("skills")
      .upsert(localOnly.map((s) => localToServerSkill(s, teamId)));
    if (error) console.error("[sync] upload local-only skills failed", error);
  }

  // Cache cloud skills locally so they persist across restarts/offline.
  const localIds = new Set(localCustom.map((s) => s.id));
  for (const s of cloud) {
    if (!localIds.has(s.id)) await saveSkill(s).catch(() => undefined);
  }

  const defaults = local.filter((s) => !isCustomSkill(s));
  const customById = new Map<string, Skill>();
  for (const s of localOnly) customById.set(s.id, s);
  for (const s of cloud) customById.set(s.id, s); // cloud wins on conflicts
  useStore.setState({ skills: [...defaults, ...customById.values()] });
}

function skillFieldsChanged(a: Skill, b: Skill): boolean {
  return (
    a.name !== b.name ||
    a.description !== b.description ||
    a.body !== b.body ||
    a.category !== b.category ||
    (a.badge ?? "") !== (b.badge ?? "") ||
    (a.tags ?? []).join(",") !== (b.tags ?? []).join(",")
  );
}

function pushSkillDiffs(prev: Skill[], next: Skill[], teamId: string): void {
  if (!supabase) return;
  const prevMap = new Map(prev.filter(isCustomSkill).map((s) => [s.id, s]));
  const nextMap = new Map(next.filter(isCustomSkill).map((s) => [s.id, s]));

  for (const [id, s] of nextMap) {
    const p = prevMap.get(id);
    if (!p || skillFieldsChanged(p, s)) {
      markSelfPush(`skill:${id}`);
      void supabase
        .from("skills")
        .upsert(localToServerSkill(s, teamId))
        .then(({ error }) => {
          if (error) console.error("[sync] push skill failed", id, error);
        });
    }
  }
  for (const id of prevMap.keys()) {
    if (!nextMap.has(id)) {
      markSelfPush(`skill:${id}`);
      void supabase
        .from("skills")
        .delete()
        .eq("id", id)
        .then(({ error }) => {
          if (error) console.error("[sync] delete skill failed", id, error);
        });
    }
  }
}

function handleSkillChange(
  payload: RealtimePostgresChangesPayload<ServerSkill>
): void {
  const event = payload.eventType;
  const newRow =
    "new" in payload && payload.new && Object.keys(payload.new).length > 0
      ? (payload.new as ServerSkill)
      : undefined;
  const oldRow =
    "old" in payload && payload.old && Object.keys(payload.old).length > 0
      ? (payload.old as ServerSkill)
      : undefined;
  const id = newRow?.id ?? oldRow?.id;
  if (!id) return;
  if (isSelfEcho(`skill:${id}`)) return;

  if (event === "DELETE" && oldRow) {
    void deleteSkill(oldRow.id).catch(() => undefined);
    useStore.setState((s) => ({
      skills: s.skills.filter((sk) => sk.id !== oldRow.id),
    }));
    return;
  }
  if ((event === "INSERT" || event === "UPDATE") && newRow) {
    const local = serverToLocalSkill(newRow);
    void saveSkill(local).catch(() => undefined);
    useStore.setState((s) => {
      const idx = s.skills.findIndex((sk) => sk.id === local.id);
      if (idx >= 0) {
        const next = s.skills.slice();
        next[idx] = local;
        return { skills: next };
      }
      return { skills: [...s.skills, local] };
    });
  }
}

function serverToLocalWorkspace(
  s: ServerWorkspace,
  existing?: Workspace
): Workspace {
  // cwd is intentionally NOT taken from the server — it's a per-machine path.
  // Existing local cwd wins; new workspaces start with empty cwd until the
  // user links a folder via the sidebar UI.
  return {
    id: s.id,
    name: s.name,
    cwd: existing?.cwd ?? "",
    color: s.color ?? "#60a5fa",
    layout: existing?.layout ?? null,
    paneIds: existing?.paneIds ?? [],
    // De briefing komt WEL van de server: een projecteigenschap die op elke
    // machine waar is. De verify-commando's blijven bewust lokaal (het zijn
    // commando's die hier uitgevoerd worden), dus die houden we uit `existing`.
    briefing: s.briefing ?? undefined,
    briefingEnabled: s.briefing_enabled ?? false,
    // undefined laten als het nooit ingesteld is: dan stelt autoSetupChecks
    // ze op deze machine zelf in.
    checks: existing?.checks,
  };
}

function localToServerWorkspace(w: Workspace, teamId: string) {
  // cwd is intentionally NOT pushed — workspace.cwd is a local-only path
  // and would overwrite teammates' paths via realtime.
  return {
    id: w.id,
    team_id: teamId,
    name: w.name,
    color: w.color,
    briefing: w.briefing ?? null,
    briefing_enabled: w.briefingEnabled ?? false,
  };
}

function applyServerState(
  workspaces: ServerWorkspace[],
  tasks: ServerTask[],
  members: ServerMember[],
  // Local-only members to keep (e.g. created on desktop before member-sync
  // existed and just uploaded) so applyServerState doesn't wipe them.
  extraLocalMembers: Member[] = []
): void {
  const existing = new Map(
    useStore.getState().workspaces.map((w) => [w.id, w])
  );
  const mappedWs = workspaces.map((s) =>
    serverToLocalWorkspace(s, existing.get(s.id))
  );
  const mappedTasks = tasks.map(serverToLocalTask);
  const byId = new Map<string, Member>();
  for (const m of members) byId.set(m.id, serverToLocalMember(m));
  for (const m of extraLocalMembers) if (!byId.has(m.id)) byId.set(m.id, m);
  useStore.setState({
    workspaces: mappedWs,
    tasks: mappedTasks,
    members: [...byId.values()],
  });
}

// Members created locally before member-sync existed won't be on the server.
// Upload them so they aren't lost and appear on other devices. Returns the
// local-only members (already uploaded) so the caller can keep them in state.
async function uploadLocalOnlyMembers(
  serverMembers: ServerMember[],
  workspaceIds: string[]
): Promise<Member[]> {
  if (!supabase) return [];
  const serverIds = new Set(serverMembers.map((m) => m.id));
  const wsIds = new Set(workspaceIds);
  const localOnly = useStore
    .getState()
    .members.filter((m) => !serverIds.has(m.id) && wsIds.has(m.workspaceId));
  if (localOnly.length === 0) return [];
  for (const m of localOnly) markSelfPush(`member:${m.id}`);
  const { error } = await supabase
    .from("members")
    .upsert(localOnly.map(localToServerMember));
  if (error) {
    console.error("[sync] upload local-only members failed", error);
    return [];
  }
  console.log(`[sync] uploaded ${localOnly.length} local-only members`);
  return localOnly;
}

async function migrateLocalToServer(
  teamId: string,
  workspaces: Workspace[],
  tasks: Task[],
  members: Member[]
): Promise<void> {
  if (!supabase) return;
  console.log(
    `[sync] migrating ${workspaces.length} workspaces + ${members.length} members + ${tasks.length} tasks to team ${teamId}`
  );
  const wsRows = workspaces.map((w) => localToServerWorkspace(w, teamId));
  const { error: wsErr } = await supabase.from("workspaces").upsert(wsRows);
  if (wsErr) {
    console.error("[sync] migrate workspaces failed", wsErr);
    return;
  }
  for (const w of workspaces) markSelfPush(`ws:${w.id}`);

  // Members before tasks so a task's member_id has something to point at.
  if (members.length > 0) {
    const memberRows = members.map(localToServerMember);
    const { error: mErr } = await supabase.from("members").upsert(memberRows);
    if (mErr) {
      console.error("[sync] migrate members failed", mErr);
      return;
    }
    for (const m of members) markSelfPush(`member:${m.id}`);
  }

  if (tasks.length > 0) {
    const taskRows = tasks.map(localToServerTask);
    const { error: tErr } = await supabase.from("tasks").upsert(taskRows);
    if (tErr) {
      console.error("[sync] migrate tasks failed", tErr);
      return;
    }
    for (const t of tasks) markSelfPush(`task:${t.id}`);
  }
}

// Pull all members for a set of workspaces.
async function pullMembers(workspaceIds: string[]): Promise<ServerMember[]> {
  if (!supabase || workspaceIds.length === 0) return [];
  const { data, error } = await supabase
    .from("members")
    .select("*")
    .in("workspace_id", workspaceIds);
  if (error) {
    console.error("[sync] pull members failed", error);
    return [];
  }
  return (data ?? []) as ServerMember[];
}

async function fullPull(teamId: string): Promise<void> {
  if (!supabase) return;
  const { data: wsData, error: wsErr } = await supabase
    .from("workspaces")
    .select("*")
    .eq("team_id", teamId);
  if (wsErr) {
    console.error("[sync] pull workspaces failed", wsErr);
    return;
  }
  const serverWs = (wsData ?? []) as ServerWorkspace[];

  let serverTasks: ServerTask[] = [];
  let serverMembers: ServerMember[] = [];
  if (serverWs.length > 0) {
    const ids = serverWs.map((w) => w.id);
    const { data: tData, error: tErr } = await supabase
      .from("tasks")
      .select("*")
      .in("workspace_id", ids);
    if (tErr) {
      console.error("[sync] pull tasks failed", tErr);
      return;
    }
    serverTasks = (tData ?? []) as ServerTask[];
    serverMembers = await pullMembers(ids);
  }
  applyServerState(serverWs, serverTasks, serverMembers);
}

function handleTaskChange(
  payload: RealtimePostgresChangesPayload<ServerTask>
): void {
  const event = payload.eventType;
  const newRow =
    "new" in payload && payload.new && Object.keys(payload.new).length > 0
      ? (payload.new as ServerTask)
      : undefined;
  const oldRow =
    "old" in payload && payload.old && Object.keys(payload.old).length > 0
      ? (payload.old as ServerTask)
      : undefined;
  const id = newRow?.id ?? oldRow?.id;
  if (!id) return;
  if (isSelfEcho(`task:${id}`)) return;

  if (event === "DELETE" && oldRow) {
    useStore.setState((s) => ({
      tasks: s.tasks.filter((t) => t.id !== oldRow.id),
    }));
    return;
  }
  if ((event === "INSERT" || event === "UPDATE") && newRow) {
    // Vangnet bovenop RLS: alleen taken van eigen (team-)workspaces toepassen.
    // Workspace-INSERT events komen vóór hun taken (WAL-volgorde), dus een
    // nieuwe teamworkspace is hier al bekend.
    const known = useStore
      .getState()
      .workspaces.some((w) => w.id === newRow.workspace_id);
    if (!known) return;
    const local = serverToLocalTask(newRow);
    useStore.setState((s) => {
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
  payload: RealtimePostgresChangesPayload<ServerWorkspace>
): void {
  const event = payload.eventType;
  const newRow =
    "new" in payload && payload.new && Object.keys(payload.new).length > 0
      ? (payload.new as ServerWorkspace)
      : undefined;
  const oldRow =
    "old" in payload && payload.old && Object.keys(payload.old).length > 0
      ? (payload.old as ServerWorkspace)
      : undefined;
  const id = newRow?.id ?? oldRow?.id;
  if (!id) return;
  if (isSelfEcho(`ws:${id}`)) return;

  if (event === "DELETE" && oldRow) {
    useStore.setState((s) => ({
      workspaces: s.workspaces.filter((w) => w.id !== oldRow.id),
      panes: s.panes.filter((p) => p.workspaceId !== oldRow.id),
    }));
    return;
  }
  if ((event === "INSERT" || event === "UPDATE") && newRow) {
    useStore.setState((s) => {
      const existing = s.workspaces.find((w) => w.id === newRow.id);
      const merged = serverToLocalWorkspace(newRow, existing);
      if (existing) {
        return {
          workspaces: s.workspaces.map((w) =>
            w.id === merged.id ? merged : w
          ),
        };
      }
      return { workspaces: [...s.workspaces, merged] };
    });
  }
}

function handleMemberChange(
  payload: RealtimePostgresChangesPayload<ServerMember>
): void {
  const event = payload.eventType;
  const newRow =
    "new" in payload && payload.new && Object.keys(payload.new).length > 0
      ? (payload.new as ServerMember)
      : undefined;
  const oldRow =
    "old" in payload && payload.old && Object.keys(payload.old).length > 0
      ? (payload.old as ServerMember)
      : undefined;
  const id = newRow?.id ?? oldRow?.id;
  if (!id) return;
  if (isSelfEcho(`member:${id}`)) return;

  if (event === "DELETE" && oldRow) {
    useStore.setState((s) => ({
      members: s.members.filter((m) => m.id !== oldRow.id),
    }));
    return;
  }
  if ((event === "INSERT" || event === "UPDATE") && newRow) {
    // Zelfde vangnet als bij taken: alleen members van eigen workspaces.
    const known = useStore
      .getState()
      .workspaces.some((w) => w.id === newRow.workspace_id);
    if (!known) return;
    const local = serverToLocalMember(newRow);
    useStore.setState((s) => {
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

function taskFieldsChanged(a: Task, b: Task): boolean {
  return (
    a.title !== b.title ||
    a.body !== b.body ||
    a.status !== b.status ||
    a.assignedPaneId !== b.assignedPaneId ||
    a.assigneeId !== b.assigneeId ||
    a.workspaceId !== b.workspaceId
  );
}

function memberFieldsChanged(a: Member, b: Member): boolean {
  return a.name !== b.name || a.color !== b.color || a.workspaceId !== b.workspaceId;
}

function pushMemberDiffs(prev: Member[], next: Member[]): void {
  if (!supabase) return;
  const prevMap = new Map(prev.map((m) => [m.id, m]));
  const nextMap = new Map(next.map((m) => [m.id, m]));

  for (const m of next) {
    const p = prevMap.get(m.id);
    if (!p || memberFieldsChanged(p, m)) {
      markSelfPush(`member:${m.id}`);
      void supabase
        .from("members")
        .upsert(localToServerMember(m))
        .then(({ error }) => {
          if (error) console.error("[sync] push member failed", m.id, error);
        });
    }
  }
  for (const p of prev) {
    if (!nextMap.has(p.id)) {
      markSelfPush(`member:${p.id}`);
      void supabase
        .from("members")
        .delete()
        .eq("id", p.id)
        .then(({ error }) => {
          if (error) console.error("[sync] delete member failed", p.id, error);
        });
    }
  }
}

function pushTaskDiffs(prev: Task[], next: Task[]): void {
  if (!supabase) return;
  const prevMap = new Map(prev.map((t) => [t.id, t]));
  const nextMap = new Map(next.map((t) => [t.id, t]));

  for (const t of next) {
    const p = prevMap.get(t.id);
    if (!p || taskFieldsChanged(p, t)) {
      markSelfPush(`task:${t.id}`);
      void supabase
        .from("tasks")
        .upsert(localToServerTask(t))
        .then(({ error }) => {
          if (error) console.error("[sync] push task failed", t.id, error);
        });
    }
  }
  for (const p of prev) {
    if (!nextMap.has(p.id)) {
      markSelfPush(`task:${p.id}`);
      void supabase
        .from("tasks")
        .delete()
        .eq("id", p.id)
        .then(({ error }) => {
          if (error)
            console.error("[sync] delete task failed", p.id, error);
        });
    }
  }
}

function wsFieldsChanged(a: Workspace, b: Workspace): boolean {
  // cwd is bewust uitgesloten — lokaal pad, nooit gesynct. checks ook: die zijn
  // commando's voor déze machine (zie lib/checks.ts). De briefing hoort er juist
  // WEL bij; zonder deze regel zou een gewijzigde briefing nooit gepusht worden.
  return (
    a.name !== b.name ||
    a.color !== b.color ||
    (a.briefing ?? "") !== (b.briefing ?? "") ||
    (a.briefingEnabled ?? false) !== (b.briefingEnabled ?? false)
  );
}

function pushWorkspaceDiffs(
  prev: Workspace[],
  next: Workspace[],
  teamId: string
): void {
  if (!supabase) return;
  const prevMap = new Map(prev.map((w) => [w.id, w]));
  const nextMap = new Map(next.map((w) => [w.id, w]));

  for (const w of next) {
    const p = prevMap.get(w.id);
    if (!p || wsFieldsChanged(p, w)) {
      markSelfPush(`ws:${w.id}`);
      void supabase
        .from("workspaces")
        .upsert(localToServerWorkspace(w, teamId))
        .then(({ error }) => {
          if (error)
            console.error("[sync] push workspace failed", w.id, error);
        });
    }
  }
  for (const p of prev) {
    if (!nextMap.has(p.id)) {
      markSelfPush(`ws:${p.id}`);
      void supabase
        .from("workspaces")
        .delete()
        .eq("id", p.id)
        .then(({ error }) => {
          if (error)
            console.error("[sync] delete workspace failed", p.id, error);
        });
    }
  }
}

export async function startSync(): Promise<void> {
  if (running) return;
  if (startingGen === syncGeneration) return;
  const gen = syncGeneration;
  startingGen = gen;
  try {
    await startSyncInner(gen);
  } finally {
    if (startingGen === gen) startingGen = null;
  }
}

async function startSyncInner(gen: number): Promise<void> {
  const stale = () => gen !== syncGeneration;
  if (!supabase) return;
  const auth = useAuthStore.getState();
  if (!auth.currentTeamId || !auth.session) return;
  const teamId = auth.currentTeamId;

  // 1. Pull initial state
  const { data: wsData, error: wsErr } = await supabase
    .from("workspaces")
    .select("*")
    .eq("team_id", teamId);
  if (wsErr) {
    console.error("[sync] initial workspaces pull failed", wsErr);
    return;
  }
  if (stale()) return;
  const serverWs = (wsData ?? []) as ServerWorkspace[];

  const localState = useStore.getState();
  const serverEmpty = serverWs.length === 0;
  const localHasData = localState.workspaces.length > 0;
  // Migreer lokale data alléén als ze van de ingelogde gebruiker is (of van
  // vóór de eigenaar-administratie). Zonder deze check zou data van een
  // vorige gebruiker op deze machine in het team van de nieuwe gebruiker
  // geüpload worden.
  const localOwnedByUser =
    localState.ownerUserId === null ||
    localState.ownerUserId === auth.session.user.id;

  if (serverEmpty && localHasData && localOwnedByUser) {
    // Migration: lift the desktop's local snapshot up to the team
    await migrateLocalToServer(
      teamId,
      localState.workspaces,
      localState.tasks,
      localState.members
    );
    await fullPull(teamId);
  } else {
    // Server is the source of truth; pull tasks + members for the workspaces
    let serverTasks: ServerTask[] = [];
    let serverMembers: ServerMember[] = [];
    if (serverWs.length > 0) {
      const ids = serverWs.map((w) => w.id);
      const { data: tData, error: tErr } = await supabase
        .from("tasks")
        .select("*")
        .in("workspace_id", ids);
      if (tErr) {
        console.error("[sync] initial tasks pull failed", tErr);
        return;
      }
      serverTasks = (tData ?? []) as ServerTask[];
      serverMembers = await pullMembers(ids);
    }
    if (stale()) return;
    // Keep desktop members that predate member-sync: upload, then preserve.
    const uploaded = await uploadLocalOnlyMembers(
      serverMembers,
      serverWs.map((w) => w.id)
    );
    applyServerState(serverWs, serverTasks, serverMembers, uploaded);
  }

  // Custom skills sync per account (defaults stay bundled).
  await reconcileSkills(teamId);
  if (stale()) return;

  // 2. Realtime subscription
  channel = supabase
    .channel(`team:${teamId}:sync`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "workspaces",
        filter: `team_id=eq.${teamId}`,
      },
      handleWorkspaceChange
    )
    // Tasks/members kunnen niet op team gefilterd worden (alleen workspace_id,
    // en die set verandert): RLS filtert de events al server-side, en de
    // handlers negeren rijen buiten de eigen workspaces als extra vangnet.
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "tasks" },
      handleTaskChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "members" },
      handleMemberChange
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "skills",
        filter: `team_id=eq.${teamId}`,
      },
      handleSkillChange
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error("[sync] realtime subscribe error:", status);
      }
    });

  // 3. Subscribe to store mutations → push to server
  const unsubTasks = useStore.subscribe((state, prev) => {
    if (state.tasks === prev.tasks) return;
    pushTaskDiffs(prev.tasks, state.tasks);
  });
  const unsubWs = useStore.subscribe((state, prev) => {
    if (state.workspaces === prev.workspaces) return;
    pushWorkspaceDiffs(prev.workspaces, state.workspaces, teamId);
  });
  const unsubMembers = useStore.subscribe((state, prev) => {
    if (state.members === prev.members) return;
    pushMemberDiffs(prev.members, state.members);
  });
  const unsubSkills = useStore.subscribe((state, prev) => {
    if (state.skills === prev.skills) return;
    pushSkillDiffs(prev.skills, state.skills, teamId);
  });
  storeUnsubs = [unsubTasks, unsubWs, unsubMembers, unsubSkills];

  running = true;
}

export function stopSync(): void {
  if (channel) {
    void channel.unsubscribe();
    channel = null;
  }
  for (const u of storeUnsubs) u();
  storeUnsubs = [];
  recentPushes.clear();
  running = false;
  syncGeneration += 1;
}
