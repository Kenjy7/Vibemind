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

export const BUNDLES_VERSION = 1;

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

  const header = [
    `# Bundel: ${bundle.name}`,
    "",
    bundle.description,
    "",
    `Je draait nu de "${bundle.name}"-bundel: ${members.length} expert-lenzen in één run. ` +
      `Werk waar mogelijk PARALLEL — spawn per lens een subagent met die lens als opdracht — en verzamel daarna alles in ÉÉN rapport. ` +
      `Meer lenzen is niet meer waarde: dedupliceer overlappende bevindingen, scoor elke bevinding op confidence en laat lage-zekerheid-ruis vallen.`,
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
