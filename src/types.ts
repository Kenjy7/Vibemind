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

export interface Task {
  id: string;
  workspaceId: string;
  title: string;
  body: string;
  status: TaskStatus;
  assignedPaneId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface PersistedState {
  workspaces: Workspace[];
  panes: Pane[];
  skills: Skill[];
  activeWorkspaceId: string | null;
  version: number;
  skillsVersion?: number;
}
