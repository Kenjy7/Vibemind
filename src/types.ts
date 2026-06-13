import type { MosaicNode } from "react-mosaic-component";

export type PaneId = string;

export interface Workspace {
  id: string;
  name: string;
  cwd: string;
  color: string;
  layout: MosaicNode<PaneId> | null;
  paneIds: PaneId[];
}

export interface Pane {
  id: PaneId;
  workspaceId: string;
  title: string;
  command: string;
  ptyId: string | null;
  exited: boolean;
  // Bumped to force the PTY to respawn (used by the resume button). Not persisted.
  respawnNonce: number;
}

export interface PanePreset {
  id: string;
  label: string;
  command: string;     // shell command (empty = plain shell)
  color: string;       // hex
  description?: string;
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  body: string;
  category: string;
  badge?: string;
}

export type TaskStatus = "todo" | "doing" | "review" | "done";

// A person on the team. Tasks can be assigned to a member so everyone knows
// what they're responsible for. Distinct from a Pane (a terminal session).
// Members are scoped to a workspace — each project has its own team.
export interface Member {
  id: string;
  workspaceId: string;
  name: string;
  color: string;
}

export interface Task {
  id: string;
  workspaceId: string;
  title: string;
  body: string;
  status: TaskStatus;
  assignedPaneId: string | null;
  // Person responsible for this task (Member.id), or null if unassigned.
  assigneeId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface PersistedState {
  workspaces: Workspace[];
  panes: Pane[];
  skills: Skill[];
  members: Member[];
  activeWorkspaceId: string | null;
  version: number;
  skillsVersion?: number;
  // Supabase user-id van wie deze lokale cache is. Logt een ándere gebruiker
  // in op deze machine, dan wordt de cache gewist i.p.v. ingeladen — data is
  // per gebruiker gescheiden, delen gaat uitsluitend via teams (Supabase).
  ownerUserId?: string | null;
}
