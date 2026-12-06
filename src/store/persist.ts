import { invoke, isTauri } from "../lib/tauri";
import type { Flow, PanePreset, PersistedState, Skill, Task } from "../types";
import { useStore, FLOWS_VERSION, SKILLS_VERSION } from "./index";
import { deleteSkill, listSkills, saveSkill } from "../lib/skillsApi";
import { listTasks, saveTasks } from "../lib/tasksApi";
import { listPresets, savePresets } from "../lib/presetsApi";
import { clearAllPaneBuffers } from "../lib/paneBuffer";
import { listFlows, saveFlows } from "../lib/runsApi";
import { DEFAULT_FLOWS } from "../lib/flows";
import { purgeRuns } from "./runs";

export async function loadPersisted(): Promise<PersistedState | null> {
  try {
    const raw = await invoke<unknown>("load_state");
    if (!raw || typeof raw !== "object") return null;
    return raw as PersistedState;
  } catch (err) {
    console.error("loadPersisted failed", err);
    return null;
  }
}

// Decide which skills the app should boot with: read disk, migrate from legacy
// JSON if needed, and seed any defaults the user hasn't seen yet.
export async function bootstrapSkills(
  persisted: PersistedState | null
): Promise<Skill[]> {
  // On the web there's no disk-backed skill store; show the bundled defaults
  // so the panel renders instead of crashing on the Tauri invoke.
  if (!isTauri()) {
    const { DEFAULT_SKILLS } = await import("../lib/skills");
    return DEFAULT_SKILLS;
  }
  let disk = await listSkills();

  // Legacy migration: previous versions stored skills inside vibemind.json.
  // On the first launch with disk-backed skills, lift them onto disk so the
  // user keeps all their custom skills and edits.
  if (disk.length === 0 && persisted?.skills && persisted.skills.length > 0) {
    for (const skill of persisted.skills) {
      try {
        await saveSkill(skill);
      } catch (err) {
        console.error("legacy skill migration failed", skill.id, err);
      }
    }
    disk = await listSkills();
  }

  // Seed defaults when: (a) the version bumped, or (b) the disk is empty
  // (covers first-ever launch and recovery if seeding/migration failed before).
  const versionMismatch = persisted?.skillsVersion !== SKILLS_VERSION;
  if (versionMismatch || disk.length === 0) {
    const existingIds = new Set(disk.map((s) => s.id));
    const { DEFAULT_SKILLS } = await import("../lib/skills");
    let wroteAny = false;
    for (const skill of DEFAULT_SKILLS) {
      if (!existingIds.has(skill.id)) {
        try {
          await saveSkill(skill);
          wroteAny = true;
        } catch (err) {
          console.error("default skill seed failed", skill.id, err);
        }
      }
    }

    // Prune defaults that were removed from the library in a version bump.
    // Custom user skills get nanoid ids (no "vibe-" prefix) and are never
    // touched; only seeded defaults (vibe-*) that are absent from the current
    // DEFAULT_SKILLS are deleted, so removals actually reach existing installs.
    const defaultIds = new Set(DEFAULT_SKILLS.map((s) => s.id));
    let prunedAny = false;
    for (const s of disk) {
      if (s.id.startsWith("vibe-") && !defaultIds.has(s.id)) {
        try {
          await deleteSkill(s.id);
          prunedAny = true;
        } catch (err) {
          console.error("stale default skill prune failed", s.id, err);
        }
      }
    }

    if (wroteAny || prunedAny) disk = await listSkills();
  }

  return disk;
}

// Wis de lokale caches die van een ándere gebruiker zijn: taken, custom
// skills (team-data; staan voor de eigenaar veilig op de server) en alle
// terminal-scrollback-buffers. De gebundelde default-skills blijven staan.
// vibemind.json zelf wordt daarna overschreven door autosave met de lege,
// nieuw-geclaimde staat.
export async function purgeLocalUserData(): Promise<void> {
  try {
    await saveTasks([]);
  } catch (err) {
    console.error("purge: clearing tasks failed", err);
  }
  try {
    const disk = await listSkills();
    await Promise.all(
      disk
        .filter((s) => !s.id.startsWith("vibe-"))
        .map((s) => deleteSkill(s.id).catch(() => undefined))
    );
  } catch (err) {
    console.error("purge: clearing skills failed", err);
  }
  try {
    await clearAllPaneBuffers();
  } catch (err) {
    console.error("purge: clearing pane buffers failed", err);
  }
  // Runs bevatten output-snapshots van terminals — die horen bij één gebruiker.
  try {
    await purgeRuns();
  } catch (err) {
    console.error("purge: clearing runs failed", err);
  }
  // Eigen flows zijn werkdata van de vorige gebruiker; ingebouwde blijven.
  try {
    const disk = await listFlows();
    await saveFlows(disk.filter((f) => f.builtin));
  } catch (err) {
    console.error("purge: clearing flows failed", err);
  }
}

/**
 * Welke flows de app moet laden: schijf lezen, en de ingebouwde seeden/prunen bij
 * een FLOWS_VERSION-bump. Zelfde discipline als bootstrapSkills — nieuwe
 * `flow-*`-ids erbij, verwijderde eruit, eigen flows onaangeroerd.
 */
export async function bootstrapFlows(
  persisted: PersistedState | null
): Promise<Flow[]> {
  if (!isTauri()) return DEFAULT_FLOWS;

  let disk: Flow[] = [];
  try {
    disk = await listFlows();
  } catch (err) {
    console.error("bootstrapFlows: read failed", err);
  }

  const versionMismatch = persisted?.flowsVersion !== FLOWS_VERSION;
  if (!versionMismatch && disk.length > 0) return disk;

  const builtinIds = new Set(DEFAULT_FLOWS.map((f) => f.id));
  // Eigen flows hebben geen flow-*-id en blijven altijd staan.
  const custom = disk.filter((f) => !f.builtin && !builtinIds.has(f.id));
  // Ingebouwde flows worden overschreven met de huidige definitie, zodat
  // verbeteringen aan de stappen ook op een bestaande install landen.
  const next = [...DEFAULT_FLOWS, ...custom];
  try {
    await saveFlows(next);
  } catch (err) {
    console.error("bootstrapFlows: seeding failed", err);
  }
  return next;
}

export async function bootstrapTasks(): Promise<Task[]> {
  try {
    return await listTasks();
  } catch (err) {
    console.error("bootstrapTasks failed", err);
    return [];
  }
}

const DEFAULT_PRESETS: PanePreset[] = [
  {
    id: "claude",
    label: "Claude",
    command: "claude",
    color: "#34d399",
    description: "Anthropic Claude Code CLI",
  },
  {
    id: "shell",
    label: "Shell",
    command: "",
    color: "#60a5fa",
    description: "Plain zsh terminal",
  },
  {
    id: "aider-gpt4",
    label: "Aider · GPT-4o",
    command: "aider --model gpt-4o",
    color: "#a78bfa",
    description: "Aider with OpenAI GPT-4o (needs OPENAI_API_KEY env)",
  },
  {
    id: "aider-deepseek",
    label: "Aider · DeepSeek",
    command: "aider --model deepseek/deepseek-chat",
    color: "#f472b6",
    description: "Aider with DeepSeek (needs DEEPSEEK_API_KEY env)",
  },
  {
    id: "ollama-llama3",
    label: "Ollama · Llama 3",
    command: "ollama run llama3",
    color: "#22d3ee",
    description: "Local Ollama (no API key)",
  },
];

export async function bootstrapPresets(): Promise<PanePreset[]> {
  try {
    let presets = await listPresets();
    if (presets.length === 0) {
      // First run: seed defaults
      await savePresets(DEFAULT_PRESETS);
      presets = DEFAULT_PRESETS;
    }
    return presets;
  } catch (err) {
    console.error("bootstrapPresets failed", err);
    return DEFAULT_PRESETS;
  }
}

let saveTimer: number | null = null;
let lastSerialized = "";

type SaveListener = (info: { ok: boolean; at: number; error?: unknown }) => void;
const listeners = new Set<SaveListener>();

export function onSaveEvent(fn: SaveListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

async function performSave(): Promise<boolean> {
  const snapshot = useStore.getState().snapshot();
  const serialized = JSON.stringify(snapshot);
  if (serialized === lastSerialized) return false;
  try {
    await invoke("save_state", { state: snapshot });
    lastSerialized = serialized;
    listeners.forEach((fn) => fn({ ok: true, at: Date.now() }));
    return true;
  } catch (err) {
    console.error("save_state failed", err);
    listeners.forEach((fn) => fn({ ok: false, at: Date.now(), error: err }));
    throw err;
  }
}

/**
 * Force an immediate save, cancelling any pending debounced save.
 * Use after critical user actions (add/edit/delete skill, etc.) so the change
 * is on disk before the user can quit the app.
 */
export async function saveNow(): Promise<void> {
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  await performSave();
}

export function startAutosave() {
  return useStore.subscribe((state) => {
    if (!state.hydrated) return;
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      performSave().catch(() => undefined);
    }, 250);
  });
}
