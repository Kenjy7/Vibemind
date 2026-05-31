import { invoke } from "@tauri-apps/api/core";
import type { Skill } from "../types";

export function listSkills(): Promise<Skill[]> {
  return invoke<Skill[]>("list_skills");
}

export function saveSkill(skill: Skill): Promise<void> {
  return invoke("save_skill", { skill });
}

export function deleteSkill(id: string): Promise<void> {
  return invoke("delete_skill", { id });
}

export function clearSkills(): Promise<void> {
  return invoke("clear_skills");
}
