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

| Bundel | Conductor | Members | Tags |
|---|---|---|---|
| **Pre-launch** `LAUNCH` | VibeGoLive | 9 | app, security, devops |
| **Beveiliging** `SECURITY` | VibeBeveiliging | 7 | security |
| **Code-review (diep)** `REVIEW` | VibeUltraguard | 5 | quality, testing, security |
| **Webdesign & UX** `FRONTEND` | VibeUI | 6 | frontend |
| **Database** `DATA` | VibeSchema | 4 | database |
| **Testen & QA** `TESTING` | VibeTesten | 4 | testing |
| **Groei & vindbaarheid** `GROWTH` | VibeSEO | 5 | growth, content |

Domein-bundels zijn in essentie "draai alles met tag X", maar **gecureerd** (bv. de
Beveiliging-bundel laat de AI-security-skills weg tenzij je AI hebt). De synthese-stap
slaat bovendien niet-toepasbare lenzen expliciet over.

## 7. UI-integratie (nog te bouwen — v0-scope)

Minimale, additieve inbouw (raakt bestaande skills niet):

1. **Bundels-strook** boven of naast `SkillsPanel.tsx` — een rij bundel-kaarten
   (naam + badge + member-telling), gevoed door `DEFAULT_BUNDLES`.
2. **Draggen** een bundel-kaart op een pane → in `handleDragEnd` (`App.tsx:382`) een tak
   `data?.kind === "bundle"` → `injectSkill(paneId, buildBundlePrompt(bundle))`.
   (Eén nieuwe `kind`, hergebruikt de bestaande injectie — kleinste haak.)
3. **Klik** op een bundel-kaart → spawn een verse pane in de actieve workspace en run hem
   daarin, zodat je niet eerst een pane hoeft te slepen.
4. **Kosten-hint** op de kaart: toon vooraf "± N lenzen / ~Xk tokens" zodat opt-in geen
   verrassing op de factuur is.

Geen wijziging nodig aan `store/persist.ts` zolang bundels statische defaults zijn.
Custom bundels (gebruiker stelt eigen pakket samen uit tags/skills) = latere uitbreiding;
dan krijgt `Bundle` een persist-laag zoals skills (`BUNDLES_VERSION` staat al klaar).

## 8. Wat nu klaar is vs. te doen

- **Klaar (data + logica):** `Bundle`-type, `DEFAULT_BUNDLES` (7 pakketten),
  `getBundleSkills()` en `buildBundlePrompt()` in `src/lib/bundles.ts`. Gevalideerd: alle
  member-ids bestaan, conductors kloppen.
- **Te bouwen (UI):** de bundel-strook + de `kind: "bundle"`-tak in `handleDragEnd` +
  klik-om-te-spawnen + kosten-hint. ~kleine, geïsoleerde frontend-klus.
- **Later:** parallel-modus (fase 2), custom/gebruiker-bundels met persist.
