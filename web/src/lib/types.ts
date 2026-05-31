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
