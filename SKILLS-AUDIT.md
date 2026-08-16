# Auditrapport — Vibemind skill-library

---

# Ronde 2 — 2026-08-16 · SKILLS_VERSION 14 → 15 · BUNDLES_VERSION 1 → 2

_Scope: hele library opnieuw nagekeken, hoofdskills aangescherpt, gaten gevuld richting het echte werk (Juke-klantsites + CRM, Beheerly-SaaS)._

## Wat er mis was en gefixt is

| # | Bevinding | Impact | Fix |
|---|---|---|---|
| 1 | **1663 overbodige backslashes.** Inline code stond in de bodies als drie backslashes + backtick; in een template literal wordt dat een backslash **plus** een backtick. Elke geïnjecteerde prompt bevatte dus zichtbare backslashes rond elk stukje code. | Alle 63 skills | Teruggebracht tot één backslash + backtick; de generator faalt nu als het terugkomt. |
| 2 | **Badge-botsing** `PROMPT` (VibePrompt + VibePromptCoach). | 2 skills | VibePromptCoach → `COACH`. |
| 3 | **Geen Next.js App Router-dekking**, terwijl crm-juke én Beheerly er volledig op draaien. Een `"use server"`-functie is een publiek POST-endpoint; geen enkele skill zei dat. | Groot beveiligingsgat | Nieuwe skill **VibeNext** + kruisverwijzingen in VibeUltraguard (lens 1 + 2) en VibeReview. |
| 4 | **Verbeteringen aan bestaande defaults bereikten bestaande installs nooit** — `bootstrapSkills` seedt bij een bump alleen nieuwe id's. | Alle updates | `refreshDefaultSkills()` in de store + knop **"Update built-ins"** in het skills-paneel (eigen skills blijven staan). |
| 5 | **Zoeken verborg de bundels** (`query === "" && <BundlesSection/>`). | UI | Bundels filteren nu mee op naam/badge/omschrijving. |
| 6 | Docs waren "auto-gegenereerd" maar met de hand bijgehouden. | Onderhoud | `scripts/gen-skills-doc.mjs` genereert `SKILLS.md` én valideert (dubbele id's/badges, onbekende tags, ontbrekende trigger-zin, bundel-members die niet bestaan). |

## Aangescherpte hoofdskills

- **VibeUltraguard** — expliciete parallelle fan-out (één subagent per lens, scoring blijft bij de dirigent); Next.js-hazards in de bug-lens; server actions/RPC als trust boundary in de security-lens (CWE-639).
- **VibeReview** — stack-blok uitgebreid met Next.js App Router (server action zonder eigen authz, ontbrekende `revalidate`, `await` op `cookies()/params`, secret in een client-geïmporteerde module, `redirect()` in `try/catch`).
- **VibeArchitect** — nieuwe **Step 0: read before you plan** (CLAUDE.md/AGENTS.md, het dichtstbijzijnde bestaande patroon, grep vóór je een helper schrijft). Het plan opent nu met "Pattern I'm following: …".
- **VibeGoLive** — jargon uit de blockers gehaald (was letterlijk over syndici geschreven), tenant-bewijs over álle oppervlakken, nieuwe **AI-features**-sectie (injection, kostenplafond, DPA, AI-labeling), European Accessibility Act en Belgische e-facturatie in de juridische sectie, en een strengere productie-rooktest.

## Nieuwe skills (63 → 67)

| Skill | Badge | Waarom |
|---|---|---|
| **VibeNext** | `NEXT` | App Router-review: server actions als publiek endpoint, client/server-grens + secret-lekken, caching/revalidate, async `cookies()/params`, middleware ≠ autorisatie, route handlers en runtime. Levert een boundary-matrix per action. |
| **VibeRelaunch** | `RELAUNCH` | Bestaande site vervangen zonder rankingverlies: URL-inventaris, 1-op-1 redirect-map, pariteit, staging-noindex, DNS-cutover, en monitoring dag 1 → dag 30. |
| **VibeOplevering** | `HANDOVER` | Het opleverpakket voor een klant: eigendom/toegang-matrix (domein op naam van de klant!), env-inventaris, deploy/rollback-runbook, klantgids, onderhoudsvoorstel. Levert `OVERDRACHT.md` + een klantmail. |
| **VibeFacturatie** | `INVOICE` | Belgische/EU facturatie in code: onderbroken-vrije nummering, onwijzigbaarheid + creditnota's, verplichte vermeldingen, btw-beslisboom, centen als integers, mod-97 gestructureerde mededeling, Peppol/e-invoicing, 10 jaar bewaren. |

## Nieuwe bundels (7 → 14)

`Klantsite opleveren` (WEBSITE) · `Website-relaunch` (RELAUNCH) · `Feature end-to-end` (FEATURE) · `Betalen & factureren` (BILLING) · `AI-features` (AI) · `Snelheid & kosten` (SPEED) · `Incident & nazorg` (INCIDENT).

Daarnaast: `Pre-launch` en `Code-review (diep)` kregen VibeNext erbij, en het `Bundle`-type kreeg **`runNote`** — zodat een bundel die een *volgorde* is (Feature end-to-end, Incident & nazorg) de standaard "waaier parallel uit"-instructie overschrijft in plaats van tegelijk te plannen en te reviewen.

## Open punten

- De tekstverbeteringen van deze ronde landen op bestaande desktop-installs pas na een klik op **Update built-ins** (of Reset to defaults). Nieuwe installs en de web-versie krijgen ze meteen.
- Tijdgebonden claims om periodiek te herzien: EAA-scope, Belgische Peppol-mandaatdetails, Next.js-defaults per major (VibeNext zegt zelf "check de installed version").
- Klik-om-te-spawnen voor bundels is nog niet gebouwd (zie `BUNDLES.md` §8).

---

# Ronde 1 — 2026-06-21 · SKILLS_VERSION 13 → 14

_Scope: alle skills in `src/lib/skills.ts`_

## Samenvatting

De bibliotheek is **kwalitatief sterk en opvallend actueel** (OWASP 2025, INP/CWV, TS 5.x, Supabase RLS, Stripe 2025). Van de 60 bestaande skills hadden er **geen enkele inhoudelijk "fix nodig"**: 1 echte fout (een verouderde URL), 1 badge-botsing, en 10 trigger-aanscherpingen (descriptions die te lang/te breed waren). Daarnaast: een **tag-systeem** over alle skills, **3 nieuwe pre-launch skills**, en een **browsbare index** (`SKILLS.md`).

| Wat | Aantal |
|---|---|
| Skills geaudit | 60 |
| Doorgevoerde wijzigingen | 12 (1 fout, 1 badge, 10 trigger-tweaks) |
| Skills getagd | 63/63 |
| Nieuwe skills | 3 (VibeHarden, VibeTenantTest, VibeGoLive) |
| Totaal nu | 63 |

## 1. Doorgevoerde wijzigingen

| Skill | Type | Wat & waarom |
|---|---|---|
| **VibeCraft** | Aangescherpt | Description was een volledige body-dump → ingekort tot scherpe trigger + scope-grens (VibeReview/VibePrestatie). |
| **VibeDocs** | Aangescherpt | Trigger-grens met VibeShip (changelogs) / VibePRD / VibePostmortem toegevoegd; voorheen kon copy-werk hier mis-vuren. |
| **VibePromptCoach** | Aangescherpt | Trigger was te dominant ("verplicht bij ELKE taak") → ingeperkt tot écht-ambigue briefs, met expliciete skip-gevallen. |
| **VibePostmortem** | Aangescherpt | Te lange description (body-recap) → ingekort tot kerntrigger + grens met VibeIncident. |
| **VibeOntwerp** | Aangescherpt | Onderscheidde zich niet van VibeUI → "pure esthetiek, niet functie/a11y" + doorverwijzingen toegevoegd. |
| **VibeA11y** | Fout gefixt | Verouderde APG-URL (w3c.github.io/aria-practices) → w3.org/WAI/ARIA/apg/. |
| **VibeTekst** | Aangescherpt | Lokalisatie-klaar expliciet in de trigger; scope iets verbreed naar bevestigingen/empty-states. |
| **VibeSchema** | Fout gefixt | Badge DATA botste met VibeData → badge SCHEMA. |
| **VibeAuth** | Aangescherpt | Trigger-grens naar tenant-isolatie/authz (→ VibeMultiTenant) toegevoegd; OAuth 2.1/passkeys expliciet. |
| **VibeQueue** | Aangescherpt | Description was een bullet-dump → ingekort tot trigger; details staan in de body. |
| **VibeRAG** | Aangescherpt | Description was een mini-body → ingekort tot trigger. |
| **VibeMCP** | Aangescherpt | Description was een feature-dump → ingekort tot trigger. |

## 2. Tag-systeem (Phase 2)

Nieuw veld `tags?: SkillTag[]` op het `Skill`-type (optioneel zodat door gebruikers gemaakte skills blijven werken). Vaste vocabulaire van 12 cross-cutting tags: `app, frontend, backend, database, security, testing, devops, ai, growth, content, quality, workflow`. Alle 63 skills dragen 1–4 tags. Volledige tag → skill-index staat in **`SKILLS.md`**.

## 3. Nieuwe skills (Phase 3)

### VibeHarden `HARDEN`  ·  tags: `security`, `devops`, `backend`

Pre-launch security-hardening: de proactieve dichttimmer-pas vóór je live gaat — niet het reviewen van een diff (dat ....

### VibeTenantTest `ISO-TEST`  ·  tags: `security`, `testing`, `database`, `backend`

Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (di....

### VibeGoLive `GOLIVE`  ·  tags: `app`, `devops`, `security`, `workflow`

Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar....

## 4. Kanttekeningen & bewust níet gewijzigd

- **VibeShip** — Cosmetisch: id (vibe-github) ≠ name (VibeShip). Bewust niet gewijzigd — id veranderen breekt opgeslagen referenties.
- **VibeStijl** — Cosmetisch: body predikt "vermijd Inter" maar snippet gebruikt Inter Tight (≠ Inter). Niet kritiek, niet gewijzigd.
- **VibeEvals** — Te verifiëren: "Lindon/Lambdin" lijkt een verbastering (verwacht Lindon & Malek / Howard et al.). Lage impact.
- **VibeSEO** — Houdbaarheidsdatum: "Dec 2025 core update"-claim is tijdgebonden.
- **VibeAEO** — Houdbaarheidsdatum: AutoGEO (ICLR 2026) + citatie-stats zijn tijdgebonden.
- **VibeGDPR** — Houdbaarheidsdatum: DPF-adequaatheid / CJEU-appeal (C-703/25 P) is een bewegend dossier — periodiek herzien.
- **Propagatie naar desktop (Tauri):** `persist.ts` seedt bij een versie-bump alleen nieuwe id’s en pruunt verwijderde — bestaande skills worden niet overschreven (om gebruikers-edits te sparen). Web toont altijd verse `DEFAULT_SKILLS`. Gevolg: de 3 nieuwe skills + tags bereiken desktop via de bump; de tekst-tweaks aan bestaande skills bereiken alleen web en nieuwe installs.

## 5. Volledige scoretabel (alle 63)

| Skill | Wat het doet | Categorie | Tags | Verdict |
|---|---|---|---|---|
| VibeAgent | Agent-ontwerp review (Claude Agent SDK of hand-rolled loop) | AI | `ai` `security` | Behouden |
| VibeEvals | LLM eval-framework review. Testset, grading rubrics (pairwise > absolute voor subjectieve kwaliteit), judge-kalibrati... | AI | `ai` `testing` `quality` | Behouden |
| VibeLLMVeiligheid | LLM-veiligheidsreview. Prompt injection, output-validatie, indirecte injection via RAG/web, rate limits, secret-lekkage | AI | `ai` `security` `quality` | Behouden |
| VibeMCP | Model Context Protocol server-design review: spec-compliance (rev 2025-06-18), strikte tool-schemas + server-side her... | AI | `ai` `backend` `security` | Aangescherpt |
| VibePrompt | Prompt-engineering review (van bestaande prompts in code) | AI | `ai` `quality` | Behouden |
| VibeRAG | RAG-pipeline review: chunking, Anthropic Contextual Retrieval, hybride dense+BM25-retrieval met reranking, query-rewr... | AI | `ai` `backend` `quality` | Aangescherpt |
| VibeAPI | API-contract review in fasen: inventariseer gewijzigde endpoints via git diff, check tegen OpenAPI, detecteer breakin... | Backend | `backend` `quality` | Behouden |
| VibeAuth | Auth-implementatie review: identiteit bewijzen — wachtwoorden, sessies, JWT, OAuth 2.1 + PKCE, 2FA/TOTP, passkeys/Web... | Backend | `security` `backend` | Aangescherpt |
| VibeBetaling | Betalingsintegratie review. Stripe/provider-patronen, webhooks, idempotentie, currency handling, PCI scope, dunning | Backend | `backend` `security` | Behouden |
| VibeCache | Caching strategie review: Redis/Memcached/CDN/in-memory | Backend | `backend` `database` | Behouden |
| VibeEmail | Transactionele email review: SPF/DKIM/DMARC mét alignment, Gmail/Yahoo/Outlook bulk-sender regels (RFC 8058 one-click... | Backend | `backend` `growth` | Behouden |
| VibeGDPR | GDPR / Belgische AVG privacy-by-design review | Backend | `security` `backend` `app` | Behouden |
| VibeHarden | Pre-launch security-hardening: de proactieve dichttimmer-pas vóór je live gaat — niet het reviewen van een diff (dat ... | Backend | `security` `devops` `backend` | 🆕 Nieuw |
| VibeMultiTenant | Multi-tenant isolatie + Supabase RLS-audit | Backend | `security` `database` `backend` `app` | Behouden |
| VibeQueue | Background-jobs / queue review: BullMQ/Sidekiq/SQS/Cloud Tasks | Backend | `backend` `workflow` | Aangescherpt |
| VibeRealtime | Realtime / websocket review. Authn/authz op elk event, reconnect-strategie, backpressure, optimistic UI | Backend | `backend` `frontend` | Behouden |
| VibeSaaS | SaaS-businessmodel-mechanica in code: plan/entitlement-architectuur (één entitlements-module, plan als data — nooit v... | Backend | `backend` `app` `growth` | Behouden |
| VibeSchema | Database-migratie veiligheid voor Postgres én MySQL/InnoDB | Backend | `database` `quality` | Fout gefixt |
| VibeSupabase | Supabase-specifieke correctheid + beveiliging | Backend | `backend` `database` `security` `devops` | Behouden |
| VibeUpload | Beveiligde file-upload review over de hele pipeline: intake, magic-byte validatie, presigned-URL valkuilen (size niet... | Backend | `security` `backend` | Behouden |
| VibeWebhook | Webhook-betrouwbaarheid, in- en uitgaand (Stripe, Supabase, providers) | Backend | `backend` `security` `devops` | Behouden |
| VibeDeploy | Pre-deploy checklist. Tests, migraties, env vars, feature flags, health checks, rollback-plan, post-deploy watch | DevOps | `devops` `workflow` `quality` | Behouden |
| VibeFlags | Feature-flag hygiene om flag-debt te voorkomen | DevOps | `devops` `workflow` `quality` | Behouden |
| VibeGoLive | Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar... | DevOps | `app` `devops` `security` `workflow` | 🆕 Nieuw |
| VibeIncident | Live incident response playbook van page tot resolution | DevOps | `devops` `workflow` | Behouden |
| VibeKosten | Cloud + LLM cost review met unit economics | DevOps | `devops` `ai` `quality` | Behouden |
| VibeObservability | Volledige telemetry + alerting voor één service (merge van observability + monitoring) | DevOps | `devops` `backend` | Behouden |
| VibeA11y | Toegankelijkheidsaudit volgens WCAG 2.2 AA | Frontend | `frontend` `quality` `content` | Fout gefixt |
| VibeAnimatie | Animatie-review. Doelgerichte motion, duur, easing-curves, prefers-reduced-motion, GPU-vriendelijke properties | Frontend | `frontend` `quality` | Behouden |
| VibeCorporate | Pre-committed design system voor corporate-trusted (B2B fintech, insurance, enterprise) | Frontend | `frontend` | Behouden |
| VibeDarkTech | Pre-committed design system voor dark-tech (devtools, AI products, terminal-style apps) | Frontend | `frontend` | Behouden |
| VibeData | Data-fetching en server-state review voor React apps: TanStack Query/SWR vs client state, optimistic mutations met ro... | Frontend | `frontend` `quality` | Behouden |
| VibeFormulieren | Formulieren-ontwerp review. Validatie-timing, foutplaatsing, autocomplete/inputmode/enterkeyhint, schema-validatie cl... | Frontend | `frontend` `growth` `quality` | Behouden |
| VibeMobiel | Mobile / touch-specifieke review. Tap targets, virtueel toetsenbord (visualViewport), safe areas, gesture-conflicten,... | Frontend | `frontend` `quality` | Behouden |
| VibeModern | Pre-committed design system voor modern-minimalist | Frontend | `frontend` | Behouden |
| VibeOntwerp | Pure visuele polish-pass — esthetiek, niet functie of toegankelijkheid | Frontend | `frontend` `quality` `content` | Aangescherpt |
| VibeResponsive | Responsive/adaptieve layout-audit van 320px tot ultrawide | Frontend | `frontend` `quality` | Behouden |
| VibeStijl | Design-direction generator: jij beschrijft je website-type en brand-vibe (modern, luxueus, speels, brutalist, corpora... | Frontend | `frontend` `content` | Behouden |
| VibeTekst | UI microcopy-review: buttons, foutmeldingen, lege staten, CTA's, bevestigingen — plain language, actie-gericht, consi... | Frontend | `content` `frontend` `quality` | Aangescherpt |
| VibeTokens | Design-token architectuur-audit: primitive → semantic → component tiers, W3C DTCG-format, Tailwind v4 @theme vs v3 co... | Frontend | `frontend` `quality` | Behouden |
| VibeUI | Senior product-engineer review van UI-wijzigingen | Frontend | `frontend` `quality` `testing` | Behouden |
| VibeUX | UX heuristische review (Nielsen + Laws of UX + cognitieve belasting) | Frontend | `frontend` `growth` `quality` | Behouden |
| VibeAEO | AI-zoekzichtbaarheid in één skill (merge van answer-engine + generative-engine optimalisatie) | Groei | `content` `growth` `ai` | Behouden |
| VibeAnalytics | Analytics- en measurement-audit die cijfers betrouwbaar maakt: GA4 vs privacy-first (Plausible/Umami/Fathom) vs produ... | Groei | `growth` `devops` `quality` | Behouden |
| VibeI18n | Internationalisatie review: locale-strategie, vertaalsleutels, ICU plurals via CLDR, de volledige Intl API-surface, g... | Groei | `frontend` `content` `quality` | Behouden |
| VibeLocalSEO | Lokale vindbaarheid voor Belgische/Vlaamse bedrijven: Google Business Profile-optimalisatie (primaire categorie als s... | Groei | `growth` `content` | Behouden |
| VibeOnboarding | Onboarding / activatie-flow review met benchmarks | Groei | `growth` `app` `frontend` | Behouden |
| VibeSEO | Comprehensive SEO audit met 20 categorieën, ~250 regels, evidence-backed findings, en SEO Health Score 0-100 met lett... | Groei | `content` `growth` `quality` | Behouden |
| VibeBeveiliging | Senior security-engineer review op OWASP Top 10 + CWE Top 25 | Kwaliteit | `security` `backend` `database` | Behouden |
| VibeCraft | Code-craft review van de diff: gedrags-behoudende kwaliteit in één pass — naming, vereenvoudiging (YAGNI, Rule of Thr... | Kwaliteit | `quality` `frontend` `workflow` | Aangescherpt |
| VibeDocs | Schrijft developer-documentatie voor de gewijzigde code: README, function/component/route-referentie (éénregel-doel, ... | Kwaliteit | `content` `quality` `workflow` | Aangescherpt |
| VibePrestatie | Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, miss... | Kwaliteit | `quality` `frontend` `database` `devops` | Behouden |
| VibeReview | Onafhankelijke second-opinion reviewer met verse ogen op de diff | Kwaliteit | `quality` `testing` `backend` | Behouden |
| VibeTenantTest | Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (di... | Kwaliteit | `security` `testing` `database` `backend` | 🆕 Nieuw |
| VibeTesten | Schrijft of fixt tests met golden path + boundary + error + onverwachte input | Kwaliteit | `testing` `frontend` `quality` `workflow` | Behouden |
| VibeUltraguard | De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) me... | Kwaliteit | `quality` `security` `testing` `workflow` | Behouden |
| VibeArchitect | Plant de implementatie voordat er code wordt geschreven | Workflow | `app` `workflow` `devops` `quality` | Behouden |
| VibeDebug | Behandelt bugs als incidenten: reproduceren, hypothese-ledger, geautomatiseerde git bisect, Five Whys — geen fix tot ... | Workflow | `testing` `workflow` `quality` | Behouden |
| VibePostmortem | Blameless postmortem na een opgelost incident: UTC-tijdlijn, impact in cijfers (users + revenue + duur + SLO-burn), r... | Workflow | `workflow` `devops` `quality` | Aangescherpt |
| VibePRD | Schrijft een gefocuste product spec / PRD | Workflow | `workflow` `app` `growth` | Behouden |
| VibePromptCoach | Pre-flight prompt-herschrijver: zet jouw vage, korte of Nederlandse brief om in een scherpe Engelse prompt, toont hem... | Workflow | `ai` `workflow` `content` | Aangescherpt |
| VibeRefactor | Begrensde gedrags-behouden refactor met safety nets: pinning tests eerst, het net bewijzen met een opzettelijke breuk... | Workflow | `quality` `workflow` `testing` | Behouden |
| VibeShip | Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog) | Workflow | `workflow` `devops` `content` `quality` | Behouden |

---
_Geaudit door 6 parallelle review-agents (10 skills elk), gesynthetiseerd en toegepast. Scores per dimensie (trigger/scope/accuraatheid/dode content) onderliggend; hier samengevat tot verdict._
