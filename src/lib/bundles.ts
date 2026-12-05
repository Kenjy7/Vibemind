import type { Bundle, Skill } from "../types";

// ─────────────────────────────────────────────────────────────────────────
// Bundels = klikbare "doe-alles"-pakketten die meerdere bestaande skills in
// één run combineren, terwijl elke skill los bruikbaar blijft. Een bundel
// bezit GEEN eigen body; hij verwijst naar member-skills via hun id. De
// runtime (buildBundlePrompt) stelt op het moment van uitvoeren één prompt
// samen uit die members. Zie BUNDLES.md voor het volledige ontwerp.
//
// Bump BUNDLES_VERSION als je de set wijzigt (zelfde patroon als
// SKILLS_VERSION), zodra bundels persistent worden geseed. In v0 zijn het
// statische defaults zonder eigen persist-laag.
// ─────────────────────────────────────────────────────────────────────────

export const BUNDLES_VERSION = 3;

export const DEFAULT_BUNDLES: Bundle[] = [
  // ─── MISSIE-BUNDEL: het vlaggenschip ───────────────────────────────────
  {
    id: "bundle-prelaunch",
    name: "Pre-launch",
    description:
      "The go/no-go gate before you go live: all your launch experts check the app at once — security hardening, proving tenant isolation, RLS + auth + GDPR + Supabase defaults, deploy readiness — while actively hunting for bugs. Ends with one GO/NO-GO and the blockers in order. Run it right before a launch or the first paying customer.",
    badge: "LAUNCH",
    tags: ["app", "security", "devops"],
    mode: "conductor",
    conductorSkillId: "vibe-golive",
    skillIds: [
      "vibe-golive", // dirigent: de checklist die de rest orkestreert
      "vibe-harden", // proactieve security-hardening
      "vibe-security", // actieve bug-/exploitjacht in de diff/codebase
      "vibe-tenant-test", // bewijst tenant-isolatie via tests
      "vibe-multitenant", // RLS-policy-audit
      "vibe-auth", // auth-implementatie
      "vibe-gdpr", // GDPR/AVG privacy-by-design
      "vibe-supabase", // Supabase-platform-valkuilen
      "vibe-next", // server actions als publiek endpoint + cache-lekken
      "vibe-deploy", // deploy-gereedheid + rollback
    ],
  },

  // ─── DOMEIN-BUNDELS: "draai alles van X" ───────────────────────────────
  {
    id: "bundle-security",
    name: "Security",
    description:
      "All your security skills at once: exploit hunting, hardening, auth, tenant isolation + RLS, Supabase defaults and GDPR. One consolidated report with P0/P1/P2. Run it for a security pass or when 'is this safe enough' comes up.",
    badge: "SECURITY",
    tags: ["security"],
    mode: "conductor",
    conductorSkillId: "vibe-security",
    skillIds: [
      "vibe-security",
      "vibe-harden",
      "vibe-auth",
      "vibe-multitenant",
      "vibe-tenant-test",
      "vibe-supabase",
      "vibe-gdpr",
    ],
  },
  {
    id: "bundle-quality",
    name: "Code review (deep)",
    description:
      "The full pre-merge review: bugs, security, code craft, performance and tests in one sweep, with confidence scoring and a false-positive filter, conducted by VibeUltraguard. Run it before an important merge or for 'review everything'.",
    badge: "REVIEW",
    tags: ["quality", "testing", "security"],
    mode: "conductor",
    conductorSkillId: "vibe-ultraguard",
    skillIds: [
      "vibe-ultraguard",
      "vibe-review",
      "vibe-simplify",
      "vibe-perf",
      "vibe-test",
      "vibe-next",
    ],
  },
  {
    id: "bundle-frontend",
    name: "Web design & UX",
    description:
      "All your frontend experts check a screen or flow: UI integration, visual polish, accessibility (WCAG 2.2), UX heuristics, responsive layout and microcopy. Run it before a design handoff or delivery.",
    badge: "FRONTEND",
    tags: ["frontend"],
    mode: "conductor",
    conductorSkillId: "vibe-ui",
    skillIds: [
      "vibe-ui",
      "vibe-design",
      "vibe-a11y",
      "vibe-ux",
      "vibe-responsive",
      "vibe-copy",
    ],
  },
  {
    id: "bundle-database",
    name: "Database",
    description:
      "Database pass: migration safety (expand/contract, CONCURRENTLY), Supabase platform pitfalls, tenant isolation/RLS and caching. Run it before a schema change or an ALTER TABLE in production.",
    badge: "DATA",
    tags: ["database"],
    mode: "conductor",
    conductorSkillId: "vibe-schema",
    skillIds: ["vibe-schema", "vibe-supabase", "vibe-multitenant", "vibe-cache"],
  },
  {
    id: "bundle-testing",
    name: "Testing & QA",
    description:
      "Test pass: write or fix tests, prove tenant isolation with tests, targeted debugging and (for AI features) evals. Run it before you ship or after a stubborn bug.",
    badge: "TESTING",
    tags: ["testing"],
    mode: "conductor",
    conductorSkillId: "vibe-test",
    skillIds: ["vibe-test", "vibe-tenant-test", "vibe-debug", "vibe-evals"],
  },
  {
    id: "bundle-growth",
    name: "Growth & findability",
    description:
      "Growth pass: classic SEO, AI search visibility (AEO), trustworthy analytics, onboarding/activation and local findability. Run it before or right after launch to get found.",
    badge: "GROWTH",
    tags: ["growth", "content"],
    mode: "conductor",
    conductorSkillId: "vibe-seo",
    skillIds: [
      "vibe-seo",
      "vibe-aeo",
      "vibe-analytics",
      "vibe-onboarding",
      "vibe-local-seo",
    ],
  },

  // ─── KLANTWERK: bureau-bundels (nieuwe site, relaunch, overdracht) ──────
  {
    id: "bundle-klantsite",
    name: "Client site handover",
    description:
      "The full delivery pass for a client website: speed and Core Web Vitals, findability (SEO + local/Google Business Profile), accessibility, layout from 320px to ultrawide, the contact form as the money path, consented measurement, and the handover file (access, env, runbook, maintenance). Run it right before a client site goes live or gets invoiced.",
    badge: "WEBSITE",
    tags: ["frontend", "growth", "workflow"],
    mode: "conductor",
    conductorSkillId: "vibe-oplevering",
    skillIds: [
      "vibe-oplevering", // dirigent: wat krijgt de klant, wie bezit wat
      "vibe-perf", // laadtijd + CWV
      "vibe-seo", // technische + content-SEO
      "vibe-local-seo", // Vlaamse/Belgische lokale vindbaarheid
      "vibe-a11y", // WCAG 2.2 AA
      "vibe-responsive", // 320px → ultrawide
      "vibe-forms", // contact/offerte-formulier = het geldpad
      "vibe-analytics", // meten + consent
    ],
  },
  {
    id: "bundle-relaunch",
    name: "Website relaunch",
    description:
      "Replace an existing site without losing traffic: URL inventory and a 1-to-1 redirect map, content and metadata parity, no staging noindex in production, DNS/SSL cutover with rollback, and analytics + Search Console that keep working. Run it as soon as a live site is rebuilt, restructured or moved.",
    badge: "RELAUNCH",
    tags: ["growth", "content", "devops"],
    mode: "conductor",
    conductorSkillId: "vibe-relaunch",
    skillIds: [
      "vibe-relaunch", // dirigent: migratieplan + redirect-map
      "vibe-seo", // indexeerbaarheid van de nieuwe site
      "vibe-perf", // bewijs dat de nieuwe site sneller is
      "vibe-analytics", // continuïteit van meting en events
      "vibe-deploy", // cutover, TTL, rollback
    ],
  },

  // ─── PRODUCT-BUNDELS: bouwen en geld verdienen ─────────────────────────
  {
    id: "bundle-feature",
    name: "Feature end-to-end",
    description:
      "A non-trivial feature from plan to merge: first an implementation plan you can react to, then the build, and only then the review lenses (schema safety, API contract, Next.js boundaries, tests, code craft, docs). A sequence, not a fan-out. Run it at the start of a feature — not afterwards.",
    badge: "FEATURE",
    tags: ["app", "workflow", "quality"],
    mode: "conductor",
    conductorSkillId: "vibe-architect",
    runNote:
      "This is a SEQUENCE, not a parallel fan-out. Phase A: run only the conductor (VibeArchitect) and STOP at its open question — wait for my 'go'. Phase B: build out the plan, one commit per step. Phase C: only then run the lenses below as a review of what you built; they may run in parallel. Skip lenses that don't apply (no migration = no VibeSchema).",
    skillIds: [
      "vibe-architect", // dirigent: plan eerst
      "vibe-schema", // migraties veilig
      "vibe-api", // contract + breaking changes
      "vibe-next", // server actions, cache, grenzen
      "vibe-test", // tests die echt testen
      "vibe-simplify", // code-craft + types
      "vibe-docs", // documenteer wat je bouwde
    ],
  },
  {
    id: "bundle-billing",
    name: "Payments & invoicing",
    description:
      "Everything that touches money in one pass: plan/entitlement architecture, the Stripe integration, verified idempotent webhooks, invoicing rules (numbering, VAT, rounding, e-invoicing, retention) and the emails around it. Run it before you collect the first payment or when invoices turn out wrong.",
    badge: "BILLING",
    tags: ["backend", "app", "growth"],
    mode: "conductor",
    conductorSkillId: "vibe-saas",
    skillIds: [
      "vibe-saas", // dirigent: plannen, entitlements, upgrade/downgrade
      "vibe-payment", // Stripe/PSP-patronen
      "vibe-webhook", // signature, idempotentie, retries
      "vibe-facturatie", // BE/EU factuur- en btw-correctheid
      "vibe-email", // facturen en aanmaningen die aankomen
    ],
  },
  {
    id: "bundle-ai",
    name: "AI features",
    description:
      "Review of everything a model touches: prompt injection and output validation before any tool call or write fires, prompt quality, retrieval, evals that catch regressions, agent loops with limits, and a hard cost ceiling per tenant. Run it for every AI feature that touches customer data or money.",
    badge: "AI",
    tags: ["ai", "security", "quality"],
    mode: "conductor",
    conductorSkillId: "vibe-llm-safety",
    skillIds: [
      "vibe-llm-safety", // dirigent: waar kan dit misgaan
      "vibe-prompt", // prompt-kwaliteit in de code
      "vibe-rag", // retrieval-pipeline
      "vibe-evals", // meet of het beter of slechter werd
      "vibe-agent", // loops, tools, stopcondities
      "vibe-cost", // unit economics + plafonds
    ],
  },

  // ─── OPERATIE: sneller draaien en branden blussen ───────────────────────
  {
    id: "bundle-speed",
    name: "Speed & cost",
    description:
      "Where do time and money go: slow queries and N+1, caching at the right layer, server state and over-fetching, Next.js waterfalls and render mode, LLM and cloud costs per user, and whether you can see any of it in your telemetry. Run it when the app feels slow or the bill keeps growing.",
    badge: "SPEED",
    tags: ["quality", "devops", "database"],
    mode: "conductor",
    conductorSkillId: "vibe-perf",
    skillIds: [
      "vibe-perf", // dirigent: meet eerst, optimaliseer daarna
      "vibe-cache", // welke laag, welke TTL, welke invalidatie
      "vibe-data", // server-state, over-fetching, races
      "vibe-next", // waterfalls, static vs dynamic, payloadgrootte
      "vibe-cost", // €/gebruiker, LLM-tokens, egress
      "vibe-observability", // kan je dit überhaupt meten
    ],
  },
  {
    id: "bundle-incident",
    name: "Incident & follow-up",
    description:
      "Something is broken in production: stabilise by the playbook first, then really find the cause (reproduce, hypotheses, bisect), close the blind spot in your monitoring, and finish with a blameless postmortem with actions. Run it during or right after an outage.",
    badge: "INCIDENT",
    tags: ["devops", "workflow", "testing"],
    mode: "conductor",
    conductorSkillId: "vibe-incident",
    runNote:
      "This is a SEQUENCE under time pressure. Step 1: stabilise (conductor) — mitigation before diagnosis. Step 2: only once the bleeding has stopped, find the cause. Step 3: close the monitoring gap. Step 4: postmortem. Never start step 4 while step 1 is still running.",
    skillIds: [
      "vibe-incident", // dirigent: stabiliseren, communiceren
      "vibe-debug", // oorzaak vinden met bewijs
      "vibe-observability", // waarom zag je dit niet aankomen
      "vibe-postmortem", // tijdlijn, acties, eigenaars
    ],
  },
];

// Resolve de member-skills van een bundel naar echte Skill-objecten, in
// bundel-volgorde, met de dirigent (conductorSkillId) vooraan. Onbekende ids
// worden stil overgeslagen (bv. als een skill ooit ge-pruned wordt).
export function getBundleSkills(bundle: Bundle, skills: Skill[]): Skill[] {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const ordered = [
    ...(bundle.conductorSkillId ? [bundle.conductorSkillId] : []),
    ...bundle.skillIds.filter((id) => id !== bundle.conductorSkillId),
  ];
  const seen = new Set<string>();
  const out: Skill[] = [];
  for (const id of ordered) {
    if (seen.has(id)) continue;
    seen.add(id);
    const s = byId.get(id);
    if (s) out.push(s);
  }
  return out;
}

// Bouw de samengestelde "conductor"-prompt voor een bundel: één tekst die in
// één pane geïnjecteerd wordt. Claude Code waaiert daarna intern parallel uit
// (subagents) en levert één geconsolideerd rapport. Dit is de runtime van
// mode "conductor".
export function buildBundlePrompt(bundle: Bundle, skills: Skill[]): string {
  const members = getBundleSkills(bundle, skills);
  const conductor =
    bundle.conductorSkillId &&
    members.find((s) => s.id === bundle.conductorSkillId);
  const lenses = members.filter((s) => s.id !== bundle.conductorSkillId);

  // Bundels zijn standaard een parallelle waaier van lenzen. Een bundel die
  // in werkelijkheid een VOLGORDE is (plannen → bouwen → reviewen, of
  // stabiliseren → diagnose → postmortem) overschrijft dat met runNote.
  const runInstruction = bundle.runNote
    ? bundle.runNote
    : `Work in PARALLEL where possible — spawn one subagent per lens with that lens as its task — then collect everything into ONE report. ` +
      `More lenses is not more value: deduplicate overlapping findings, score every finding for confidence and drop low-confidence noise.`;

  const header = [
    `# Bundle: ${bundle.name}`,
    "",
    bundle.description,
    "",
    `You are now running the "${bundle.name}" bundle: ${members.length} expert lenses in one run. ` +
      runInstruction,
    "",
  ].join("\n");

  const kader = conductor
    ? [
        `## Frame / conductor — ${conductor.name}`,
        "",
        `Use the skill below as the backbone of the whole run; the other lenses feed into it.`,
        "",
        conductor.body,
        "",
      ].join("\n")
    : "";

  const lensSections = lenses
    .map((s, i) => {
      const label = s.badge ? `${s.name} [${s.badge}]` : s.name;
      return [
        `## Lens ${i + 1} — ${label}`,
        "",
        `_When relevant: ${s.description}_`,
        "",
        s.body,
        "",
      ].join("\n");
    })
    .join("\n");

  const footer = [
    "## Synthesis (required, at the end)",
    "",
    "After all lenses have run:",
    "1. Merge overlapping findings (same file:line or same root cause = one finding).",
    "2. Score every finding for confidence (0/25/50/75/90/100) and drop everything below 50, unless it is a security or data-leak risk.",
    "3. Prioritise: P0 (blocks launch / active leak) · P1 · P2, each with its file or config location and the shortest fix.",
    "4. Skip lenses that do not apply to this app (e.g. an AI/eval lens when there is no AI feature) — say explicitly which you skipped and why.",
    "",
    `End with one verdict line for the "${bundle.name}" bundle.`,
  ].join("\n");

  return [header, kader, lensSections, footer].filter(Boolean).join("\n");
}
