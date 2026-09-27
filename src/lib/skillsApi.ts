import { invoke } from "./tauri";
import { SKILL_TAGS, type Skill, type SkillTag } from "../types";

const KNOWN_TAGS = new Set<string>(SKILL_TAGS);

export async function listSkills(): Promise<Skill[]> {
  const raw = await invoke<(Omit<Skill, "tags"> & { tags?: string[] })[]>(
    "list_skills"
  );
  // Rust bewaart tags als losse strings; het vocabulaire staat in types.ts. Filter
  // hier, zodat een tag die uit een oud bestand of een handmatige edit komt de
  // UI-filters niet vervuilt.
  return raw.map((s) => {
    const tags = (s.tags ?? []).filter((t): t is SkillTag => KNOWN_TAGS.has(t));
    return tags.length > 0 ? { ...s, tags } : { ...s, tags: undefined };
  });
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
