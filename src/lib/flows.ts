import { getBundleSkills } from "./bundles";
import type { Bundle, Flow, FlowStep, Skill } from "../types";

// Flows: een bundel is één samengestelde mega-prompt, een flow is een échte
// pipeline. Stap voor stap injecteren, doorgaan zodra de pane klaar is, met
// goedkeuringspoorten ertussen.
//
// Waarom dit naast bundels bestaat en niet in plaats ervan: de conductor-prompt
// van een bundel is voor een waaier van lenzen goedkoper en prima. Maar
// `bundle-feature` en `bundle-incident` zijn in werkelijkheid volgordes — dat
// staat nu met een `runNote` in één prompt gepropt, wat erop neerkomt dat je de
// agent vráágt om zich aan een volgorde te houden in plaats van hem te
// garanderen. Een flow garandeert hem.

export const FLOW_STEP_LABELS: Record<FlowStep["kind"], string> = {
  skill: "Skill",
  bundle: "Bundel",
  prompt: "Prompt",
  check: "Controle",
  gate: "Poort",
};

// Ingebouwde flows. `flow-*`-ids zijn van ons en worden bij een
// FLOWS_VERSION-bump geseed/overschreven; eigen flows krijgen een nanoid en
// blijven altijd staan (zelfde regel als skills).
//
// De stap-ids zijn bewust vaste, leesbare strings en geen nanoid: ze staan in
// `flows.json` en in FlowRun.runIds, dus ze moeten stabiel zijn over herstarts
// en installs heen. Een gegenereerd id zou bij elke start anders zijn.
export const DEFAULT_FLOWS: Flow[] = [
  {
    id: "flow-vibe-lus",
    name: "Vibe loop",
    description:
      "The standard loop for non-trivial work: a plan first, you approve it, then the build, and only then the build check and review. Trigger for any feature that touches more than one file.",
    badge: "LUS",
    tags: ["workflow", "quality"],
    builtin: true,
    steps: [
      { id: "lus-plan", kind: "skill", ref: "vibe-architect", label: "Plan", target: "same" },
      { id: "lus-gate", kind: "gate", label: "Approve plan", target: "same" },
      {
        id: "lus-bouw",
        kind: "prompt",
        label: "Build",
        target: "same",
        prompt:
          "Implement the plan you just produced. Work in small, verifiable steps. Do not refactor anything the plan did not call for. When you are done, list every file you changed with a one-line reason.",
      },
      {
        id: "lus-check",
        kind: "check",
        label: "Build + types",
        target: "same",
        requirePass: true,
      },
      { id: "lus-review", kind: "skill", ref: "vibe-review", label: "Review", target: "same" },
    ],
  },
  {
    id: "flow-feature",
    name: "Feature end-to-end",
    description:
      "From idea to reviewed code, with a gate after the plan and a green build before the review. Trigger at the start of a feature you want to finish in one session.",
    badge: "FEATURE",
    tags: ["workflow", "app"],
    builtin: true,
    steps: [
      { id: "feat-prd", kind: "skill", ref: "vibe-prd", label: "Sharpen scope", target: "same" },
      { id: "feat-plan", kind: "skill", ref: "vibe-architect", label: "Plan", target: "same" },
      { id: "feat-gate", kind: "gate", label: "Approve plan", target: "same" },
      {
        id: "feat-bouw",
        kind: "prompt",
        label: "Build",
        target: "same",
        prompt:
          "Implement the approved plan. Keep each commit-sized change coherent. Stop and ask if the plan turns out to be wrong rather than improvising a different design.",
      },
      {
        id: "feat-check",
        kind: "check",
        label: "Build + types",
        target: "same",
        requirePass: true,
      },
      { id: "feat-test", kind: "skill", ref: "vibe-test", label: "Tests", target: "same" },
      {
        id: "feat-guard",
        kind: "skill",
        ref: "vibe-ultraguard",
        label: "Deep review",
        target: "same",
      },
    ],
  },
  {
    id: "flow-incident",
    name: "Incident & follow-up",
    description:
      "Stabilise first, understand later: stabilise → diagnose → monitoring → postmortem. Trigger during or right after an outage.",
    badge: "INCIDENT",
    tags: ["devops", "workflow"],
    builtin: true,
    steps: [
      { id: "inc-stab", kind: "skill", ref: "vibe-incident", label: "Stabilise", target: "same" },
      { id: "inc-gate", kind: "gate", label: "Is it stable?", target: "same" },
      { id: "inc-diag", kind: "skill", ref: "vibe-debug", label: "Diagnose", target: "same" },
      { id: "inc-check", kind: "check", label: "Build + types", target: "same" },
      {
        id: "inc-mon",
        kind: "skill",
        ref: "vibe-observability",
        label: "Monitoring",
        target: "same",
      },
      {
        id: "inc-post",
        kind: "skill",
        ref: "vibe-postmortem",
        label: "Postmortem",
        target: "same",
      },
    ],
  },
  {
    id: "flow-prelaunch",
    name: "Pre-launch (steps)",
    description:
      "The pre-launch check as a sequence instead of one mega-prompt, with a green build as a gate. Trigger right before a launch or the first paying customer.",
    badge: "LAUNCH",
    tags: ["app", "security", "devops"],
    builtin: true,
    steps: [
      {
        id: "pre-golive",
        kind: "skill",
        ref: "vibe-golive",
        label: "Go/no-go checklist",
        target: "same",
      },
      { id: "pre-sec", kind: "skill", ref: "vibe-security", label: "Security", target: "same" },
      { id: "pre-harden", kind: "skill", ref: "vibe-harden", label: "Hardening", target: "same" },
      {
        id: "pre-check",
        kind: "check",
        label: "Build + types",
        target: "same",
        requirePass: true,
      },
      { id: "pre-gate", kind: "gate", label: "Blockers fixed?", target: "same" },
      { id: "pre-deploy", kind: "skill", ref: "vibe-deploy", label: "Deploy plan", target: "same" },
    ],
  },
];

/**
 * Maak van een bundel een stap-pipeline: één stap per member-skill, de dirigent
 * vooraan, en een synthesestap achteraan.
 *
 * Hiermee krijgt elke bundel gratis een flow-variant, zonder dat er één nieuwe
 * prompt geschreven hoeft te worden — en het vult tegelijk de twee open punten
 * uit BUNDLES.md §8: klik-om-te-spawnen en de parallel-modus.
 */
export function flowFromBundle(bundle: Bundle, skills: Skill[]): Flow {
  const members = getBundleSkills(bundle, skills);
  const steps: FlowStep[] = members.map((s) => ({
    id: `s-${s.id}`,
    kind: "skill" as const,
    ref: s.id,
    label: s.name,
    target: "same" as const,
  }));
  // Een volgorde-bundel heeft een poort na de eerste stap nodig; een waaier van
  // lenzen niet.
  if (bundle.runNote && steps.length > 1) {
    steps.splice(1, 0, {
      id: "s-gate",
      kind: "gate",
      label: "Approve first step",
      target: "same",
    });
  }
  steps.push({
    id: "s-synthese",
    kind: "prompt",
    label: "Synthesis",
    target: "same",
    prompt: SYNTHESIS_PROMPT,
  });
  return {
    id: `flow-from-${bundle.id}`,
    name: `${bundle.name} (steps)`,
    description: bundle.description,
    badge: bundle.badge,
    tags: bundle.tags,
    steps,
    builtin: false,
  };
}

const SYNTHESIS_PROMPT = `Consolidate everything from the previous steps into one report.

- Deduplicate findings that several steps raised.
- Prioritise as P0 (blocks shipping), P1 (fix this week), P2 (backlog).
- State explicitly which steps did not apply to this codebase, and why.
- Cite evidence as file:line for every finding.

End with exactly one verdict line: SHIP or DO NOT SHIP, plus the single most important reason.`;

/** De prompt van één stap, uit de live skills (dus inclusief eigen edits). */
export function buildStepPrompt(
  s: FlowStep,
  skills: Skill[],
  bundlePrompt?: (bundleId: string) => string | null
): string | null {
  switch (s.kind) {
    case "skill": {
      const skill = skills.find((k) => k.id === s.ref);
      return skill ? skill.body : null;
    }
    case "bundle":
      return s.ref && bundlePrompt ? bundlePrompt(s.ref) : null;
    case "prompt":
      return s.prompt ?? null;
    // Poorten en controles injecteren niets.
    case "check":
    case "gate":
      return null;
  }
}

/** Hoeveel tekens gaat deze flow in totaal injecteren? Voor de kostenhint. */
export function flowPromptChars(flow: Flow, skills: Skill[]): number {
  return flow.steps.reduce((total, s) => {
    const prompt = buildStepPrompt(s, skills);
    return total + (prompt?.length ?? 0);
  }, 0);
}

/** Stappen die daadwerkelijk een prompt injecteren. */
export function injectingSteps(flow: Flow): FlowStep[] {
  return flow.steps.filter((s) => s.kind !== "gate" && s.kind !== "check");
}
