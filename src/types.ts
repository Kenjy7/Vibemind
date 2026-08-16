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

// Vaste tag-vocabulaire voor het filteren/bladeren van de skill-catalogus.
// Cross-cutting: één skill draagt meestal 2–4 tags (een primair domein +
// doorsnijdende rollen). Zie SKILLS.md voor de tag → skill-index.
export const SKILL_TAGS = [
  "app", // productbreed: architectuur, SaaS-fundament, PRD, business
  "frontend", // UI, UX, design, styling, responsive, motion, a11y, forms
  "backend", // server, API, integraties, queues, webhooks, e-mail
  "database", // schema, queries, migraties, Supabase/Postgres, RLS, cache
  "security", // beveiliging, auth, tenant-isolatie, GDPR/privacy, LLM-safety
  "testing", // tests, QA, evals, debug-verificatie
  "devops", // deploy, observability, incident, cost, feature-flags
  "ai", // LLM, agents, RAG, MCP, prompt-engineering
  "growth", // onboarding/activatie, analytics, conversie
  "content", // copy, SEO/AEO, docs, i18n
  "quality", // review, audit, refactor, performance, craft
  "workflow", // proces: plannen, prompten, shippen, debuggen, postmortem
] as const;

export type SkillTag = (typeof SKILL_TAGS)[number];

export interface Skill {
  id: string;
  name: string;
  description: string;
  body: string;
  category: string;
  badge?: string;
  // Optioneel zodat door gebruikers aangemaakte skills (zonder tags) blijven
  // typechecken; alle gebundelde DEFAULT_SKILLS dragen wél tags.
  tags?: SkillTag[];
}

// Hoe een bundel z'n member-skills uitvoert.
// - "conductor": bouw één samengestelde prompt en inject die in ÉÉN pane;
//   Claude Code waaiert intern parallel uit met subagents en levert één
//   geconsolideerd rapport. Goedkoper, en de v0-default.
// - "parallel": spawn één pane per member-skill (N Claude-sessies naast
//   elkaar), plus een afsluitende synthese. Visueler, duurder; fase 2.
export type BundleMode = "conductor" | "parallel";

// Een bundel groepeert bestaande skills tot één klikbare "doe-alles"-actie
// (bv. "Pre-launch" of "Beveiliging"), terwijl elke skill los bruikbaar
// blijft. Bundels staan los van het Skill-type: een bundel BEZIT geen body,
// hij VERWIJST naar member-skills via hun id. Zie src/lib/bundles.ts +
// BUNDLES.md voor het runtime-ontwerp.
export interface Bundle {
  id: string; // "bundle-prelaunch"
  name: string; // "Pre-launch"
  description: string; // NL — wanneer inzetten
  badge?: string; // "LAUNCH"
  tags?: SkillTag[]; // voor filteren/bladeren, net als skills
  mode: BundleMode;
  // Member-skills in uitvoeringsvolgorde (vibe-* ids uit DEFAULT_SKILLS).
  skillIds: string[];
  // Optionele dirigent-skill wiens body de run leidt (bv. vibe-golive voor
  // Pre-launch, vibe-ultraguard voor de review-bundel). Staat normaal óók in
  // skillIds; de prompt-builder zet 'm vooraan als kader.
  conductorSkillId?: string;
  // Optionele run-instructie die de standaard "waaier parallel uit"-aanpak
  // overschrijft. Nodig voor bundels die een VOLGORDE zijn i.p.v. een set
  // lenzen (bv. eerst plannen → dan bouwen → dan reviewen).
  runNote?: string;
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
