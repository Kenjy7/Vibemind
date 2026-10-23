import type { MosaicNode } from "react-mosaic-component";

export type PaneId = string;

// Eén verificatie-commando van een project ("pnpm build", "tsc --noEmit"). Draait
// ná een run via run_check (niet in een PTY — die geeft geen exit code terug).
export interface WorkspaceCheck {
  id: string;
  label: string;
  command: string;
  enabled: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  cwd: string;
  color: string;
  layout: MosaicNode<PaneId> | null;
  paneIds: PaneId[];
  // Projectbriefing: stack/conventies/do-nots die vóór elke geïnjecteerde prompt
  // meegaan zolang briefingEnabled aan staat. Synct via Supabase (project-niveau,
  // dus teambreed nuttig) — in tegenstelling tot cwd, dat per machine verschilt.
  briefing?: string;
  briefingEnabled?: boolean;
  checks?: WorkspaceCheck[];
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
  flowsVersion?: number;
  // Supabase user-id van wie deze lokale cache is. Logt een ándere gebruiker
  // in op deze machine, dan wordt de cache gewist i.p.v. ingeladen — data is
  // per gebruiker gescheiden, delen gaat uitsluitend via teams (Supabase).
  ownerUserId?: string | null;
}

// ---- Runs ---------------------------------------------------------------
// Een Run is één beurt werk in een pane: de geïnjecteerde prompt, wat de agent
// eruit produceerde, of de build daarna nog groen was, en het git-terugdraaipunt
// van vlak ervoor. Het is het object waar het journaal, het veiligheidsnet, de
// verificatie en de flows allemaal aan hangen.

export type RunSource = "skill" | "bundle" | "task" | "flow" | "manual";

export type RunStatus =
  | "injected" // prompt staat in de pane (nog niet verstuurd)
  | "working" // pane produceert output
  | "idle" // pane stil → deze beurt is klaar
  | "verifying"
  | "passed"
  | "failed"
  | "cancelled";

export interface RunVerify {
  checkId: string;
  label: string;
  command: string;
  // null = timeout of niet kunnen starten.
  code: number | null;
  ok: boolean;
  durationMs: number;
  timedOut: boolean;
  // Laatste ~4k tekens stdout+stderr, genoeg om de fout te zien.
  tail: string;
  ranAt: number;
}

export interface RunDiffStat {
  files: number;
  insertions: number;
  deletions: number;
}

export interface Run {
  id: string;
  workspaceId: string;
  paneId: PaneId;
  source: RunSource;
  // skill/bundle/task/flow-id, of null bij een losse prompt.
  sourceId: string | null;
  label: string;
  // De volledige prompt staat op schijf (runs/<id>.prompt.txt); hier alleen de
  // maat, zodat runs.json klein blijft.
  promptChars: number;
  startedAt: number;
  endedAt: number | null;
  status: RunStatus;
  // Sha op refs/vibemind/checkpoints/<runId>, of null (geen git / uitgezet /
  // buiten het tijdsbudget).
  checkpoint: string | null;
  // Snapshot van de werkmap op het moment dat de run stil viel
  // (refs/vibemind/checkpoints/<runId>-end). De diff van een run is
  // checkpoint → endCheckpoint, zodat werk van later of van een andere pane er
  // niet in sijpelt. Ontbreekt bij runs van vóór beta.5 of zonder git.
  endCheckpoint?: string | null;
  // Is deze run een "fix de rode controle"-poging? Dan wijst fixOf naar de run
  // die faalde en telt fixAttempt hoeveelste poging in de keten dit is.
  fixOf?: string | null;
  fixAttempt?: number;
  // HEAD bij de start — het anker voor de diff-weergave.
  headAtStart: string | null;
  verify: RunVerify[];
  diff: RunDiffStat | null;
  // Output-snapshot staat in runs/<id>.txt.
  hasOutput: boolean;
  // Laatste ~1500 tekens van die snapshot, zodat zoeken en de rij-preview niet
  // voor elke run de schijf op hoeven.
  outputTail: string;
  flowRunId: string | null;
  stepIndex: number | null;
  rating: "up" | "down" | null;
  note: string | null;
}

// ---- Flows --------------------------------------------------------------
// Waar een bundel één samengestelde mega-prompt is, is een flow een échte
// pipeline: stap voor stap injecteren, doorgaan zodra de pane idle is, met
// optionele goedkeuringspoorten ertussen. Zie RUNS.md.

export type FlowStepKind = "skill" | "bundle" | "prompt" | "check" | "gate";

export interface FlowStep {
  id: string;
  kind: FlowStepKind;
  label: string;
  // kind "skill" | "bundle" → het id van de skill/bundel.
  ref?: string;
  // kind "prompt" → letterlijke prompttekst.
  prompt?: string;
  // kind "check" → welke WorkspaceCheck er moet draaien.
  checkId?: string;
  // Draait de stap in dezelfde pane of in een verse?
  target: "same" | "new";
  // Alleen doorgaan als de vorige check groen was.
  requirePass?: boolean;
}

export interface Flow {
  id: string;
  name: string;
  description: string;
  badge?: string;
  tags?: SkillTag[];
  steps: FlowStep[];
  // false = door de gebruiker gemaakt; die worden nooit geprund bij een
  // FLOWS_VERSION-bump (zelfde regel als custom skills).
  builtin: boolean;
}

export type FlowRunStatus =
  | "running"
  | "waiting-gate"
  | "done"
  | "failed"
  | "cancelled";

export interface FlowRun {
  id: string;
  flowId: string;
  workspaceId: string;
  stepIndex: number;
  status: FlowRunStatus;
  // Eén Run-id per uitgevoerde stap.
  runIds: string[];
  paneId: PaneId | null;
  startedAt: number;
  endedAt: number | null;
}
