# Vibemind — Skill-catalogus

> Gegenereerd uit `src/lib/skills.ts` en `src/lib/bundles.ts` — 67 skills en 14 bundels.
> Regenereer met `node scripts/gen-skills-doc.mjs` na elke wijziging, en bump `SKILLS_VERSION` in `src/store/index.ts`.

## Bundels

Een bundel is één sleepbare actie die meerdere skills in één run combineert (zie `BUNDLES.md`).

| Bundel | Badge | Dirigent | Lenzen | ~tokens | Wanneer |
|---|---|---|---|---|---|
| **Pre-launch** | `LAUNCH` | VibeGoLive | 10 | ~18k | De go/no-go-poort vóór je live gaat: laat al je launch-experts tegelijk de app nalopen — security dichttimmeren, tenant-isolatie bewijzen, RLS + auth ... |
| **Beveiliging** | `SECURITY` | VibeBeveiliging | 7 | ~13k | Laat al je beveiligings-skills tegelijk werken: exploit-jacht, security-hardening, auth, tenant-isolatie + RLS, Supabase-defaults en GDPR |
| **Code-review (diep)** | `REVIEW` | VibeUltraguard | 6 | ~13k | De volledige pre-merge review: bugs, security, code-craft, performance en tests in één sweep, met confidence-scoring en false-positive-filter |
| **Webdesign & UX** | `FRONTEND` | VibeUI | 6 | ~11k | Laat al je frontend-experts een scherm of flow nalopen: UI-integratie, visuele polish, toegankelijkheid (WCAG 2.2), UX-heuristiek, responsive layout e... |
| **Database** | `DATA` | VibeSchema | 4 | ~6k | Database-pas: migratie-veiligheid (expand/contract, CONCURRENTLY), Supabase-platform-valkuilen, tenant-isolatie/RLS en caching |
| **Testen & QA** | `TESTING` | VibeTesten | 4 | ~7k | Test-pas: tests schrijven/fixen, tenant-isolatie bewijzen via tests, gericht debuggen en (bij AI-features) evals |
| **Groei & vindbaarheid** | `GROWTH` | VibeSEO | 5 | ~15k | Groei-pas: klassieke SEO, AI-zoekzichtbaarheid (AEO), analytics-betrouwbaarheid, onboarding/activatie en lokale vindbaarheid (BE) |
| **Klantsite opleveren** | `WEBSITE` | VibeOplevering | 8 | ~20k | De volledige opleverpas voor een klantwebsite: snelheid en Core Web Vitals, vindbaarheid (SEO + lokaal/Google Business), toegankelijkheid, layout van ... |
| **Website-relaunch** | `RELAUNCH` | VibeRelaunch | 5 | ~12k | Een bestaande site vervangen zonder verkeer te verliezen: URL-inventaris en 1-op-1 redirect-map, content- en metadata-pariteit, geen staging-noindex i... |
| **Feature end-to-end** | `FEATURE` | VibeArchitect | 7 | ~12k | Een niet-triviale feature van plan tot merge: eerst een implementatieplan waar je op kan reageren, dan bouwen, dan pas de review-lenzen (schema-veilig... |
| **Betalen & factureren** | `BILLING` | VibeSaaS | 5 | ~9k | Alles wat met geld te maken heeft in één pas: plan/entitlement-architectuur, Stripe-integratie, webhooks die idempotent en geverifieerd zijn, Belgisch... |
| **AI-features** | `AI` | VibeLLMVeiligheid | 6 | ~9k | Review van alles wat een model raakt: prompt-injection en output-validatie vóór een tool of write vuurt, prompt-kwaliteit, retrieval, evals die regres... |
| **Snelheid & kosten** | `SPEED` | VibePrestatie | 6 | ~10k | Waar gaat tijd en geld naartoe: trage queries en N+1, caching op de juiste laag, server-state en over-fetching, Next.js-waterfalls en render-modus, LL... |
| **Incident & nazorg** | `INCIDENT` | VibeIncident | 4 | ~6k | Er is iets stuk in productie: eerst stabiliseren volgens playbook, dan de oorzaak echt vinden (reproduceren, hypotheses, bisect), dan de blinde vlek i... |

## Tag-vocabulaire

| Tag | Waarvoor |
|---|---|
| `app` | Productbreed: architectuur, SaaS-fundament, PRD, business. |
| `frontend` | UI, UX, design, styling, responsive, motion, a11y, forms. |
| `backend` | Server, API, integraties, queues, webhooks, e-mail. |
| `database` | Schema, queries, migraties, Supabase/Postgres, RLS, cache. |
| `security` | Beveiliging, auth, tenant-isolatie, GDPR/privacy, LLM-safety. |
| `testing` | Tests, QA, evals, debug-verificatie. |
| `devops` | Deploy, observability, incident, cost, feature-flags. |
| `ai` | LLM, agents, RAG, MCP, prompt-engineering. |
| `growth` | Onboarding/activatie, analytics, conversie, SEO-zichtbaarheid. |
| `content` | Copy, SEO/AEO, docs, i18n. |
| `quality` | Review, audit, refactor, performance, craft. |
| `workflow` | Proces: plannen, prompten, shippen, debuggen, opleveren. |

## Bladeren per tag

### `app` (8)

- **VibeArchitect** `PLAN` — Plant de implementatie voordat er code wordt geschreven
- **VibePRD** `PRODUCT` — Schrijft een gefocuste product spec / PRD
- **VibeMultiTenant** `TENANT` — Multi-tenant isolatie + Supabase RLS-audit
- **VibeGDPR** `GDPR` — GDPR / Belgische AVG privacy-by-design review
- **VibeOnboarding** `ONBOARD` — Onboarding / activatie-flow review met benchmarks
- **VibeSaaS** `SAAS` — SaaS-businessmodel-mechanica in code: plan/entitlement-architectuur (één entitlements-module, plan als data — nooit verspreide if-plan-checks), trials...
- **VibeGoLive** `GOLIVE` — Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar de juiste diepe skill
- **VibeFacturatie** `INVOICE` — Facturatie-logica in code getoetst aan Belgische/EU-regels: onderbroken-vrije nummering, onwijzigbaarheid na verzending (creditnota i.p.v

### `frontend` (22)

- **VibeCraft** `CRAFT` — Code-craft review van de diff: gedrags-behoudende kwaliteit in één pass — naming, vereenvoudiging (YAGNI, Rule of Three) en TypeScript-veiligheid (any...
- **VibePrestatie** `PERF` — Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, missende paginatie
- **VibeTesten** `TESTING` — Schrijft of fixt tests met golden path + boundary + error + onverwachte input
- **VibeUI** `FRONTEND` — Senior product-engineer review van UI-wijzigingen
- **VibeOntwerp** `DESIGN` — Pure visuele polish-pass — esthetiek, niet functie of toegankelijkheid
- **VibeA11y** `A11Y` — Toegankelijkheidsaudit volgens WCAG 2.2 AA
- **VibeUX** `UX` — UX heuristische review (Nielsen + Laws of UX + cognitieve belasting)
- **VibeTekst** `COPY` — UI microcopy-review: buttons, foutmeldingen, lege staten, CTA's, bevestigingen — plain language, actie-gericht, consistente stem, lokalisatie-klaar
- **VibeFormulieren** `FORMS` — Formulieren-ontwerp review
- **VibeAnimatie** `MOTION` — Animatie-review
- **VibeMobiel** `MOBILE` — Mobile / touch-specifieke review
- **VibeStijl** `STYLE` — Design-direction generator: jij beschrijft je website-type en brand-vibe (modern, luxueus, speels, brutalist, corporate, artisan, dark-tech, wellness,...
- **VibeModern** `MODERN` — Pre-committed design system voor modern-minimalist
- **VibeCorporate** `CORP` — Pre-committed design system voor corporate-trusted (B2B fintech, insurance, enterprise)
- **VibeDarkTech** `DARK` — Pre-committed design system voor dark-tech (devtools, AI products, terminal-style apps)
- **VibeTokens** `TOKENS` — Design-token architectuur-audit: primitive → semantic → component tiers, W3C DTCG-format, Tailwind v4 @theme vs v3 config, dark mode via token-remap (...
- **VibeData** `DATA` — Data-fetching en server-state review voor React apps: TanStack Query/SWR vs client state, optimistic mutations met rollback, staleTime/gcTime, races, ...
- **VibeRealtime** `REALTIME` — Realtime / websocket review
- **VibeI18n** `I18N` — Internationalisatie review: locale-strategie, vertaalsleutels, ICU plurals via CLDR, de volledige Intl API-surface, getal/datum/valuta-formatting, NL/...
- **VibeOnboarding** `ONBOARD` — Onboarding / activatie-flow review met benchmarks
- **VibeResponsive** `RESPONSIVE` — Responsive/adaptieve layout-audit van 320px tot ultrawide
- **VibeNext** `NEXT` — Next.js App Router-review: elke server action als publiek endpoint (eigen auth + ownership + schema-validatie), client/server-grens en secret-lekken, ...

### `backend` (22)

- **VibeBeveiliging** `SECURITY` — Senior security-engineer review op OWASP Top 10 + CWE Top 25
- **VibeReview** `REVIEW` — Onafhankelijke second-opinion reviewer met verse ogen op de diff
- **VibeAPI** `API` — API-contract review in fasen: inventariseer gewijzigde endpoints via git diff, check tegen OpenAPI, detecteer breaking changes, dan design-lenzen (RFC...
- **VibeObservability** `OBSERVE` — Volledige telemetry + alerting voor één service (merge van observability + monitoring)
- **VibeAuth** `AUTH` — Auth-implementatie review: identiteit bewijzen — wachtwoorden, sessies, JWT, OAuth 2.1 + PKCE, 2FA/TOTP, passkeys/WebAuthn, password reset, account re...
- **VibeBetaling** `PAYMENT` — Betalingsintegratie review
- **VibeUpload** `UPLOAD` — Beveiligde file-upload review over de hele pipeline: intake, magic-byte validatie, presigned-URL valkuilen (size niet afgedwongen op PUT), Supabase St...
- **VibeRealtime** `REALTIME` — Realtime / websocket review
- **VibeEmail** `EMAIL` — Transactionele email review: SPF/DKIM/DMARC mét alignment, Gmail/Yahoo/Outlook bulk-sender regels (RFC 8058 one-click unsubscribe, spam-rate < 0.3% Po...
- **VibeCache** `CACHE` — Caching strategie review: Redis/Memcached/CDN/in-memory
- **VibeQueue** `QUEUE` — Background-jobs / queue review: BullMQ/Sidekiq/SQS/Cloud Tasks
- **VibeRAG** `RAG` — RAG-pipeline review: chunking, Anthropic Contextual Retrieval, hybride dense+BM25-retrieval met reranking, query-rewriting, grounding/citatie-afdwingi...
- **VibeMCP** `MCP` — Model Context Protocol server-design review: spec-compliance (rev 2025-06-18), strikte tool-schemas + server-side hervalidatie, Streamable HTTP-transp...
- **VibeMultiTenant** `TENANT` — Multi-tenant isolatie + Supabase RLS-audit
- **VibeGDPR** `GDPR` — GDPR / Belgische AVG privacy-by-design review
- **VibeSupabase** `SUPABASE` — Supabase-specifieke correctheid + beveiliging
- **VibeWebhook** `WEBHOOK` — Webhook-betrouwbaarheid, in- en uitgaand (Stripe, Supabase, providers)
- **VibeSaaS** `SAAS` — SaaS-businessmodel-mechanica in code: plan/entitlement-architectuur (één entitlements-module, plan als data — nooit verspreide if-plan-checks), trials...
- **VibeHarden** `HARDEN` — Pre-launch security-hardening: de proactieve dichttimmer-pas vóór je live gaat — niet het reviewen van een diff (dat is VibeBeveiliging)
- **VibeTenantTest** `ISO-TEST` — Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (die audit de RLS-policies; deze val...
- **VibeNext** `NEXT` — Next.js App Router-review: elke server action als publiek endpoint (eigen auth + ownership + schema-validatie), client/server-grens en secret-lekken, ...
- **VibeFacturatie** `INVOICE` — Facturatie-logica in code getoetst aan Belgische/EU-regels: onderbroken-vrije nummering, onwijzigbaarheid na verzending (creditnota i.p.v

### `database` (7)

- **VibeBeveiliging** `SECURITY` — Senior security-engineer review op OWASP Top 10 + CWE Top 25
- **VibePrestatie** `PERF` — Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, missende paginatie
- **VibeSchema** `SCHEMA` — Database-migratie veiligheid voor Postgres én MySQL/InnoDB
- **VibeCache** `CACHE` — Caching strategie review: Redis/Memcached/CDN/in-memory
- **VibeMultiTenant** `TENANT` — Multi-tenant isolatie + Supabase RLS-audit
- **VibeSupabase** `SUPABASE` — Supabase-specifieke correctheid + beveiliging
- **VibeTenantTest** `ISO-TEST` — Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (die audit de RLS-policies; deze val...

### `security` (16)

- **VibeUltraguard** `ULTRA` — De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) met confidence-scoring (0/25/50/75/...
- **VibeBeveiliging** `SECURITY` — Senior security-engineer review op OWASP Top 10 + CWE Top 25
- **VibeAuth** `AUTH` — Auth-implementatie review: identiteit bewijzen — wachtwoorden, sessies, JWT, OAuth 2.1 + PKCE, 2FA/TOTP, passkeys/WebAuthn, password reset, account re...
- **VibeBetaling** `PAYMENT` — Betalingsintegratie review
- **VibeUpload** `UPLOAD` — Beveiligde file-upload review over de hele pipeline: intake, magic-byte validatie, presigned-URL valkuilen (size niet afgedwongen op PUT), Supabase St...
- **VibeAgent** `AGENT` — Agent-ontwerp review (Claude Agent SDK of hand-rolled loop)
- **VibeLLMVeiligheid** `SAFETY` — LLM-veiligheidsreview
- **VibeMCP** `MCP` — Model Context Protocol server-design review: spec-compliance (rev 2025-06-18), strikte tool-schemas + server-side hervalidatie, Streamable HTTP-transp...
- **VibeMultiTenant** `TENANT` — Multi-tenant isolatie + Supabase RLS-audit
- **VibeGDPR** `GDPR` — GDPR / Belgische AVG privacy-by-design review
- **VibeSupabase** `SUPABASE` — Supabase-specifieke correctheid + beveiliging
- **VibeWebhook** `WEBHOOK` — Webhook-betrouwbaarheid, in- en uitgaand (Stripe, Supabase, providers)
- **VibeHarden** `HARDEN` — Pre-launch security-hardening: de proactieve dichttimmer-pas vóór je live gaat — niet het reviewen van een diff (dat is VibeBeveiliging)
- **VibeTenantTest** `ISO-TEST` — Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (die audit de RLS-policies; deze val...
- **VibeGoLive** `GOLIVE` — Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar de juiste diepe skill
- **VibeNext** `NEXT` — Next.js App Router-review: elke server action als publiek endpoint (eigen auth + ownership + schema-validatie), client/server-grens en secret-lekken, ...

### `testing` (8)

- **VibeUltraguard** `ULTRA` — De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) met confidence-scoring (0/25/50/75/...
- **VibeReview** `REVIEW` — Onafhankelijke second-opinion reviewer met verse ogen op de diff
- **VibeTesten** `TESTING` — Schrijft of fixt tests met golden path + boundary + error + onverwachte input
- **VibeDebug** `DEBUG` — Behandelt bugs als incidenten: reproduceren, hypothese-ledger, geautomatiseerde git bisect, Five Whys — geen fix tot de diagnose op papier staat
- **VibeRefactor** `REFACTOR` — Begrensde gedrags-behouden refactor met safety nets: pinning tests eerst, het net bewijzen met een opzettelijke breuk, kleine stappen, LSP/codemod voo...
- **VibeUI** `FRONTEND` — Senior product-engineer review van UI-wijzigingen
- **VibeEvals** `EVAL` — LLM eval-framework review
- **VibeTenantTest** `ISO-TEST` — Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (die audit de RLS-policies; deze val...

### `devops` (16)

- **VibePrestatie** `PERF` — Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, missende paginatie
- **VibeArchitect** `PLAN` — Plant de implementatie voordat er code wordt geschreven
- **VibeShip** `SHIP` — Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog)
- **VibePostmortem** `POSTMORTEM` — Blameless postmortem na een opgelost incident: UTC-tijdlijn, impact in cijfers (users + revenue + duur + SLO-burn), root cause als systeemfout, action...
- **VibeObservability** `OBSERVE` — Volledige telemetry + alerting voor één service (merge van observability + monitoring)
- **VibeAnalytics** `ANALYTICS` — Analytics- en measurement-audit die cijfers betrouwbaar maakt: GA4 vs privacy-first (Plausible/Umami/Fathom) vs product analytics (PostHog/Mixpanel), ...
- **VibeDeploy** `DEPLOY` — Pre-deploy checklist
- **VibeIncident** `INCIDENT` — Live incident response playbook van page tot resolution
- **VibeFlags** `FLAGS` — Feature-flag hygiene om flag-debt te voorkomen
- **VibeKosten** `COST` — Cloud + LLM cost review met unit economics
- **VibeSupabase** `SUPABASE` — Supabase-specifieke correctheid + beveiliging
- **VibeWebhook** `WEBHOOK` — Webhook-betrouwbaarheid, in- en uitgaand (Stripe, Supabase, providers)
- **VibeHarden** `HARDEN` — Pre-launch security-hardening: de proactieve dichttimmer-pas vóór je live gaat — niet het reviewen van een diff (dat is VibeBeveiliging)
- **VibeGoLive** `GOLIVE` — Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar de juiste diepe skill
- **VibeRelaunch** `RELAUNCH` — Website-migratie of redesign zonder verkeer- en rankingverlies: URL-inventaris, 1-op-1 redirect-map met 301's, content- en metadata-pariteit, staging-...
- **VibeOplevering** `HANDOVER` — Bouwt het opleverpakket voor een klantproject: wat er geleverd is, wie welke toegang bezit (domein, DNS, hosting, repo, analytics, mailbox), een secre...

### `ai` (9)

- **VibePromptCoach** `COACH` — Pre-flight prompt-herschrijver: zet jouw vage, korte of Nederlandse brief om in een scherpe Engelse prompt, toont hem, en wacht op bevestiging vóór er...
- **VibePrompt** `PROMPT` — Prompt-engineering review (van bestaande prompts in code)
- **VibeAgent** `AGENT` — Agent-ontwerp review (Claude Agent SDK of hand-rolled loop)
- **VibeLLMVeiligheid** `SAFETY` — LLM-veiligheidsreview
- **VibeEvals** `EVAL` — LLM eval-framework review
- **VibeRAG** `RAG` — RAG-pipeline review: chunking, Anthropic Contextual Retrieval, hybride dense+BM25-retrieval met reranking, query-rewriting, grounding/citatie-afdwingi...
- **VibeMCP** `MCP` — Model Context Protocol server-design review: spec-compliance (rev 2025-06-18), strikte tool-schemas + server-side hervalidatie, Streamable HTTP-transp...
- **VibeAEO** `AEO` — AI-zoekzichtbaarheid in één skill (merge van answer-engine + generative-engine optimalisatie)
- **VibeKosten** `COST` — Cloud + LLM cost review met unit economics

### `growth` (11)

- **VibePRD** `PRODUCT` — Schrijft een gefocuste product spec / PRD
- **VibeUX** `UX` — UX heuristische review (Nielsen + Laws of UX + cognitieve belasting)
- **VibeFormulieren** `FORMS` — Formulieren-ontwerp review
- **VibeEmail** `EMAIL` — Transactionele email review: SPF/DKIM/DMARC mét alignment, Gmail/Yahoo/Outlook bulk-sender regels (RFC 8058 one-click unsubscribe, spam-rate < 0.3% Po...
- **VibeSEO** `SEO` — Comprehensive SEO audit met 20 categorieën, ~250 regels, evidence-backed findings, en SEO Health Score 0-100 met letter grade
- **VibeAEO** `AEO` — AI-zoekzichtbaarheid in één skill (merge van answer-engine + generative-engine optimalisatie)
- **VibeAnalytics** `ANALYTICS` — Analytics- en measurement-audit die cijfers betrouwbaar maakt: GA4 vs privacy-first (Plausible/Umami/Fathom) vs product analytics (PostHog/Mixpanel), ...
- **VibeOnboarding** `ONBOARD` — Onboarding / activatie-flow review met benchmarks
- **VibeLocalSEO** `LOCAL` — Lokale vindbaarheid voor Belgische/Vlaamse bedrijven: Google Business Profile-optimalisatie (primaire categorie als sterkste hefboom), local pack-fact...
- **VibeSaaS** `SAAS` — SaaS-businessmodel-mechanica in code: plan/entitlement-architectuur (één entitlements-module, plan als data — nooit verspreide if-plan-checks), trials...
- **VibeRelaunch** `RELAUNCH` — Website-migratie of redesign zonder verkeer- en rankingverlies: URL-inventaris, 1-op-1 redirect-map met 301's, content- en metadata-pariteit, staging-...

### `content` (13)

- **VibeDocs** `DOCS` — Schrijft developer-documentatie voor de gewijzigde code: README, function/component/route-referentie (éénregel-doel, args, return, voorbeeld, valkuil)...
- **VibePromptCoach** `COACH` — Pre-flight prompt-herschrijver: zet jouw vage, korte of Nederlandse brief om in een scherpe Engelse prompt, toont hem, en wacht op bevestiging vóór er...
- **VibeShip** `SHIP` — Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog)
- **VibeOntwerp** `DESIGN` — Pure visuele polish-pass — esthetiek, niet functie of toegankelijkheid
- **VibeA11y** `A11Y` — Toegankelijkheidsaudit volgens WCAG 2.2 AA
- **VibeTekst** `COPY` — UI microcopy-review: buttons, foutmeldingen, lege staten, CTA's, bevestigingen — plain language, actie-gericht, consistente stem, lokalisatie-klaar
- **VibeStijl** `STYLE` — Design-direction generator: jij beschrijft je website-type en brand-vibe (modern, luxueus, speels, brutalist, corporate, artisan, dark-tech, wellness,...
- **VibeSEO** `SEO` — Comprehensive SEO audit met 20 categorieën, ~250 regels, evidence-backed findings, en SEO Health Score 0-100 met letter grade
- **VibeAEO** `AEO` — AI-zoekzichtbaarheid in één skill (merge van answer-engine + generative-engine optimalisatie)
- **VibeI18n** `I18N` — Internationalisatie review: locale-strategie, vertaalsleutels, ICU plurals via CLDR, de volledige Intl API-surface, getal/datum/valuta-formatting, NL/...
- **VibeLocalSEO** `LOCAL` — Lokale vindbaarheid voor Belgische/Vlaamse bedrijven: Google Business Profile-optimalisatie (primaire categorie als sterkste hefboom), local pack-fact...
- **VibeRelaunch** `RELAUNCH` — Website-migratie of redesign zonder verkeer- en rankingverlies: URL-inventaris, 1-op-1 redirect-map met 301's, content- en metadata-pariteit, staging-...
- **VibeOplevering** `HANDOVER` — Bouwt het opleverpakket voor een klantproject: wat er geleverd is, wie welke toegang bezit (domein, DNS, hosting, repo, analytics, mailbox), een secre...

### `quality` (36)

- **VibeUltraguard** `ULTRA` — De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) met confidence-scoring (0/25/50/75/...
- **VibeReview** `REVIEW` — Onafhankelijke second-opinion reviewer met verse ogen op de diff
- **VibeCraft** `CRAFT` — Code-craft review van de diff: gedrags-behoudende kwaliteit in één pass — naming, vereenvoudiging (YAGNI, Rule of Three) en TypeScript-veiligheid (any...
- **VibePrestatie** `PERF` — Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, missende paginatie
- **VibeTesten** `TESTING` — Schrijft of fixt tests met golden path + boundary + error + onverwachte input
- **VibeDocs** `DOCS` — Schrijft developer-documentatie voor de gewijzigde code: README, function/component/route-referentie (éénregel-doel, args, return, voorbeeld, valkuil)...
- **VibeArchitect** `PLAN` — Plant de implementatie voordat er code wordt geschreven
- **VibeShip** `SHIP` — Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog)
- **VibeDebug** `DEBUG` — Behandelt bugs als incidenten: reproduceren, hypothese-ledger, geautomatiseerde git bisect, Five Whys — geen fix tot de diagnose op papier staat
- **VibeRefactor** `REFACTOR` — Begrensde gedrags-behouden refactor met safety nets: pinning tests eerst, het net bewijzen met een opzettelijke breuk, kleine stappen, LSP/codemod voo...
- **VibePostmortem** `POSTMORTEM` — Blameless postmortem na een opgelost incident: UTC-tijdlijn, impact in cijfers (users + revenue + duur + SLO-burn), root cause als systeemfout, action...
- **VibeUI** `FRONTEND` — Senior product-engineer review van UI-wijzigingen
- **VibeOntwerp** `DESIGN` — Pure visuele polish-pass — esthetiek, niet functie of toegankelijkheid
- **VibeA11y** `A11Y` — Toegankelijkheidsaudit volgens WCAG 2.2 AA
- **VibeUX** `UX` — UX heuristische review (Nielsen + Laws of UX + cognitieve belasting)
- **VibeTekst** `COPY` — UI microcopy-review: buttons, foutmeldingen, lege staten, CTA's, bevestigingen — plain language, actie-gericht, consistente stem, lokalisatie-klaar
- **VibeFormulieren** `FORMS` — Formulieren-ontwerp review
- **VibeAnimatie** `MOTION` — Animatie-review
- **VibeMobiel** `MOBILE` — Mobile / touch-specifieke review
- **VibeTokens** `TOKENS` — Design-token architectuur-audit: primitive → semantic → component tiers, W3C DTCG-format, Tailwind v4 @theme vs v3 config, dark mode via token-remap (...
- **VibeData** `DATA` — Data-fetching en server-state review voor React apps: TanStack Query/SWR vs client state, optimistic mutations met rollback, staleTime/gcTime, races, ...
- **VibeAPI** `API` — API-contract review in fasen: inventariseer gewijzigde endpoints via git diff, check tegen OpenAPI, detecteer breaking changes, dan design-lenzen (RFC...
- **VibeSchema** `SCHEMA` — Database-migratie veiligheid voor Postgres én MySQL/InnoDB
- **VibePrompt** `PROMPT` — Prompt-engineering review (van bestaande prompts in code)
- **VibeLLMVeiligheid** `SAFETY` — LLM-veiligheidsreview
- **VibeEvals** `EVAL` — LLM eval-framework review
- **VibeRAG** `RAG` — RAG-pipeline review: chunking, Anthropic Contextual Retrieval, hybride dense+BM25-retrieval met reranking, query-rewriting, grounding/citatie-afdwingi...
- **VibeSEO** `SEO` — Comprehensive SEO audit met 20 categorieën, ~250 regels, evidence-backed findings, en SEO Health Score 0-100 met letter grade
- **VibeAnalytics** `ANALYTICS` — Analytics- en measurement-audit die cijfers betrouwbaar maakt: GA4 vs privacy-first (Plausible/Umami/Fathom) vs product analytics (PostHog/Mixpanel), ...
- **VibeI18n** `I18N` — Internationalisatie review: locale-strategie, vertaalsleutels, ICU plurals via CLDR, de volledige Intl API-surface, getal/datum/valuta-formatting, NL/...
- **VibeDeploy** `DEPLOY` — Pre-deploy checklist
- **VibeFlags** `FLAGS` — Feature-flag hygiene om flag-debt te voorkomen
- **VibeKosten** `COST` — Cloud + LLM cost review met unit economics
- **VibeResponsive** `RESPONSIVE` — Responsive/adaptieve layout-audit van 320px tot ultrawide
- **VibeNext** `NEXT` — Next.js App Router-review: elke server action als publiek endpoint (eigen auth + ownership + schema-validatie), client/server-grens en secret-lekken, ...
- **VibeFacturatie** `INVOICE` — Facturatie-logica in code getoetst aan Belgische/EU-regels: onderbroken-vrije nummering, onwijzigbaarheid na verzending (creditnota i.p.v

### `workflow` (17)

- **VibeUltraguard** `ULTRA` — De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) met confidence-scoring (0/25/50/75/...
- **VibeCraft** `CRAFT` — Code-craft review van de diff: gedrags-behoudende kwaliteit in één pass — naming, vereenvoudiging (YAGNI, Rule of Three) en TypeScript-veiligheid (any...
- **VibeTesten** `TESTING` — Schrijft of fixt tests met golden path + boundary + error + onverwachte input
- **VibeDocs** `DOCS` — Schrijft developer-documentatie voor de gewijzigde code: README, function/component/route-referentie (éénregel-doel, args, return, voorbeeld, valkuil)...
- **VibePromptCoach** `COACH` — Pre-flight prompt-herschrijver: zet jouw vage, korte of Nederlandse brief om in een scherpe Engelse prompt, toont hem, en wacht op bevestiging vóór er...
- **VibeArchitect** `PLAN` — Plant de implementatie voordat er code wordt geschreven
- **VibeShip** `SHIP` — Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog)
- **VibeDebug** `DEBUG` — Behandelt bugs als incidenten: reproduceren, hypothese-ledger, geautomatiseerde git bisect, Five Whys — geen fix tot de diagnose op papier staat
- **VibeRefactor** `REFACTOR` — Begrensde gedrags-behouden refactor met safety nets: pinning tests eerst, het net bewijzen met een opzettelijke breuk, kleine stappen, LSP/codemod voo...
- **VibePRD** `PRODUCT` — Schrijft een gefocuste product spec / PRD
- **VibePostmortem** `POSTMORTEM` — Blameless postmortem na een opgelost incident: UTC-tijdlijn, impact in cijfers (users + revenue + duur + SLO-burn), root cause als systeemfout, action...
- **VibeQueue** `QUEUE` — Background-jobs / queue review: BullMQ/Sidekiq/SQS/Cloud Tasks
- **VibeDeploy** `DEPLOY` — Pre-deploy checklist
- **VibeIncident** `INCIDENT` — Live incident response playbook van page tot resolution
- **VibeFlags** `FLAGS` — Feature-flag hygiene om flag-debt te voorkomen
- **VibeGoLive** `GOLIVE` — Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar de juiste diepe skill
- **VibeOplevering** `HANDOVER` — Bouwt het opleverpakket voor een klantproject: wat er geleverd is, wie welke toegang bezit (domein, DNS, hosting, repo, analytics, mailbox), een secre...

## Alle skills (alfabetisch)

| Skill | Badge | Categorie | Tags |
|---|---|---|---|
| VibeA11y | A11Y | Frontend | `frontend` `quality` `content` |
| VibeAEO | AEO | Groei | `content` `growth` `ai` |
| VibeAgent | AGENT | AI | `ai` `security` |
| VibeAnalytics | ANALYTICS | Groei | `growth` `devops` `quality` |
| VibeAnimatie | MOTION | Frontend | `frontend` `quality` |
| VibeAPI | API | Backend | `backend` `quality` |
| VibeArchitect | PLAN | Workflow | `app` `workflow` `devops` `quality` |
| VibeAuth | AUTH | Backend | `security` `backend` |
| VibeBetaling | PAYMENT | Backend | `backend` `security` |
| VibeBeveiliging | SECURITY | Kwaliteit | `security` `backend` `database` |
| VibeCache | CACHE | Backend | `backend` `database` |
| VibeCorporate | CORP | Frontend | `frontend` |
| VibeCraft | CRAFT | Kwaliteit | `quality` `frontend` `workflow` |
| VibeDarkTech | DARK | Frontend | `frontend` |
| VibeData | DATA | Frontend | `frontend` `quality` |
| VibeDebug | DEBUG | Workflow | `testing` `workflow` `quality` |
| VibeDeploy | DEPLOY | DevOps | `devops` `workflow` `quality` |
| VibeDocs | DOCS | Kwaliteit | `content` `quality` `workflow` |
| VibeEmail | EMAIL | Backend | `backend` `growth` |
| VibeEvals | EVAL | AI | `ai` `testing` `quality` |
| VibeFacturatie | INVOICE | Backend | `backend` `app` `quality` |
| VibeFlags | FLAGS | DevOps | `devops` `workflow` `quality` |
| VibeFormulieren | FORMS | Frontend | `frontend` `growth` `quality` |
| VibeGDPR | GDPR | Backend | `security` `backend` `app` |
| VibeGoLive | GOLIVE | DevOps | `app` `devops` `security` `workflow` |
| VibeHarden | HARDEN | Backend | `security` `devops` `backend` |
| VibeI18n | I18N | Groei | `frontend` `content` `quality` |
| VibeIncident | INCIDENT | DevOps | `devops` `workflow` |
| VibeKosten | COST | DevOps | `devops` `ai` `quality` |
| VibeLLMVeiligheid | SAFETY | AI | `ai` `security` `quality` |
| VibeLocalSEO | LOCAL | Groei | `growth` `content` |
| VibeMCP | MCP | AI | `ai` `backend` `security` |
| VibeMobiel | MOBILE | Frontend | `frontend` `quality` |
| VibeModern | MODERN | Frontend | `frontend` |
| VibeMultiTenant | TENANT | Backend | `security` `database` `backend` `app` |
| VibeNext | NEXT | Backend | `frontend` `backend` `security` `quality` |
| VibeObservability | OBSERVE | DevOps | `devops` `backend` |
| VibeOnboarding | ONBOARD | Groei | `growth` `app` `frontend` |
| VibeOntwerp | DESIGN | Frontend | `frontend` `quality` `content` |
| VibeOplevering | HANDOVER | Workflow | `workflow` `content` `devops` |
| VibePostmortem | POSTMORTEM | Workflow | `workflow` `devops` `quality` |
| VibePRD | PRODUCT | Workflow | `workflow` `app` `growth` |
| VibePrestatie | PERF | Kwaliteit | `quality` `frontend` `database` `devops` |
| VibePrompt | PROMPT | AI | `ai` `quality` |
| VibePromptCoach | COACH | Workflow | `ai` `workflow` `content` |
| VibeQueue | QUEUE | Backend | `backend` `workflow` |
| VibeRAG | RAG | AI | `ai` `backend` `quality` |
| VibeRealtime | REALTIME | Backend | `backend` `frontend` |
| VibeRefactor | REFACTOR | Workflow | `quality` `workflow` `testing` |
| VibeRelaunch | RELAUNCH | Groei | `growth` `content` `devops` |
| VibeResponsive | RESPONSIVE | Frontend | `frontend` `quality` |
| VibeReview | REVIEW | Kwaliteit | `quality` `testing` `backend` |
| VibeSaaS | SAAS | Backend | `backend` `app` `growth` |
| VibeSchema | SCHEMA | Backend | `database` `quality` |
| VibeSEO | SEO | Groei | `content` `growth` `quality` |
| VibeShip | SHIP | Workflow | `workflow` `devops` `content` `quality` |
| VibeStijl | STYLE | Frontend | `frontend` `content` |
| VibeSupabase | SUPABASE | Backend | `backend` `database` `security` `devops` |
| VibeTekst | COPY | Frontend | `content` `frontend` `quality` |
| VibeTenantTest | ISO-TEST | Kwaliteit | `security` `testing` `database` `backend` |
| VibeTesten | TESTING | Kwaliteit | `testing` `frontend` `quality` `workflow` |
| VibeTokens | TOKENS | Frontend | `frontend` `quality` |
| VibeUI | FRONTEND | Frontend | `frontend` `quality` `testing` |
| VibeUltraguard | ULTRA | Kwaliteit | `quality` `security` `testing` `workflow` |
| VibeUpload | UPLOAD | Backend | `security` `backend` |
| VibeUX | UX | Frontend | `frontend` `growth` `quality` |
| VibeWebhook | WEBHOOK | Backend | `backend` `security` `devops` |

---
_Gegenereerd uit `src/lib/skills.ts` (SKILLS_VERSION 15)._
