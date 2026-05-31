import { invoke } from "@tauri-apps/api/core";
import type { Task } from "../types";

export async function listTasks(): Promise<Task[]> {
  const raw = await invoke<unknown>("load_tasks");
  if (!Array.isArray(raw)) return [];
  return raw as Task[];
}

export function saveTasks(tasks: Task[]): Promise<void> {
  return invoke("save_tasks", { tasks });
}
