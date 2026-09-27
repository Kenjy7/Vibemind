# Bundels — ontwerp (v0)

> Een **bundel** is één klikbare "doe-alles"-actie die meerdere bestaande skills
> in één run combineert (bv. **Pre-launch** of **Beveiliging**), terwijl elke
> skill los bruikbaar blijft. Dit doc beschrijft het datamodel, de runtime en de
> UI-haken, met **Pre-launch** als volledig uitgewerkt voorbeeld.

## 1. Waarom bundels (en niet een auto-brein)

Het alternatief — een slimme router die zelf bepaalt welke van de 63 skills moeten
vuren — is duur en giswerk. Een bundel is de pragmatische versie: **jij kiest het
pakket, het pakket draait de juiste skills.** Voorspelbaar, opt-in, en goedkoop te
bouwen, want de [tags](./SKILLS.md) leveren de groepering al.

## 2. Hoe een skill nú draait (de basis)

Vibemind is geen agent-runtime; het is een launcher rond Claude Code terminal-panes.

- Een **pane** = een terminal met een Claude Code-sessie.
- Een **skill draaien** = `injectSkill(paneId, skill.body)` plakt de expert-prompt in
  die sessie (`src/lib/terminals.ts:289`), getriggerd door drag→drop in
  `src/App.tsx:382` (`handleDragEnd`).

Een bundel bouwt dus voort op exact deze primitive: hij injecteert prompt(s) in pane(s).

## 3. Datamodel

Toegevoegd in `src/types.ts`:

```ts
export type BundleMode = "conductor" | "parallel";

export interface Bundle {
  id: string;              // "bundle-prelaunch"
  name: string;            // "Pre-launch"
  description: string;     // NL — wanneer inzetten
  badge?: string;          // "LAUNCH"
  tags?: SkillTag[];       // filteren/bladeren, net als skills
  mode: BundleMode;
  skillIds: string[];      // member-skills (vibe-* ids), in volgorde
  conductorSkillId?: string; // optionele dirigent-skill (leidt de run)
  runNote?: string;        // overschrijft "waaier parallel uit" (zie §4)
}
```

Een bundel **bezit geen body** — hij verwijst naar member-skills via hun id. De
definities staan in `src/lib/bundles.ts` als `DEFAULT_BUNDLES` (zelfde patroon als
`DEFAULT_SKILLS`). De prompt wordt pas op uitvoeringsmoment samengesteld.

## 4. De twee runtime-modi

### Conductor (v0-default) — één pane, Claude waaiert intern uit
`buildBundlePrompt(bundle)` stelt **één** prompt samen:

```
# Bundel: <naam> + wanneer-inzetten
+ instructie: werk parallel via subagents, dedup, confidence-score, één rapport
## Kader / dirigent — <conductor skill body>      (bv. VibeGoLive's checklist)
## Lens 1..N — <elke member: naam + description + body>
## Synthese (verplicht) — dedup, P0/P1/P2, sla niet-toepasbare lenzen over, één verdict
```

Die tekst gaat via `injectSkill(paneId, prompt)` in één pane. Claude Code doet de
parallelle fan-out zélf met zijn Task/subagent-tools — dat is de "300 agents"-ervaring,
maar gecontroleerd en in één rapport samengevat.

**Volgorde-bundels (`runNote`).** Niet elke bundel is een waaier. "Feature end-to-end"
is een *pipeline* (plannen → wachten op go → bouwen → pas dán reviewen) en
"Incident & nazorg" ook (stabiliseren → diagnose → monitoring → postmortem). Zulke
bundels zetten `runNote`, en `buildBundlePrompt` vervangt daarmee de standaard
parallel-instructie in de header. De rest van de prompt (kader, lenzen, synthese)
blijft identiek.

- **Voordeel:** simpel, één sessie, hergebruikt de bestaande injectie-primitive 1-op-1.
- **Kost:** de prompt is groot. Pre-launch ≈ **60k tekens (~15k tokens)** — de som van 9
  member-bodies. Werkbaar voor Claude Code, maar dit is bewust de zware/grondige modus.

### Parallel (fase 2) — één pane per skill + synthese-pane
Voor elke member: `addPane(workspaceId, { title: skill.name })` → wacht tot de pty
klaar is → `injectSkill(pane.id, skill.body)`. Plus een afsluitende synthese-pane die de
outputs verzamelt.

- **Voordeel:** visueel ("kijk al je experts tegelijk werken"), elke pane krijgt maar
  één body (~6k tekens) i.p.v. de som.
- **Kost/complexiteit:** N sessies tegelijk (N× tokens) en je moet de **timing** oplossen
  (pty moet bestaan vóór `injectSkill`) en de outputs verzamelen voor de synthese. Daarom
  fase 2, niet v0.

## 5. Pre-launch — volledig voorbeeld

Definitie (`src/lib/bundles.ts`):

| Veld | Waarde |
|---|---|
| id | `bundle-prelaunch` · badge `LAUNCH` · mode `conductor` |
| conductor | `vibe-golive` (de go/no-go-checklist) |
| members | golive, harden, security, tenant-test, multitenant, auth, gdpr, supabase, deploy |
| tags | `app`, `security`, `devops` |

**Wat er gebeurt bij "Run":**
1. `buildBundlePrompt(prelaunch)` → kader = VibeGoLive's checklist, daarna 8 lenzen
   (hardening, bug-jacht, tenant-isolatie-tests, RLS-audit, auth, GDPR, Supabase, deploy),
   afgesloten met de synthese-instructie.
2. Inject in één pane. Claude loopt de GoLive-checklist af, vuurt per blok een subagent
   met de bijbehorende lens, dedupliceert, en levert één rapport: **GO / NO-GO** + de
   blokkers op volgorde.
3. VibeGoLive (die ik al bouwde) is letterlijk de dirigent — dit maakt z'n
   "checklist-tekst" uitvoerbaar.

## 6. De andere pakketten (allemaal in `bundles.ts`)

| Bundel | Conductor | Members | ~tokens | Wanneer |
|---|---|---|---|---|
| **Pre-launch** `LAUNCH` | VibeGoLive | 10 | ~18k | vlak vóór een launch of eerste betalende klant |
| **Beveiliging** `SECURITY` | VibeBeveiliging | 7 | ~13k | security-pas, "is dit veilig genoeg" |
| **Code-review (diep)** `REVIEW` | VibeUltraguard | 6 | ~13k | vóór een belangrijke merge |
| **Webdesign & UX** `FRONTEND` | VibeUI | 6 | ~11k | vóór design-handoff of oplevering |
| **Database** `DATA` | VibeSchema | 4 | ~6k | vóór een migratie op productie |
| **Testen & QA** `TESTING` | VibeTesten | 4 | ~7k | vóór je shipt of na een hardnekkige bug |
| **Groei & vindbaarheid** `GROWTH` | VibeSEO | 5 | ~15k | vóór/vlak na launch, om gevonden te worden |
| **Klantsite opleveren** `WEBSITE` | VibeOplevering | 8 | ~20k | klantwebsite live zetten + factureren (Juke) |
| **Website-relaunch** `RELAUNCH` | VibeRelaunch | 5 | ~12k | bestaande site vervangen zonder verkeersverlies |
| **Feature end-to-end** `FEATURE` | VibeArchitect | 7 | ~12k | begin van een niet-triviale feature (pipeline) |
| **Betalen & factureren** `BILLING` | VibeSaaS | 5 | ~9k | vóór de eerste euro, of bij foute facturen |
| **AI-features** `AI` | VibeLLMVeiligheid | 6 | ~9k | elke AI-feature die klantdata of geld raakt |
| **Snelheid & kosten** `SPEED` | VibePrestatie | 6 | ~10k | trage app of hard groeiende factuur |
| **Incident & nazorg** `INCIDENT` | VibeIncident | 4 | ~6k | tijdens/vlak na een storing (pipeline) |

Domein-bundels zijn in essentie "draai alles met tag X", maar **gecureerd** (bv. de
Beveiliging-bundel laat de AI-security-skills weg tenzij je AI hebt). De synthese-stap
slaat bovendien niet-toepasbare lenzen expliciet over.

## 7. UI-integratie (gebouwd)

1. **Bundels-strook** bovenaan `SkillsPanel.tsx` via `BundlesSection` in
   `src/components/BundlesPanel.tsx`, gevoed door `DEFAULT_BUNDLES`.
2. **Draggen** van een bundel-kaart op een pane → tak `data?.kind === "bundle"` in
   `handleDragEnd` (`src/App.tsx`) → `injectSkill(paneId, buildBundlePrompt(bundle, skills))`.
   De prompt wordt gebouwd uit de **live** skills uit de store, dus jouw edits tellen mee.
3. **Kosten-hint** op elke kaart: "N lenzen · ~Xk tokens", berekend uit de member-bodies.
4. **Zoeken** filtert bundels mee op naam, badge en omschrijving (voorheen verdwenen de
   hele strook zodra je iets typte).

Geen wijziging nodig aan `store/persist.ts` zolang bundels statische defaults zijn: nieuwe
bundels landen bij de volgende app-build vanzelf. Custom bundels (zelf samenstellen uit
tags/skills) = latere uitbreiding; dan krijgt `Bundle` een persist-laag zoals skills
(`BUNDLES_VERSION` staat klaar, nu op 2).

## 8. Wat nu klaar is vs. te doen

- **Klaar:** `Bundle`-type (incl. `runNote`), `DEFAULT_BUNDLES` (14 pakketten),
  `getBundleSkills()` + `buildBundlePrompt()`, en de volledige UI-haak (strook, drag,
  kosten-hint, zoeken). Gevalideerd door `node scripts/gen-skills-doc.mjs`: alle member-ids
  bestaan en elke conductor staat in z'n eigen `skillIds`.
- **Klaar: klik-om-te-spawnen.** De knop **"als stappen"** op elke bundelkaart
  draait de lenzen één voor één in een verse pane. De pty-ready-timing die dit
  blokkeerde is opgelost met `waitForPaneReady()` in `src/lib/terminals.ts`: die
  wacht tot de terminal-handle bestaat (`addPane` zet de pane alleen in de store —
  `ensureTerminal` start pas als `TerminalPane` mount), dan op de spawn-promise, en
  dan tot de REPL z'n prompt getekend heeft. Zie [RUNS.md](./RUNS.md) §5.
- **Klaar: bundel → pipeline.** `flowFromBundle()` in `src/lib/flows.ts` maakt van
  elke bundel een flow: één stap per member-skill, een poort na de eerste stap bij
  een `runNote`-bundel, en de bestaande synthese-instructie als slotstap. Slepen
  blijft de conductor-prompt in één pane — dat is voor een waaier van lenzen nog
  altijd goedkoper.
- **Later: parallel-modus** (fase 2). Technisch kan het nu (`waitForPaneReady` +
  de vastgelegde `run.output` per pane als bron voor de synthese-prompt), maar N
  agents die tegelijk in dezelfde werkmap schrijven conflicteren. De echte
  oplossing is een git-worktree per pane; dat is een eigen project.
- **Later:** custom/gebruiker-bundels met persist. `BUNDLES_VERSION` staat op 2
  maar wordt door geen migratie gebruikt; flows dekken die behoefte inmiddels wel
  (die hebben `flows.json` + `FLOWS_VERSION` en een editor).
