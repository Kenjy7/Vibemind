export type TaskStatus = "todo" | "doing" | "review" | "done";

// A person on the team, scoped to a workspace. Tasks can be assigned to one so
// everyone knows who owns what. Syncs with the desktop app via the members table.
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
  assigneeId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Workspace {
  id: string;
  name: string;
  color: string;
  cwd: string | null;
}

export interface TeamMembership {
  id: string;
  name: string;
  role: string;
}
