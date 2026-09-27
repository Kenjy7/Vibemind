// Genereert SKILLS.md uit src/lib/skills.ts + src/lib/bundles.ts en valideert
// de library (dubbele id's/badges, onbekende tags, bundel-members die niet
// bestaan, conductors die niet in hun eigen bundel zitten, en flow-stappen die
// naar een verwijderde skill of bundel wijzen).
//
//   node scripts/gen-skills-doc.mjs          → valideer + schrijf SKILLS.md
//   node scripts/gen-skills-doc.mjs --check  → alleen valideren (exit 1 bij fout)
//
// Draai dit na ELKE wijziging aan de skill-library, en bump SKILLS_VERSION in
// src/store/index.ts (anders krijgen bestaande installs de update niet).

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");

const TAGS = [
  "app",
  "frontend",
  "backend",
  "database",
  "security",
  "testing",
  "devops",
  "ai",
  "growth",
  "content",
  "quality",
  "workflow",
];

const TAG_DOC = {
  app: "Productbreed: architectuur, SaaS-fundament, PRD, business.",
  frontend: "UI, UX, design, styling, responsive, motion, a11y, forms.",
  backend: "Server, API, integraties, queues, webhooks, e-mail.",
  database: "Schema, queries, migraties, Supabase/Postgres, RLS, cache.",
  security: "Beveiliging, auth, tenant-isolatie, GDPR/privacy, LLM-safety.",
  testing: "Tests, QA, evals, debug-verificatie.",
  devops: "Deploy, observability, incident, cost, feature-flags.",
  ai: "LLM, agents, RAG, MCP, prompt-engineering.",
  growth: "Onboarding/activatie, analytics, conversie, SEO-zichtbaarheid.",
  content: "Copy, SEO/AEO, docs, i18n.",
  quality: "Review, audit, refactor, performance, craft.",
  workflow: "Proces: plannen, prompten, shippen, debuggen, opleveren.",
};

// Snij het array-literal uit een TS-bestand en evalueer het als data. De
// bestanden bevatten alleen data + (in bundles.ts) functies eronder, dus het
// literal tussen "= [" en de eerste regel die exact "];" is volstaat.
function readArrayLiteral(file, marker, preamble = "") {
  const src = readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
  const start = src.indexOf(marker);
  if (start === -1) throw new Error(`marker niet gevonden in ${file}: ${marker}`);
  const from = src.indexOf("[", start);
  const end = src.indexOf("\n];", from);
  if (end === -1) throw new Error(`einde van array niet gevonden in ${file}`);
  const literal = src.slice(from, end + 2);
  return new Function(`${preamble}\nreturn ${literal};`)();
}

const catBlock = (() => {
  const src = readFileSync(join(root, "src/lib/skills.ts"), "utf8").replace(
    /\r\n/g,
    "\n"
  );
  const start = src.indexOf("const CAT = {");
  const end = src.indexOf("} as const;", start);
  return src.slice(start, end + 1) + ";";
})();

const skills = readArrayLiteral(
  "src/lib/skills.ts",
  "DEFAULT_SKILLS",
  catBlock
);
const bundles = readArrayLiteral("src/lib/bundles.ts", "DEFAULT_BUNDLES");
const flows = readArrayLiteral("src/lib/flows.ts", "DEFAULT_FLOWS");

// ── Validatie ────────────────────────────────────────────────────────────
const problems = [];
const seenIds = new Map();
const seenBadges = new Map();

for (const s of skills) {
  if (seenIds.has(s.id)) problems.push(`dubbel id: ${s.id}`);
  seenIds.set(s.id, s);
  if (s.badge) {
    if (seenBadges.has(s.badge))
      problems.push(
        `dubbele badge "${s.badge}": ${seenBadges.get(s.badge)} + ${s.name}`
      );
    seenBadges.set(s.badge, s.name);
  }
  if (!s.tags?.length) problems.push(`${s.name}: geen tags`);
  for (const t of s.tags ?? [])
    if (!TAGS.includes(t)) problems.push(`${s.name}: onbekende tag "${t}"`);
  if (!/Trigger/i.test(s.description))
    problems.push(`${s.name}: description zonder trigger-zin`);
  if (s.body.includes("\\`"))
    problems.push(
      `${s.name}: body bevat \\\` — één backslash te veel vóór een backtick`
    );
}

for (const b of bundles) {
  for (const id of b.skillIds)
    if (!seenIds.has(id)) problems.push(`bundel ${b.name}: onbekende skill ${id}`);
  if (b.conductorSkillId && !b.skillIds.includes(b.conductorSkillId))
    problems.push(
      `bundel ${b.name}: conductor ${b.conductorSkillId} staat niet in skillIds`
    );
}

// Flows verwijzen naar skills en checks; een stap die naar een verwijderde skill
// wijst wordt bij het draaien stil overgeslagen, dus die fout moet hier boven
// komen en niet pas in productie.
const flowIds = new Set();
for (const f of flows) {
  if (flowIds.has(f.id)) problems.push(`dubbel flow-id: ${f.id}`);
  flowIds.add(f.id);
  if (!f.id.startsWith("flow-"))
    problems.push(`flow ${f.name}: ingebouwde flow-id moet met "flow-" beginnen`);
  if (f.builtin !== true)
    problems.push(`flow ${f.name}: DEFAULT_FLOWS moet builtin: true hebben`);
  if (!/Trigger/i.test(f.description ?? ""))
    problems.push(`flow ${f.name}: description zonder trigger-zin`);
  if (!f.steps?.length) problems.push(`flow ${f.name}: geen stappen`);
  for (const t of f.tags ?? [])
    if (!TAGS.includes(t)) problems.push(`flow ${f.name}: onbekende tag "${t}"`);

  const stepIds = new Set();
  for (const s of f.steps ?? []) {
    if (stepIds.has(s.id)) problems.push(`flow ${f.name}: dubbel stap-id ${s.id}`);
    stepIds.add(s.id);
    if (s.kind === "skill" && !seenIds.has(s.ref))
      problems.push(`flow ${f.name}: stap "${s.label}" wijst naar onbekende skill ${s.ref}`);
    if (s.kind === "prompt" && !s.prompt?.trim())
      problems.push(`flow ${f.name}: stap "${s.label}" is een prompt zonder tekst`);
    if (s.kind === "bundle" && !bundles.some((b) => b.id === s.ref))
      problems.push(`flow ${f.name}: stap "${s.label}" wijst naar onbekende bundel ${s.ref}`);
  }
  // Een flow die alleen uit poorten en controles bestaat injecteert nooit iets.
  if ((f.steps ?? []).every((s) => s.kind === "gate" || s.kind === "check"))
    problems.push(`flow ${f.name}: geen enkele stap injecteert een prompt`);
}

if (problems.length) {
  console.error("Problemen gevonden:");
  for (const p of problems) console.error("  - " + p);
  process.exitCode = 1;
} else {
  console.log(
    `OK — ${skills.length} skills, ${bundles.length} bundels, ${flows.length} flows.`
  );
}

if (checkOnly) process.exit(process.exitCode ?? 0);

// ── SKILLS.md ────────────────────────────────────────────────────────────
const short = (t, n = 150) => (t.length > n ? t.slice(0, n) + "..." : t);
const firstSentence = (d) => short(d.split(/\.\s|\. Trigger/)[0].trim());
const version = (
  readFileSync(join(root, "src/store/index.ts"), "utf8").match(
    /SKILLS_VERSION = (\d+)/
  ) ?? [, "?"]
)[1];

const kTokens = (ids) =>
  Math.max(
    1,
    Math.round(
      ids
        .map((id) => seenIds.get(id)?.body.length ?? 0)
        .reduce((a, b) => a + b, 0) /
        4 /
        1000
    )
  );

const out = [];
out.push("# Vibemind — Skill-catalogus", "");
out.push(
  `> Gegenereerd uit \`src/lib/skills.ts\` en \`src/lib/bundles.ts\` — ${skills.length} skills en ${bundles.length} bundels.`,
  "> Regenereer met `node scripts/gen-skills-doc.mjs` na elke wijziging, en bump `SKILLS_VERSION` in `src/store/index.ts`.",
  ""
);

out.push("## Bundels", "");
out.push(
  "Een bundel is één sleepbare actie die meerdere skills in één run combineert (zie `BUNDLES.md`).",
  ""
);
out.push("| Bundel | Badge | Dirigent | Lenzen | ~tokens | Wanneer |");
out.push("|---|---|---|---|---|---|");
for (const b of bundles) {
  const conductor = seenIds.get(b.conductorSkillId ?? "")?.name ?? "—";
  out.push(
    `| **${b.name}** | \`${b.badge ?? ""}\` | ${conductor} | ${b.skillIds.length} | ~${kTokens(b.skillIds)}k | ${firstSentence(b.description)} |`
  );
}
out.push("");

out.push("## Tag-vocabulaire", "");
out.push("| Tag | Waarvoor |", "|---|---|");
for (const t of TAGS) out.push(`| \`${t}\` | ${TAG_DOC[t]} |`);
out.push("");

out.push("## Bladeren per tag", "");
for (const t of TAGS) {
  const list = skills.filter((s) => (s.tags ?? []).includes(t));
  out.push(`### \`${t}\` (${list.length})`, "");
  for (const s of list)
    out.push(`- **${s.name}** \`${s.badge ?? ""}\` — ${firstSentence(s.description)}`);
  out.push("");
}

out.push("## Alle skills (alfabetisch)", "");
out.push("| Skill | Badge | Categorie | Tags |", "|---|---|---|---|");
for (const s of [...skills].sort((a, b) => a.name.localeCompare(b.name)))
  out.push(
    `| ${s.name} | ${s.badge ?? ""} | ${s.category} | ${(s.tags ?? []).map((t) => `\`${t}\``).join(" ")} |`
  );
out.push("", "---", `_Gegenereerd uit \`src/lib/skills.ts\` (SKILLS_VERSION ${version})._`, "");

writeFileSync(join(root, "SKILLS.md"), out.join("\n"), "utf8");
console.log("SKILLS.md geschreven.");
