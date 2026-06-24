# Vibemind — Skill-catalogus

> Auto-gegenereerde index van de 63 gebundelde skills in `src/lib/skills.ts`.
> Elke skill draagt 1–4 **tags** uit een vaste vocabulaire, zodat je snel de juiste skill voor een klus vindt
> (webdesign, security, database, testing, …). Regenereer deze index na elke wijziging aan de skill-library.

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
| `growth` | Onboarding/activatie, analytics, conversie. |
| `content` | Copy, SEO/AEO, docs, i18n. |
| `quality` | Review, audit, refactor, performance, craft. |
| `workflow` | Proces: plannen, prompten, shippen, debuggen, postmortem. |

## Bladeren per tag

### `app` (7)

- **VibeArchitect** `PLAN` — Plant de implementatie voordat er code wordt geschreven
- **VibePRD** `PRODUCT` — Schrijft een gefocuste product spec / PRD
- **VibeMultiTenant** `TENANT` — Multi-tenant isolatie + Supabase RLS-audit
- **VibeGDPR** `GDPR` — GDPR / Belgische AVG privacy-by-design review
- **VibeOnboarding** `ONBOARD` — Onboarding / activatie-flow review met benchmarks
- **VibeSaaS** `SAAS` — SaaS-businessmodel-mechanica in code: plan/entitlement-architectuur (één entitlements-module, plan als data — nooit verspreide if-plan-checks), tri...
- **VibeGoLive** `GOLIVE` — Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar de juiste diepe skill

### `frontend` (21)

- **VibeCraft** `CRAFT` — Code-craft review van de diff: gedrags-behoudende kwaliteit in één pass — naming, vereenvoudiging (YAGNI, Rule of Three) en TypeScript-veiligheid (...
- **VibePrestatie** `PERF` — Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, missende paginatie
- **VibeTesten** `TESTING` — Schrijft of fixt tests met golden path + boundary + error + onverwachte input
- **VibeUI** `FRONTEND` — Senior product-engineer review van UI-wijzigingen
- **VibeOntwerp** `DESIGN` — Pure visuele polish-pass — esthetiek, niet functie of toegankelijkheid
- **VibeA11y** `A11Y` — Toegankelijkheidsaudit volgens WCAG 2.2 AA
- **VibeUX** `UX` — UX heuristische review (Nielsen + Laws of UX + cognitieve belasting)
- **VibeTekst** `COPY` — UI microcopy-review: buttons, foutmeldingen, lege staten, CTA's, bevestigingen — plain language, actie-gericht, consistente stem, lokalisatie-klaar
- **VibeFormulieren** `FORMS` — Formulieren-ontwerp review. Validatie-timing, foutplaatsing, autocomplete/inputmode/enterkeyhint, schema-validatie client+server, conditionele veld...
- **VibeAnimatie** `MOTION` — Animatie-review. Doelgerichte motion, duur, easing-curves, prefers-reduced-motion, GPU-vriendelijke properties
- **VibeMobiel** `MOBILE` — Mobile / touch-specifieke review. Tap targets, virtueel toetsenbord (visualViewport), safe areas, gesture-conflicten, dvh/svh, performance op traag...
- **VibeStijl** `STYLE` — Design-direction generator: jij beschrijft je website-type en brand-vibe (modern, luxueus, speels, brutalist, corporate, artisan, dark-tech, wellne...
- **VibeModern** `MODERN` — Pre-committed design system voor modern-minimalist
- **VibeCorporate** `CORP` — Pre-committed design system voor corporate-trusted (B2B fintech, insurance, enterprise)
- **VibeDarkTech** `DARK` — Pre-committed design system voor dark-tech (devtools, AI products, terminal-style apps)
- **VibeTokens** `TOKENS` — Design-token architectuur-audit: primitive → semantic → component tiers, W3C DTCG-format, Tailwind v4 @theme vs v3 config, dark mode via token-rema...
- **VibeData** `DATA` — Data-fetching en server-state review voor React apps: TanStack Query/SWR vs client state, optimistic mutations met rollback, staleTime/gcTime, race...
- **VibeRealtime** `REALTIME` — Realtime / websocket review. Authn/authz op elk event, reconnect-strategie, backpressure, optimistic UI
- **VibeI18n** `I18N` — Internationalisatie review: locale-strategie, vertaalsleutels, ICU plurals via CLDR, de volledige Intl API-surface, getal/datum/valuta-formatting, ...
- **VibeOnboarding** `ONBOARD` — Onboarding / activatie-flow review met benchmarks
- **VibeResponsive** `RESPONSIVE` — Responsive/adaptieve layout-audit van 320px tot ultrawide

### `backend` (20)

- **VibeBeveiliging** `SECURITY` — Senior security-engineer review op OWASP Top 10 + CWE Top 25
- **VibeReview** `REVIEW` — Onafhankelijke second-opinion reviewer met verse ogen op de diff
- **VibeAPI** `API` — API-contract review in fasen: inventariseer gewijzigde endpoints via git diff, check tegen OpenAPI, detecteer breaking changes, dan design-lenzen (...
- **VibeObservability** `OBSERVE` — Volledige telemetry + alerting voor één service (merge van observability + monitoring)
- **VibeAuth** `AUTH` — Auth-implementatie review: identiteit bewijzen — wachtwoorden, sessies, JWT, OAuth 2.1 + PKCE, 2FA/TOTP, passkeys/WebAuthn, password reset, account...
- **VibeBetaling** `PAYMENT` — Betalingsintegratie review. Stripe/provider-patronen, webhooks, idempotentie, currency handling, PCI scope, dunning
- **VibeUpload** `UPLOAD` — Beveiligde file-upload review over de hele pipeline: intake, magic-byte validatie, presigned-URL valkuilen (size niet afgedwongen op PUT), Supabase...
- **VibeRealtime** `REALTIME` — Realtime / websocket review. Authn/authz op elk event, reconnect-strategie, backpressure, optimistic UI
- **VibeEmail** `EMAIL` — Transactionele email review: SPF/DKIM/DMARC mét alignment, Gmail/Yahoo/Outlook bulk-sender regels (RFC 8058 one-click unsubscribe, spam-rate < 0.3%...
- **VibeCache** `CACHE` — Caching strategie review: Redis/Memcached/CDN/in-memory
- **VibeQueue** `QUEUE` — Background-jobs / queue review: BullMQ/Sidekiq/SQS/Cloud Tasks
- **VibeRAG** `RAG` — RAG-pipeline review: chunking, Anthropic Contextual Retrieval, hybride dense+BM25-retrieval met reranking, query-rewriting, grounding/citatie-afdwi...
- **VibeMCP** `MCP` — Model Context Protocol server-design review: spec-compliance (rev 2025-06-18), strikte tool-schemas + server-side hervalidatie, Streamable HTTP-tra...
- **VibeMultiTenant** `TENANT` — Multi-tenant isolatie + Supabase RLS-audit
- **VibeGDPR** `GDPR` — GDPR / Belgische AVG privacy-by-design review
- **VibeSupabase** `SUPABASE` — Supabase-specifieke correctheid + beveiliging
- **VibeWebhook** `WEBHOOK` — Webhook-betrouwbaarheid, in- en uitgaand (Stripe, Supabase, providers)
- **VibeSaaS** `SAAS` — SaaS-businessmodel-mechanica in code: plan/entitlement-architectuur (één entitlements-module, plan als data — nooit verspreide if-plan-checks), tri...
- **VibeHarden** `HARDEN` — Pre-launch security-hardening: de proactieve dichttimmer-pas vóór je live gaat — niet het reviewen van een diff (dat is VibeBeveiliging)
- **VibeTenantTest** `ISO-TEST` — Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (die audit de RLS-policies; deze ...

### `database` (7)

- **VibeBeveiliging** `SECURITY` — Senior security-engineer review op OWASP Top 10 + CWE Top 25
- **VibePrestatie** `PERF` — Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, missende paginatie
- **VibeSchema** `SCHEMA` — Database-migratie veiligheid voor Postgres én MySQL/InnoDB
- **VibeCache** `CACHE` — Caching strategie review: Redis/Memcached/CDN/in-memory
- **VibeMultiTenant** `TENANT` — Multi-tenant isolatie + Supabase RLS-audit
- **VibeSupabase** `SUPABASE` — Supabase-specifieke correctheid + beveiliging
- **VibeTenantTest** `ISO-TEST` — Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (die audit de RLS-policies; deze ...

### `security` (15)

- **VibeUltraguard** `ULTRA` — De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) met confidence-scoring (0/25/50/...
- **VibeBeveiliging** `SECURITY` — Senior security-engineer review op OWASP Top 10 + CWE Top 25
- **VibeAuth** `AUTH` — Auth-implementatie review: identiteit bewijzen — wachtwoorden, sessies, JWT, OAuth 2.1 + PKCE, 2FA/TOTP, passkeys/WebAuthn, password reset, account...
- **VibeBetaling** `PAYMENT` — Betalingsintegratie review. Stripe/provider-patronen, webhooks, idempotentie, currency handling, PCI scope, dunning
- **VibeUpload** `UPLOAD` — Beveiligde file-upload review over de hele pipeline: intake, magic-byte validatie, presigned-URL valkuilen (size niet afgedwongen op PUT), Supabase...
- **VibeAgent** `AGENT` — Agent-ontwerp review (Claude Agent SDK of hand-rolled loop)
- **VibeLLMVeiligheid** `SAFETY` — LLM-veiligheidsreview. Prompt injection, output-validatie, indirecte injection via RAG/web, rate limits, secret-lekkage
- **VibeMCP** `MCP` — Model Context Protocol server-design review: spec-compliance (rev 2025-06-18), strikte tool-schemas + server-side hervalidatie, Streamable HTTP-tra...
- **VibeMultiTenant** `TENANT` — Multi-tenant isolatie + Supabase RLS-audit
- **VibeGDPR** `GDPR` — GDPR / Belgische AVG privacy-by-design review
- **VibeSupabase** `SUPABASE` — Supabase-specifieke correctheid + beveiliging
- **VibeWebhook** `WEBHOOK` — Webhook-betrouwbaarheid, in- en uitgaand (Stripe, Supabase, providers)
- **VibeHarden** `HARDEN` — Pre-launch security-hardening: de proactieve dichttimmer-pas vóór je live gaat — niet het reviewen van een diff (dat is VibeBeveiliging)
- **VibeTenantTest** `ISO-TEST` — Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (die audit de RLS-policies; deze ...
- **VibeGoLive** `GOLIVE` — Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar de juiste diepe skill

### `testing` (8)

- **VibeUltraguard** `ULTRA` — De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) met confidence-scoring (0/25/50/...
- **VibeReview** `REVIEW` — Onafhankelijke second-opinion reviewer met verse ogen op de diff
- **VibeTesten** `TESTING` — Schrijft of fixt tests met golden path + boundary + error + onverwachte input
- **VibeDebug** `DEBUG` — Behandelt bugs als incidenten: reproduceren, hypothese-ledger, geautomatiseerde git bisect, Five Whys — geen fix tot de diagnose op papier staat
- **VibeRefactor** `REFACTOR` — Begrensde gedrags-behouden refactor met safety nets: pinning tests eerst, het net bewijzen met een opzettelijke breuk, kleine stappen, LSP/codemod ...
- **VibeUI** `FRONTEND` — Senior product-engineer review van UI-wijzigingen
- **VibeEvals** `EVAL` — LLM eval-framework review. Testset, grading rubrics (pairwise > absolute voor subjectieve kwaliteit), judge-kalibratie, regression-dekking, kosten-...
- **VibeTenantTest** `ISO-TEST` — Schrijft én draait de tests die tenant-isolatie en toegangscontrole bewíjzen — het complement van VibeMultiTenant (die audit de RLS-policies; deze ...

### `devops` (14)

- **VibePrestatie** `PERF` — Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, missende paginatie
- **VibeArchitect** `PLAN` — Plant de implementatie voordat er code wordt geschreven
- **VibeShip** `SHIP` — Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog)
- **VibePostmortem** `POSTMORTEM` — Blameless postmortem na een opgelost incident: UTC-tijdlijn, impact in cijfers (users + revenue + duur + SLO-burn), root cause als systeemfout, act...
- **VibeObservability** `OBSERVE` — Volledige telemetry + alerting voor één service (merge van observability + monitoring)
- **VibeAnalytics** `ANALYTICS` — Analytics- en measurement-audit die cijfers betrouwbaar maakt: GA4 vs privacy-first (Plausible/Umami/Fathom) vs product analytics (PostHog/Mixpanel...
- **VibeDeploy** `DEPLOY` — Pre-deploy checklist. Tests, migraties, env vars, feature flags, health checks, rollback-plan, post-deploy watch
- **VibeIncident** `INCIDENT` — Live incident response playbook van page tot resolution
- **VibeFlags** `FLAGS` — Feature-flag hygiene om flag-debt te voorkomen
- **VibeKosten** `COST` — Cloud + LLM cost review met unit economics
- **VibeSupabase** `SUPABASE` — Supabase-specifieke correctheid + beveiliging
- **VibeWebhook** `WEBHOOK` — Webhook-betrouwbaarheid, in- en uitgaand (Stripe, Supabase, providers)
- **VibeHarden** `HARDEN` — Pre-launch security-hardening: de proactieve dichttimmer-pas vóór je live gaat — niet het reviewen van een diff (dat is VibeBeveiliging)
- **VibeGoLive** `GOLIVE` — Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar de juiste diepe skill

### `ai` (9)

- **VibePromptCoach** `PROMPT` — Pre-flight prompt-herschrijver: zet jouw vage, korte of Nederlandse brief om in een scherpe Engelse prompt, toont hem, en wacht op bevestiging vóór...
- **VibePrompt** `PROMPT` — Prompt-engineering review (van bestaande prompts in code)
- **VibeAgent** `AGENT` — Agent-ontwerp review (Claude Agent SDK of hand-rolled loop)
- **VibeLLMVeiligheid** `SAFETY` — LLM-veiligheidsreview. Prompt injection, output-validatie, indirecte injection via RAG/web, rate limits, secret-lekkage
- **VibeEvals** `EVAL` — LLM eval-framework review. Testset, grading rubrics (pairwise > absolute voor subjectieve kwaliteit), judge-kalibratie, regression-dekking, kosten-...
- **VibeRAG** `RAG` — RAG-pipeline review: chunking, Anthropic Contextual Retrieval, hybride dense+BM25-retrieval met reranking, query-rewriting, grounding/citatie-afdwi...
- **VibeMCP** `MCP` — Model Context Protocol server-design review: spec-compliance (rev 2025-06-18), strikte tool-schemas + server-side hervalidatie, Streamable HTTP-tra...
- **VibeAEO** `AEO` — AI-zoekzichtbaarheid in één skill (merge van answer-engine + generative-engine optimalisatie)
- **VibeKosten** `COST` — Cloud + LLM cost review met unit economics

### `growth` (10)

- **VibePRD** `PRODUCT` — Schrijft een gefocuste product spec / PRD
- **VibeUX** `UX` — UX heuristische review (Nielsen + Laws of UX + cognitieve belasting)
- **VibeFormulieren** `FORMS` — Formulieren-ontwerp review. Validatie-timing, foutplaatsing, autocomplete/inputmode/enterkeyhint, schema-validatie client+server, conditionele veld...
- **VibeEmail** `EMAIL` — Transactionele email review: SPF/DKIM/DMARC mét alignment, Gmail/Yahoo/Outlook bulk-sender regels (RFC 8058 one-click unsubscribe, spam-rate < 0.3%...
- **VibeSEO** `SEO` — Comprehensive SEO audit met 20 categorieën, ~250 regels, evidence-backed findings, en SEO Health Score 0-100 met letter grade
- **VibeAEO** `AEO` — AI-zoekzichtbaarheid in één skill (merge van answer-engine + generative-engine optimalisatie)
- **VibeAnalytics** `ANALYTICS` — Analytics- en measurement-audit die cijfers betrouwbaar maakt: GA4 vs privacy-first (Plausible/Umami/Fathom) vs product analytics (PostHog/Mixpanel...
- **VibeOnboarding** `ONBOARD` — Onboarding / activatie-flow review met benchmarks
- **VibeLocalSEO** `LOCAL` — Lokale vindbaarheid voor Belgische/Vlaamse bedrijven: Google Business Profile-optimalisatie (primaire categorie als sterkste hefboom), local pack-f...
- **VibeSaaS** `SAAS` — SaaS-businessmodel-mechanica in code: plan/entitlement-architectuur (één entitlements-module, plan als data — nooit verspreide if-plan-checks), tri...

### `content` (11)

- **VibeDocs** `DOCS` — Schrijft developer-documentatie voor de gewijzigde code: README, function/component/route-referentie (éénregel-doel, args, return, voorbeeld, valku...
- **VibePromptCoach** `PROMPT` — Pre-flight prompt-herschrijver: zet jouw vage, korte of Nederlandse brief om in een scherpe Engelse prompt, toont hem, en wacht op bevestiging vóór...
- **VibeShip** `SHIP` — Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog)
- **VibeOntwerp** `DESIGN` — Pure visuele polish-pass — esthetiek, niet functie of toegankelijkheid
- **VibeA11y** `A11Y` — Toegankelijkheidsaudit volgens WCAG 2.2 AA
- **VibeTekst** `COPY` — UI microcopy-review: buttons, foutmeldingen, lege staten, CTA's, bevestigingen — plain language, actie-gericht, consistente stem, lokalisatie-klaar
- **VibeStijl** `STYLE` — Design-direction generator: jij beschrijft je website-type en brand-vibe (modern, luxueus, speels, brutalist, corporate, artisan, dark-tech, wellne...
- **VibeSEO** `SEO` — Comprehensive SEO audit met 20 categorieën, ~250 regels, evidence-backed findings, en SEO Health Score 0-100 met letter grade
- **VibeAEO** `AEO` — AI-zoekzichtbaarheid in één skill (merge van answer-engine + generative-engine optimalisatie)
- **VibeI18n** `I18N` — Internationalisatie review: locale-strategie, vertaalsleutels, ICU plurals via CLDR, de volledige Intl API-surface, getal/datum/valuta-formatting, ...
- **VibeLocalSEO** `LOCAL` — Lokale vindbaarheid voor Belgische/Vlaamse bedrijven: Google Business Profile-optimalisatie (primaire categorie als sterkste hefboom), local pack-f...

### `quality` (34)

- **VibeUltraguard** `ULTRA` — De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) met confidence-scoring (0/25/50/...
- **VibeReview** `REVIEW` — Onafhankelijke second-opinion reviewer met verse ogen op de diff
- **VibeCraft** `CRAFT` — Code-craft review van de diff: gedrags-behoudende kwaliteit in één pass — naming, vereenvoudiging (YAGNI, Rule of Three) en TypeScript-veiligheid (...
- **VibePrestatie** `PERF` — Performance review op echte kosten — N+1 queries, allocaties in hot paths, bundle-gewicht, main-thread blocking, missende paginatie
- **VibeTesten** `TESTING` — Schrijft of fixt tests met golden path + boundary + error + onverwachte input
- **VibeDocs** `DOCS` — Schrijft developer-documentatie voor de gewijzigde code: README, function/component/route-referentie (éénregel-doel, args, return, voorbeeld, valku...
- **VibeArchitect** `PLAN` — Plant de implementatie voordat er code wordt geschreven
- **VibeShip** `SHIP` — Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog)
- **VibeDebug** `DEBUG` — Behandelt bugs als incidenten: reproduceren, hypothese-ledger, geautomatiseerde git bisect, Five Whys — geen fix tot de diagnose op papier staat
- **VibeRefactor** `REFACTOR` — Begrensde gedrags-behouden refactor met safety nets: pinning tests eerst, het net bewijzen met een opzettelijke breuk, kleine stappen, LSP/codemod ...
- **VibePostmortem** `POSTMORTEM` — Blameless postmortem na een opgelost incident: UTC-tijdlijn, impact in cijfers (users + revenue + duur + SLO-burn), root cause als systeemfout, act...
- **VibeUI** `FRONTEND` — Senior product-engineer review van UI-wijzigingen
- **VibeOntwerp** `DESIGN` — Pure visuele polish-pass — esthetiek, niet functie of toegankelijkheid
- **VibeA11y** `A11Y` — Toegankelijkheidsaudit volgens WCAG 2.2 AA
- **VibeUX** `UX` — UX heuristische review (Nielsen + Laws of UX + cognitieve belasting)
- **VibeTekst** `COPY` — UI microcopy-review: buttons, foutmeldingen, lege staten, CTA's, bevestigingen — plain language, actie-gericht, consistente stem, lokalisatie-klaar
- **VibeFormulieren** `FORMS` — Formulieren-ontwerp review. Validatie-timing, foutplaatsing, autocomplete/inputmode/enterkeyhint, schema-validatie client+server, conditionele veld...
- **VibeAnimatie** `MOTION` — Animatie-review. Doelgerichte motion, duur, easing-curves, prefers-reduced-motion, GPU-vriendelijke properties
- **VibeMobiel** `MOBILE` — Mobile / touch-specifieke review. Tap targets, virtueel toetsenbord (visualViewport), safe areas, gesture-conflicten, dvh/svh, performance op traag...
- **VibeTokens** `TOKENS` — Design-token architectuur-audit: primitive → semantic → component tiers, W3C DTCG-format, Tailwind v4 @theme vs v3 config, dark mode via token-rema...
- **VibeData** `DATA` — Data-fetching en server-state review voor React apps: TanStack Query/SWR vs client state, optimistic mutations met rollback, staleTime/gcTime, race...
- **VibeAPI** `API` — API-contract review in fasen: inventariseer gewijzigde endpoints via git diff, check tegen OpenAPI, detecteer breaking changes, dan design-lenzen (...
- **VibeSchema** `SCHEMA` — Database-migratie veiligheid voor Postgres én MySQL/InnoDB
- **VibePrompt** `PROMPT` — Prompt-engineering review (van bestaande prompts in code)
- **VibeLLMVeiligheid** `SAFETY` — LLM-veiligheidsreview. Prompt injection, output-validatie, indirecte injection via RAG/web, rate limits, secret-lekkage
- **VibeEvals** `EVAL` — LLM eval-framework review. Testset, grading rubrics (pairwise > absolute voor subjectieve kwaliteit), judge-kalibratie, regression-dekking, kosten-...
- **VibeRAG** `RAG` — RAG-pipeline review: chunking, Anthropic Contextual Retrieval, hybride dense+BM25-retrieval met reranking, query-rewriting, grounding/citatie-afdwi...
- **VibeSEO** `SEO` — Comprehensive SEO audit met 20 categorieën, ~250 regels, evidence-backed findings, en SEO Health Score 0-100 met letter grade
- **VibeAnalytics** `ANALYTICS` — Analytics- en measurement-audit die cijfers betrouwbaar maakt: GA4 vs privacy-first (Plausible/Umami/Fathom) vs product analytics (PostHog/Mixpanel...
- **VibeI18n** `I18N` — Internationalisatie review: locale-strategie, vertaalsleutels, ICU plurals via CLDR, de volledige Intl API-surface, getal/datum/valuta-formatting, ...
- **VibeDeploy** `DEPLOY` — Pre-deploy checklist. Tests, migraties, env vars, feature flags, health checks, rollback-plan, post-deploy watch
- **VibeFlags** `FLAGS` — Feature-flag hygiene om flag-debt te voorkomen
- **VibeKosten** `COST` — Cloud + LLM cost review met unit economics
- **VibeResponsive** `RESPONSIVE` — Responsive/adaptieve layout-audit van 320px tot ultrawide

### `workflow` (16)

- **VibeUltraguard** `ULTRA` — De diepste review-prompt: 7 parallelle lenzen (bugs, security, conventies, git-history, performance, types, tests) met confidence-scoring (0/25/50/...
- **VibeCraft** `CRAFT` — Code-craft review van de diff: gedrags-behoudende kwaliteit in één pass — naming, vereenvoudiging (YAGNI, Rule of Three) en TypeScript-veiligheid (...
- **VibeTesten** `TESTING` — Schrijft of fixt tests met golden path + boundary + error + onverwachte input
- **VibeDocs** `DOCS` — Schrijft developer-documentatie voor de gewijzigde code: README, function/component/route-referentie (éénregel-doel, args, return, voorbeeld, valku...
- **VibePromptCoach** `PROMPT` — Pre-flight prompt-herschrijver: zet jouw vage, korte of Nederlandse brief om in een scherpe Engelse prompt, toont hem, en wacht op bevestiging vóór...
- **VibeArchitect** `PLAN` — Plant de implementatie voordat er code wordt geschreven
- **VibeShip** `SHIP` — Van afgewerkt werk naar geshipte + aangekondigde change (samenvoeging van de vroegere VibeGithub + VibeChangelog)
- **VibeDebug** `DEBUG` — Behandelt bugs als incidenten: reproduceren, hypothese-ledger, geautomatiseerde git bisect, Five Whys — geen fix tot de diagnose op papier staat
- **VibeRefactor** `REFACTOR` — Begrensde gedrags-behouden refactor met safety nets: pinning tests eerst, het net bewijzen met een opzettelijke breuk, kleine stappen, LSP/codemod ...
- **VibePRD** `PRODUCT` — Schrijft een gefocuste product spec / PRD
- **VibePostmortem** `POSTMORTEM` — Blameless postmortem na een opgelost incident: UTC-tijdlijn, impact in cijfers (users + revenue + duur + SLO-burn), root cause als systeemfout, act...
- **VibeQueue** `QUEUE` — Background-jobs / queue review: BullMQ/Sidekiq/SQS/Cloud Tasks
- **VibeDeploy** `DEPLOY` — Pre-deploy checklist. Tests, migraties, env vars, feature flags, health checks, rollback-plan, post-deploy watch
- **VibeIncident** `INCIDENT` — Live incident response playbook van page tot resolution
- **VibeFlags** `FLAGS` — Feature-flag hygiene om flag-debt te voorkomen
- **VibeGoLive** `GOLIVE` — Go-live readiness-checklist: de finale go/no-go-poort vóór een launch die elk deeldomein afvinkt en doorverwijst naar de juiste diepe skill

## Alle skills (alfabetisch op naam)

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
| VibeObservability | OBSERVE | DevOps | `devops` `backend` |
| VibeOnboarding | ONBOARD | Groei | `growth` `app` `frontend` |
| VibeOntwerp | DESIGN | Frontend | `frontend` `quality` `content` |
| VibePostmortem | POSTMORTEM | Workflow | `workflow` `devops` `quality` |
| VibePRD | PRODUCT | Workflow | `workflow` `app` `growth` |
| VibePrestatie | PERF | Kwaliteit | `quality` `frontend` `database` `devops` |
| VibePrompt | PROMPT | AI | `ai` `quality` |
| VibePromptCoach | PROMPT | Workflow | `ai` `workflow` `content` |
| VibeQueue | QUEUE | Backend | `backend` `workflow` |
| VibeRAG | RAG | AI | `ai` `backend` `quality` |
| VibeRealtime | REALTIME | Backend | `backend` `frontend` |
| VibeRefactor | REFACTOR | Workflow | `quality` `workflow` `testing` |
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
_Gegenereerd uit `src/lib/skills.ts` (SKILLS_VERSION 14)._
