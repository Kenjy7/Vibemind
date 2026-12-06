# Bundles: design (v0)

> A **bundle** is one clickable "do it all" action that combines several existing
> skills in one run (for example **Pre-launch** or **Security**), while every skill
> stays usable on its own. This document describes the data model, the runtime and
> the UI hooks, with **Pre-launch** as a fully worked example.

## 1. Why bundles (and not an auto-brain)

The alternative, a smart router that decides by itself which of the 67 skills
should fire, is expensive and guesswork. A bundle is the pragmatic version: **you
pick the package, the package runs the right skills.** Predictable, opt-in and
cheap to build, because the [tags](./SKILLS.md) already provide the grouping.

## 2. How a skill runs today (the basis)

Vibemind is not an agent runtime; it is a launcher around Claude Code terminal panes.

- A **pane** is a terminal with a Claude Code session.
- **Running a skill** means `injectSkill(paneId, skill.body)` pastes the expert
  prompt into that session (`src/lib/terminals.ts`), triggered by drag and drop in
  `src/App.tsx` (`handleDragEnd`).

A bundle builds on exactly this primitive: it injects prompt(s) into pane(s).

## 3. Data model

Added in `src/types.ts`:

```ts
export type BundleMode = "conductor" | "parallel";

export interface Bundle {
  id: string;              // "bundle-prelaunch"
  name: string;            // "Pre-launch"
  description: string;     // when to use it
  badge?: string;          // "LAUNCH"
  tags?: SkillTag[];       // filter and browse, like skills
  mode: BundleMode;
  skillIds: string[];      // member skills (vibe-* ids), in order
  conductorSkillId?: string; // optional conductor skill (leads the run)
  runNote?: string;        // replaces "fan out in parallel" (see §4)
}
```

A bundle **has no body of its own**; it refers to member skills by id. The
definitions live in `src/lib/bundles.ts` as `DEFAULT_BUNDLES` (same pattern as
`DEFAULT_SKILLS`). The prompt is only assembled at run time.

## 4. The two runtime modes

### Conductor (v0 default): one pane, Claude fans out internally
`buildBundlePrompt(bundle)` assembles **one** prompt:

```
# Bundle: <name> + when to use it
+ instruction: work in parallel through subagents, dedupe, confidence score, one report
## Frame / conductor: <conductor skill body>      (e.g. VibeGoLive's checklist)
## Lens 1..N: <each member: name + description + body>
## Synthesis (required): dedupe, P0/P1/P2, skip lenses that do not apply, one verdict
```

That text goes into one pane through `injectSkill(paneId, prompt)`. Claude Code
does the parallel fan-out itself with its Task/subagent tools: the "300 agents"
experience, but controlled and summarised in one report.

**Sequence bundles (`runNote`).** Not every bundle is a fan-out. "Feature
end-to-end" is a *pipeline* (plan, wait for a go, build, only then review) and so
is "Incident & follow-up" (stabilise, diagnose, monitoring, postmortem). Those
bundles set `runNote`, and `buildBundlePrompt` uses it to replace the standard
parallel instruction in the header. The rest of the prompt (frame, lenses,
synthesis) stays the same.

- **Upside:** simple, one session, reuses the existing injection primitive as is.
- **Cost:** the prompt is large. Pre-launch is about **60k characters (~15k
  tokens)**, the sum of its member bodies. Workable for Claude Code, but this is
  deliberately the heavy, thorough mode.

### Parallel (phase 2): one pane per skill plus a synthesis pane
For each member: `addPane(workspaceId, { title: skill.name })`, wait until the pty
is ready, then `injectSkill(pane.id, skill.body)`. Plus a final synthesis pane that
collects the outputs.

- **Upside:** visual ("watch all your experts work at once"), each pane only gets
  one body (~6k characters) instead of the sum.
- **Cost and complexity:** N sessions at once (N× tokens), the **timing** has to be
  solved (the pty must exist before `injectSkill`) and the outputs have to be
  collected for the synthesis. That is why it is phase 2, not v0.

## 5. Pre-launch: full example

Definition (`src/lib/bundles.ts`):

| Field | Value |
|---|---|
| id | `bundle-prelaunch` · badge `LAUNCH` · mode `conductor` |
| conductor | `vibe-golive` (the go/no-go checklist) |
| members | golive, harden, security, tenant-test, multitenant, auth, gdpr, supabase, deploy, and more |
| tags | `app`, `security`, `devops` |

**What happens on "Run":**
1. `buildBundlePrompt(prelaunch)` gives a frame (VibeGoLive's checklist), then the
   lenses (hardening, bug hunt, tenant isolation tests, RLS audit, auth, GDPR,
   Supabase, deploy), closed with the synthesis instruction.
2. It is injected into one pane. Claude walks the GoLive checklist, fires a
   subagent per block with the matching lens, dedupes, and delivers one report:
   **GO / NO-GO** plus the blockers in order.
3. VibeGoLive is literally the conductor; the bundle makes its checklist
   executable.

## 6. The other packages (all in `bundles.ts`)

| Bundle | Conductor | Members | ~tokens | When |
|---|---|---|---|---|
| **Pre-launch** `LAUNCH` | VibeGoLive | 10 | ~18k | right before a launch or the first paying customer |
| **Security** `SECURITY` | VibeSecurity | 7 | ~13k | security pass, "is this safe enough" |
| **Code review (deep)** `REVIEW` | VibeUltraguard | 6 | ~13k | before an important merge |
| **Web design & UX** `FRONTEND` | VibeUI | 6 | ~11k | before a design handoff or delivery |
| **Database** `DATA` | VibeSchema | 4 | ~6k | before a migration in production |
| **Testing & QA** `TESTING` | VibeTesting | 4 | ~7k | before you ship or after a stubborn bug |
| **Growth & findability** `GROWTH` | VibeSEO | 5 | ~15k | before or right after launch, to get found |
| **Client site handover** `WEBSITE` | VibeHandover | 8 | ~20k | putting a client website live and invoicing it |
| **Website relaunch** `RELAUNCH` | VibeRelaunch | 5 | ~12k | replacing an existing site without losing traffic |
| **Feature end-to-end** `FEATURE` | VibeArchitect | 7 | ~12k | start of a non-trivial feature (pipeline) |
| **Payments & invoicing** `BILLING` | VibeSaaS | 5 | ~9k | before the first euro, or when invoices are wrong |
| **AI features** `AI` | VibeLLMSafety | 6 | ~9k | any AI feature that touches customer data or money |
| **Speed & cost** `SPEED` | VibePerformance | 6 | ~10k | slow app or a fast-growing bill |
| **Incident & follow-up** `INCIDENT` | VibeIncident | 4 | ~6k | during or right after an outage (pipeline) |

Domain bundles are essentially "run everything with tag X", but **curated** (for
example, the Security bundle leaves out the AI security skills unless you have
AI). The synthesis step also explicitly skips lenses that do not apply.

## 7. UI integration (built)

1. **Bundles strip** at the top of `SkillsPanel.tsx` through `BundlesSection` in
   `src/components/BundlesPanel.tsx`, fed by `DEFAULT_BUNDLES`.
2. **Dragging** a bundle card onto a pane goes to the `data?.kind === "bundle"`
   branch in `handleDragEnd` (`src/App.tsx`), which calls
   `injectSkill(paneId, buildBundlePrompt(bundle, skills))`. The prompt is built
   from the **live** skills in the store, so your edits count.
3. **Cost hint** on every card: "N lenses · ~Xk tokens", calculated from the member
   bodies.
4. **Search** filters bundles too, on name, badge and description.

No change is needed to `store/persist.ts` as long as bundles are static defaults:
new bundles arrive with the next app build. Custom bundles (assembled from tags or
skills) are a later extension; then `Bundle` gets a persistence layer like skills
(`BUNDLES_VERSION` is ready, currently 3).

## 8. What is done vs. to do

- **Done:** the `Bundle` type (including `runNote`), `DEFAULT_BUNDLES` (14
  packages), `getBundleSkills()` + `buildBundlePrompt()`, and the full UI hook
  (strip, drag, cost hint, search). Validated by `node scripts/gen-skills-doc.mjs`:
  every member id exists and every conductor is in its own `skillIds`.
- **Done: click to spawn.** The **"as steps"** button on every bundle card runs the
  lenses one by one in a fresh pane. The pty-ready timing that blocked this is
  solved with `waitForPaneReady()` in `src/lib/terminals.ts`: it waits until the
  terminal handle exists (`addPane` only puts the pane in the store;
  `ensureTerminal` starts when `TerminalPane` mounts), then for the spawn promise,
  and then until the REPL has drawn its prompt. See [RUNS.md](./RUNS.md) §5.
- **Done: bundle to pipeline.** `flowFromBundle()` in `src/lib/flows.ts` turns any
  bundle into a flow: one step per member skill, a gate after the first step for a
  `runNote` bundle, and the existing synthesis instruction as the last step.
  Dragging still gives the conductor prompt in one pane, which is cheaper for a
  fan-out of lenses.
- **Later: parallel mode** (phase 2). Technically possible now (`waitForPaneReady`
  plus the recorded `run.output` per pane as input for the synthesis prompt), but N
  agents writing in the same working folder at once conflict. The real solution
  is a git worktree per pane; that is a project of its own.
- **Later:** custom user bundles with persistence. Flows already cover most of that
  need (they have `flows.json`, `FLOWS_VERSION` and an editor).
