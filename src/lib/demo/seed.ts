// Seed-data voor de demo-modus. Wordt via demoInvoke("load_state" / "load_tasks")
// teruggegeven, zodat de app meteen ingelogd én gevuld opent: workspaces met
// live panes, een team en een Kanban-bord met taken. Gebruikt alleen types en
// een lokale layout-helper, zodat er geen import-cycle met de store ontstaat.

import type { MosaicNode } from "react-mosaic-component";

import type { Member, PersistedState, Task, Workspace } from "../../types";

// Lokale mini-versie van buildGridLayout (één rij) — bewust gedupliceerd om
// import van store/index (en de bijhorende cycle via terminals→pty→tauri→demo)
// te vermijden. Voor de demo volstaan rij-layouts.
function rowLayout(ids: string[]): MosaicNode<string> | null {
  if (ids.length === 0) return null;
  if (ids.length === 1) return ids[0];
  const [first, ...rest] = ids;
  return {
    direction: "row",
    first,
    second: rowLayout(rest) as MosaicNode<string>,
    splitPercentage: 100 / ids.length,
  };
}

const ACME = "ws-acme";
const API = "ws-api";
const MOBILE = "ws-mobile";

const ACME_PANES = ["p-acme-1", "p-acme-2"];
const API_PANES = ["p-api-1"];

const WORKSPACES: Workspace[] = [
  {
    id: ACME,
    name: "acme-web",
    cwd: "~/code/acme-web",
    color: "#60a5fa",
    paneIds: ACME_PANES,
    layout: rowLayout(ACME_PANES),
  },
  {
    id: API,
    name: "api-server",
    cwd: "~/code/api-server",
    color: "#34d399",
    paneIds: API_PANES,
    layout: rowLayout(API_PANES),
  },
  {
    id: MOBILE,
    name: "mobile-app",
    cwd: "~/code/mobile-app",
    color: "#a78bfa",
    paneIds: [],
    layout: null,
  },
];

const PANES = [
  { id: "p-acme-1", workspaceId: ACME, title: "Claude", command: "claude" },
  { id: "p-acme-2", workspaceId: ACME, title: "Claude", command: "claude" },
  { id: "p-api-1", workspaceId: API, title: "Claude", command: "claude" },
].map((p) => ({ ...p, ptyId: null, exited: false, respawnNonce: 0 }));

const MEMBERS: Member[] = [
  { id: "m-kenjy", workspaceId: ACME, name: "Kenjy", color: "#60a5fa" },
  { id: "m-lina", workspaceId: ACME, name: "Lina", color: "#34d399" },
  { id: "m-sam", workspaceId: ACME, name: "Sam", color: "#f59e0b" },
];

// Demo-build is dev-only (zie isDemo); Date.now is hier toegestaan.
const now = Date.now();
const min = 60_000;

const TASKS: Task[] = [
  task("t-1", "Add password reset flow", "Implement the forgot-password email + reset token flow.", "todo", null, "m-kenjy", 9),
  task("t-2", "Dark mode toggle", "Add a theme switcher in settings, persist the choice.", "todo", null, null, 8),
  task("t-3", "Refactor auth module", "Convert auth/login.ts to async/await and add typed errors.", "doing", "p-acme-1", "m-kenjy", 7),
  task("t-4", "Onboarding empty states", "Friendlier copy + illustration when a workspace has no panes.", "doing", null, "m-lina", 6),
  task("t-5", "Checkout coupon bug", "Cart total wrong when a coupon is applied — discount before tax.", "review", null, "m-lina", 4),
  task("t-6", "Upgrade to React 19", "Bump React + types, fix the few breaking changes.", "done", null, "m-sam", 2),
];

function task(
  id: string,
  title: string,
  body: string,
  status: Task["status"],
  assignedPaneId: string | null,
  assigneeId: string | null,
  ageMin: number
): Task {
  const t = now - ageMin * min;
  return {
    id,
    workspaceId: ACME,
    title,
    body,
    status,
    assignedPaneId,
    assigneeId,
    createdAt: t,
    updatedAt: t,
  };
}

export function demoPersistedState(): PersistedState {
  return {
    workspaces: WORKSPACES,
    panes: PANES,
    skills: [],
    members: MEMBERS,
    activeWorkspaceId: ACME,
    version: 1,
    // Hoge waarde: forceert geen skill-reseed (bootstrapSkills wordt in demo
    // sowieso kortgesloten naar DEFAULT_SKILLS).
    skillsVersion: 9999,
    ownerUserId: DEMO_USER_ID,
  };
}

export function demoTasks(): Task[] {
  return TASKS;
}

export const DEMO_USER_ID = "demo-user";
