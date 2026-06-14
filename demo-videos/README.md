# Vibemind — productvideo's (gescripte Playwright demo-harness)

Genereert per feature een productvideo van Vibemind voor website & socials.

Vibemind is een **Tauri desktop-app**: de echte panes/terminals/login draaien via
de Rust-backend en werken niet in een kale browser. Daarom draait dit project de
app in een **demo-modus** (`?demo=1`) die de Tauri-laag namaakt — ingelogd als
demo-user, panes met vooraf geschreven "Claude"-output, geseede workspaces/taken.
Playwright stuurt die echte IDE-UI aan en neemt per feature een video op.

> De terminal-output is **gescript** (niet live), zodat elke opname identiek en
> herhaalbaar is.

## Vereisten

- De app-repo erboven (`..`) met `pnpm install` gedaan.
- `ffmpeg` in PATH (`brew install ffmpeg`).
- Eenmalig: `pnpm install && npx playwright install chromium` in deze map.

## Gebruik

```bash
pnpm record        # neemt de 4 features op → recordings/*.webm
pnpm render        # ffmpeg → out/*-landscape.mp4 + *-vertical.mp4
pnpm all           # beide na elkaar
```

`pnpm record` start zelf de Vite-dev-server (`pnpm --dir .. dev`) als die nog niet
draait (zie `playwright.config.ts` → `webServer`).

Eén feature opnieuw opnemen:

```bash
npx playwright test specs/02-skills.spec.ts
```

## Output

Per feature twee bestanden in `out/`:

| Variant     | Resolutie | Voor                          |
|-------------|-----------|-------------------------------|
| `-landscape`| 1920×1080 | website, LinkedIn, YouTube    |
| `-vertical` | 1080×1920 | Instagram Reels / TikTok      |

Cursor en onderschriften zitten **ingebrand** in de opname (overlay-laag in
`lib/overlay.ts`) — geen aparte ondertitelstap nodig. De vertical-variant vult
het 9:16-kader met een geblurde achtergrond; de landscape-feed staat gecentreerd.
Voor mobiel staat de app daardoor kleiner in beeld — de landscape-variant is de
primaire deliverable, vertical is een bonus.

## Features (specs)

1. `01-claude-panes` — meerdere Claude-agents parallel, `⌘T` voor een nieuwe.
2. `02-skills` — skill zoeken (`⌘P`) en in de actieve agent injecteren.
3. `03-tasks` — taak aanmaken, toewijzen, over de kanban-kolommen slepen.
4. `04-workspaces-shortcuts` — workspaces wisselen + power-user shortcuts.

## Hoe het werkt (kort)

- **Demo-laag** (in de app, `src/lib/demo/`): enkel actief bij `?demo=1` in dev.
  - `index.ts` — `isDemo()`, een event-bus en `demoInvoke()` die Tauri-commando's
    opvangt (o.a. `spawn_pty` → streamt een script op `pty:<id>:data`).
  - `scripts.ts` — de "Claude-sessie"-transcripten.
  - `seed.ts` — workspaces, panes, team en taken.
  - Aangehaakt via `src/lib/tauri.ts` (invoke/listen) en `src/store/auth.ts`
    (meteen ingelogd). De productie-builds raken dit nooit (guard op DEV + flag).
- **Opnamelaag** (dit project): `lib/overlay.ts` (cursor + captions),
  `lib/helpers.ts` (`recordFeature` + cursor-gestuurde acties), `specs/*` per
  feature, `scripts/render.mjs` (ffmpeg).

## Aanpassen

- Tekst van de onderschriften: in de betreffende `specs/*.spec.ts` (`caption(...)`).
- Terminal-inhoud: `../src/lib/demo/scripts.ts`.
- Geseede projecten/taken: `../src/lib/demo/seed.ts`.
- Resolutie/encoding: `scripts/render.mjs` en `lib/helpers.ts` (`SIZE`).
