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
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  body: string;
  category: string;
  badge?: string;
}

export interface PersistedState {
  workspaces: Workspace[];
  panes: Pane[];
  skills: Skill[];
  activeWorkspaceId: string | null;
  version: number;
  skillsVersion?: number;
}
