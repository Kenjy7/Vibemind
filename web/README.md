# Vibemind Web

Web-PWA voor het Vibemind kanban-bord. Deelt dezelfde Supabase backend als de
desktop-app. Team-members kunnen vanuit de browser het bord bekijken en
bewerken — wijzigingen zijn realtime zichtbaar in de Vibemind desktop.

## Setup

```bash
cd web
pnpm install
cp .env.example .env
# Vul VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY met DEZELFDE waarden als
# desktop's /Users/<you>/Desktop/vibemind/.env
```

## Dev

```bash
pnpm dev
```

Opent op `http://localhost:5173`.

## Supabase configuratie (eenmalig)

Voor de GitHub OAuth-flow vanuit de browser moet je **één extra redirect URL**
in Supabase whitelisten:

- Supabase Dashboard → Authentication → URL Configuration → Redirect URLs
- Add URL: `http://localhost:5173/auth/callback`
- (Later voor productie: `https://vibemind.jukecoding.be/auth/callback`)

Save. De GitHub OAuth App (op github.com/settings/developers) hoeft niets te
veranderen — Supabase blijft de callback host.

## Wat de PWA wel/niet kan

**Wel**:
- Login met GitHub
- Kanban-bord per workspace (4 kolommen, drag-and-drop)
- Tasks aanmaken, editen, verwijderen
- Workspace-dropdown om te switchen
- Realtime sync (live updates van desktop en andere webclients)

**Niet** (bewust, blijft desktop-only):
- Claude-panes / terminals
- Skills (markdown files)
- MCP-server
- Workspace aanmaken (vereist een lokaal pad — doe dat in desktop)

## Deploy

Vercel of Cloudflare Pages:
- Build command: `pnpm build`
- Output directory: `dist`
- Env vars: zelfde `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`
- Voeg `https://<domein>/auth/callback` toe aan Supabase Redirect URLs

Voor `vibemind.jukecoding.be`: koppel custom domain in Vercel/Cloudflare en
voeg de redirect URL toe.
