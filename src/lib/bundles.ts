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

export const BUNDLES_VERSION = 2;

export const DEFAULT_BUNDLES: Bundle[] = [
  // ─── MISSIE-BUNDEL: het vlaggenschip ───────────────────────────────────
  {
    id: "bundle-prelaunch",
    name: "Pre-launch",
    description:
      "De go/no-go-poort vóór je live gaat: laat al je launch-experts tegelijk de app nalopen — security dichttimmeren, tenant-isolatie bewijzen, RLS + auth + GDPR + Supabase-defaults checken, deploy-gereedheid — en zoekt actief naar fouten en bugs. Eindigt met één GO/NO-GO + de blokkers op volgorde. Zet aan vlak vóór een launch of eerste betalende klant.",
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
    name: "Beveiliging",
    description:
      "Laat al je beveiligings-skills tegelijk werken: exploit-jacht, security-hardening, auth, tenant-isolatie + RLS, Supabase-defaults en GDPR. Eén consolidatie-rapport met P0/P1/P2. Zet aan bij een security-pas of als 'is dit veilig genoeg' op tafel ligt.",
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
    name: "Code-review (diep)",
    description:
      "De volledige pre-merge review: bugs, security, code-craft, performance en tests in één sweep, met confidence-scoring en false-positive-filter. VibeUltraguard als dirigent. Zet aan vóór een belangrijke merge of bij 'review alles'.",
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
    name: "Webdesign & UX",
    description:
      "Laat al je frontend-experts een scherm of flow nalopen: UI-integratie, visuele polish, toegankelijkheid (WCAG 2.2), UX-heuristiek, responsive layout en microcopy. Zet aan vóór een design-handoff of oplevering.",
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
      "Database-pas: migratie-veiligheid (expand/contract, CONCURRENTLY), Supabase-platform-valkuilen, tenant-isolatie/RLS en caching. Zet aan vóór een schema-wijziging of ALTER TABLE op productie.",
    badge: "DATA",
    tags: ["database"],
    mode: "conductor",
    conductorSkillId: "vibe-schema",
    skillIds: ["vibe-schema", "vibe-supabase", "vibe-multitenant", "vibe-cache"],
  },
  {
    id: "bundle-testing",
    name: "Testen & QA",
    description:
      "Test-pas: tests schrijven/fixen, tenant-isolatie bewijzen via tests, gericht debuggen en (bij AI-features) evals. Zet aan vóór je shipt of na een hardnekkige bug.",
    badge: "TESTING",
    tags: ["testing"],
    mode: "conductor",
    conductorSkillId: "vibe-test",
    skillIds: ["vibe-test", "vibe-tenant-test", "vibe-debug", "vibe-evals"],
  },
  {
    id: "bundle-growth",
    name: "Groei & vindbaarheid",
    description:
      "Groei-pas: klassieke SEO, AI-zoekzichtbaarheid (AEO), analytics-betrouwbaarheid, onboarding/activatie en lokale vindbaarheid (BE). Zet aan vóór of vlak na launch om gevonden te worden.",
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
    name: "Klantsite opleveren",
    description:
      "De volledige opleverpas voor een klantwebsite: snelheid en Core Web Vitals, vindbaarheid (SEO + lokaal/Google Business), toegankelijkheid, layout van 320px tot ultrawide, het contactformulier als geldpad, meetbaarheid met consent, en het overdrachtsdossier (toegangen, env, runbook, onderhoud). Zet aan vlak vóór je een klantsite live zet of factureert.",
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
    name: "Website-relaunch",
    description:
      "Een bestaande site vervangen zonder verkeer te verliezen: URL-inventaris en 1-op-1 redirect-map, content- en metadata-pariteit, geen staging-noindex in productie, DNS/SSL-cutover met rollback, en analytics + Search Console die niet breken. Zet aan zodra een live site herbouwd, geherstructureerd of verhuisd wordt.",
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
      "Een niet-triviale feature van plan tot merge: eerst een implementatieplan waar je op kan reageren, dan bouwen, dan pas de review-lenzen (schema-veiligheid, API-contract, Next.js-grenzen, tests, code-craft, docs). Volgorde, geen waaier. Zet aan bij het begin van een feature — niet achteraf.",
    badge: "FEATURE",
    tags: ["app", "workflow", "quality"],
    mode: "conductor",
    conductorSkillId: "vibe-architect",
    runNote:
      "Dit is een VOLGORDE, geen parallelle waaier. Fase A: draai alleen de dirigent (VibeArchitect) en STOP bij zijn open vraag — wacht op mijn 'go'. Fase B: bouw het plan uit, commit per stap. Fase C: draai daarna pas de lenzen hieronder als review op wat je zelf bouwde, mag parallel. Sla lenzen over die niet van toepassing zijn (geen migratie = geen VibeSchema).",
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
    name: "Betalen & factureren",
    description:
      "Alles wat met geld te maken heeft in één pas: plan/entitlement-architectuur, Stripe-integratie, webhooks die idempotent en geverifieerd zijn, Belgische facturatieregels (nummering, btw, afronding, Peppol, bewaartermijn) en de mails eromheen. Zet aan vóór je de eerste euro int of als facturen fout blijken.",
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
    name: "AI-features",
    description:
      "Review van alles wat een model raakt: prompt-injection en output-validatie vóór een tool of write vuurt, prompt-kwaliteit, retrieval, evals die regressie vangen, agent-loops met grenzen, en een harde kostenplafond per tenant. Zet aan bij elke AI-feature die klantdata of geld raakt.",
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
    name: "Snelheid & kosten",
    description:
      "Waar gaat tijd en geld naartoe: trage queries en N+1, caching op de juiste laag, server-state en over-fetching, Next.js-waterfalls en render-modus, LLM- en cloudkosten per gebruiker, en of je het überhaupt kan zien in je telemetrie. Zet aan als de app traag aanvoelt of de factuur hard groeit.",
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
    name: "Incident & nazorg",
    description:
      "Er is iets stuk in productie: eerst stabiliseren volgens playbook, dan de oorzaak echt vinden (reproduceren, hypotheses, bisect), dan de blinde vlek in je monitoring dichten en afsluiten met een blameless postmortem met acties. Zet aan tijdens of vlak na een storing.",
    badge: "INCIDENT",
    tags: ["devops", "workflow", "testing"],
    mode: "conductor",
    conductorSkillId: "vibe-incident",
    runNote:
      "Dit is een VOLGORDE onder tijdsdruk. Stap 1: stabiliseren (dirigent) — mitigatie vóór diagnose. Stap 2: pas als het bloeden gestopt is, de oorzaak zoeken. Stap 3: monitoring-gat dichten. Stap 4: postmortem. Doe geen stap 4 terwijl stap 1 nog loopt.",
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
    : `Werk waar mogelijk PARALLEL — spawn per lens een subagent met die lens als opdracht — en verzamel daarna alles in ÉÉN rapport. ` +
      `Meer lenzen is niet meer waarde: dedupliceer overlappende bevindingen, scoor elke bevinding op confidence en laat lage-zekerheid-ruis vallen.`;

  const header = [
    `# Bundel: ${bundle.name}`,
    "",
    bundle.description,
    "",
    `Je draait nu de "${bundle.name}"-bundel: ${members.length} expert-lenzen in één run. ` +
      runInstruction,
    "",
  ].join("\n");

  const kader = conductor
    ? [
        `## Kader / dirigent — ${conductor.name}`,
        "",
        `Gebruik onderstaande skill als leidraad voor de hele run; de overige lenzen voeden hierin.`,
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
        `_Wanneer relevant: ${s.description}_`,
        "",
        s.body,
        "",
      ].join("\n");
    })
    .join("\n");

  const footer = [
    "## Synthese (verplicht, als afsluiter)",
    "",
    "Nadat alle lenzen gedraaid hebben:",
    "1. Voeg overlappende bevindingen samen (dezelfde file:line of dezelfde oorzaak = één bevinding).",
    "2. Scoor elke bevinding op confidence (0/25/50/75/90/100) en gooi alles onder 50 weg, tenzij het een veiligheids- of datalek-risico is.",
    "3. Prioriteer: P0 (blokkeert launch / actief lek) · P1 · P2, elk met file-of-config-locatie + de kortste fix.",
    "4. Negeer lenzen die niet van toepassing zijn op deze app (bv. een AI/eval-lens als er geen AI-feature is) — zeg expliciet dat je ze oversloeg en waarom.",
    "",
    `Sluit af met één verdict-regel voor de bundel "${bundle.name}".`,
  ].join("\n");

  return [header, kader, lensSections, footer].filter(Boolean).join("\n");
}
