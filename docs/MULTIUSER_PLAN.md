# Vibemind multi-user plan

Plan om Vibemind van solo-desktop naar team-tool met live-sync kanban te brengen,
zonder de Claude-pane orchestratie weg te gooien.

## 1. Architectuur

```
┌────────────────┐      ┌──────────────────┐      ┌────────────────┐
│ Vibemind       │      │   Supabase       │      │  Vibemind Web  │
│ Desktop (jij)  │◄────►│  Postgres + RT   │◄────►│  PWA (collega) │
│ + Claude panes │      │  Auth + RLS      │      │  Kanban only   │
│ + Skills (lok) │      │                  │      │                │
│ + MCP (lok)    │      │                  │      │                │
└────────────────┘      └──────────────────┘      └────────────────┘
```

**Wat sync't:**
- `workspaces` (zodat teamleden hetzelfde project zien)
- `tasks` (status changes, body edits, assignments)
- Presence (wie kijkt naar / werkt aan welke task)

**Wat lokaal blijft (per machine):**
- Panes, PTY, Claude-launches → kan technisch niet anders
- Skills (markdown files) → versionering via git is hier de juiste tool
- MCP-server → werkt tegen lokale `tasks.json` cache, sync gebeurt onder de motorkap

## 2. Supabase-project

**Nieuw project** (niet hergebruiken van Beheerly):
- Project name: `vibemind`
- Region: dichtstbij (Frankfurt voor BE)
- Database password: bewaren in 1Password / .env

**Auth-provider**: GitHub OAuth
- Supabase dashboard → Authentication → Providers → GitHub aanzetten
- Vereist GitHub OAuth App aanmaken (Developer settings → OAuth Apps):
  - Application name: `Vibemind`
  - Homepage URL: PWA url (komt later)
  - Authorization callback URL: `https://<project>.supabase.co/auth/v1/callback`
- Client ID + secret in Supabase invullen

**Geheimen in client-code**:
- `SUPABASE_URL` (publiek, OK in client bundle)
- `SUPABASE_ANON_KEY` (publiek, RLS doet het werk)
- Geen service-role-key in client

## 3. Database schema

```sql
-- ---- Teams ----
create table teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz default now(),
  created_by uuid references auth.users(id) not null
);

create table team_members (
  team_id uuid references teams(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null default 'member', -- 'owner' | 'admin' | 'member'
  joined_at timestamptz default now(),
  primary key (team_id, user_id)
);

create table team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references teams(id) on delete cascade,
  email text not null,
  invited_by uuid references auth.users(id) not null,
  token text not null unique,
  expires_at timestamptz default (now() + interval '7 days'),
  accepted_at timestamptz
);

-- ---- Workspaces ----
-- workspace.id is een korte string (nanoid 8) om compat met huidige desktop te houden.
create table workspaces (
  id text primary key,
  team_id uuid references teams(id) on delete cascade not null,
  name text not null,
  cwd text,           -- desktop-specific; mag null zijn voor cloud-only members
  color text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ---- Tasks ----
create type task_status as enum ('todo', 'doing', 'review', 'done');

create table tasks (
  id text primary key,                      -- nanoid 8
  workspace_id text references workspaces(id) on delete cascade not null,
  title text not null,
  body text not null default '',
  status task_status not null default 'todo',
  assignee_id uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  created_by uuid references auth.users(id),
  -- Desktop-specifieke velden — laten staan zodat desktop ze niet kwijtraakt.
  assigned_pane_id text,
  injected_at timestamptz
);

create index tasks_workspace_status on tasks(workspace_id, status);
create index tasks_updated_at on tasks(updated_at desc);

-- ---- Updated-at trigger ----
create or replace function set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

create trigger tasks_updated before update on tasks
  for each row execute procedure set_updated_at();
create trigger workspaces_updated before update on workspaces
  for each row execute procedure set_updated_at();

-- ---- Realtime publication ----
alter publication supabase_realtime add table tasks;
alter publication supabase_realtime add table workspaces;
```

## 4. Row Level Security (RLS)

```sql
alter table teams enable row level security;
alter table team_members enable row level security;
alter table workspaces enable row level security;
alter table tasks enable row level security;

-- Teams: lees / muteer alleen je eigen team
create policy "view own teams" on teams for select using (
  exists (select 1 from team_members m
          where m.team_id = teams.id and m.user_id = auth.uid())
);
create policy "owners update teams" on teams for update using (
  exists (select 1 from team_members m
          where m.team_id = teams.id and m.user_id = auth.uid()
                and m.role = 'owner')
);

-- Team members: leden zien elkaar
create policy "view team members" on team_members for select using (
  exists (select 1 from team_members me
          where me.team_id = team_members.team_id and me.user_id = auth.uid())
);

-- Workspaces: leden van het team
create policy "team workspaces" on workspaces for all using (
  exists (select 1 from team_members m
          where m.team_id = workspaces.team_id and m.user_id = auth.uid())
);

-- Tasks: leden van het team van de workspace
create policy "team tasks" on tasks for all using (
  exists (
    select 1 from workspaces w
    join team_members m on m.team_id = w.team_id
    where w.id = tasks.workspace_id and m.user_id = auth.uid()
  )
);
```

## 5. Sync-strategie (desktop)

**Schrijfrichting:**
- Lokale actions (drag, edit, MCP write) → schrijf direct naar Supabase
- Supabase response = source of truth (krijgt back `updated_at`)
- Lokale `tasks.json` blijft bestaan als **offline cache** (geen primary store meer)

**Leesrichting:**
- Bij login / boot: `select * from tasks where workspace_id in (...)`
- Live: Supabase Realtime channel `tasks` → onInsert / onUpdate / onDelete → store update

**Conflict resolution voor MVP:**
- Last-write-wins op `updated_at`
- Bij realtime-event waar `event.updated_at > local.updated_at` → overschrijf lokaal
- Bij gelijke timestamp: server wint (deterministic)

**Offline mode:**
- Lokale `tasks.json` blijft bijgehouden
- Bij netwerk-uit: muteer lokaal + queue van pending changes
- Bij netwerk-aan: flush queue → resolve conflicts

**MCP-binary integratie:**
- MCP blijft tegen lokale `tasks.json` werken (geen Supabase-call vanuit MCP)
- Desktop sync zorgt dat `tasks.json` actueel is met server
- Bij MCP-mutatie: lokale write → fs-watcher → desktop pushed naar Supabase

## 6. PWA architectuur

**Tech stack:**
- React + Vite (zelfde patronen als Vibemind desktop, code-deling mogelijk)
- Tailwind voor styling (sneller dan custom CSS voor MVP)
- @dnd-kit voor drag-and-drop (zelfde lib als desktop)
- @supabase/supabase-js voor sync

**Hosting:**
- Vercel of Cloudflare Pages, free tier
- Custom domain: `vibemind.jukecoding.be` of zoiets

**Schermen MVP:**
1. Login (GitHub OAuth)
2. Team picker (als je meerdere teams hebt)
3. Workspace picker
4. Kanban-board (4 kolommen, drag-and-drop, klik = task detail)
5. Task detail (title + body edit, assignee, status)
6. Team settings (invites, members)

**Wat de PWA NIET kan/doet:**
- Geen Claude-launches
- Geen panes
- Geen skills (initieel)
- Geen MCP

## 7. Presence

Supabase Realtime Presence API. Channel per workspace. Members broadcasten welke task ze hebben open.

```typescript
const channel = supabase.channel(`workspace:${wsId}:presence`)
channel.on('presence', { event: 'sync' }, () => {
  const state = channel.presenceState();
  // { userId: [{ taskId: "abc", since: "..." }] }
});
channel.subscribe(async (status) => {
  if (status === 'SUBSCRIBED') {
    await channel.track({ userId: me.id, taskId: currentlyOpenTaskId });
  }
});
```

UI:
- Op kanban-kaart een kleine avatar-stack rechtsboven als iemand erin zit
- "● Kenjy is hier" pill onder de task-titel
- Desktop én PWA gebruiken dezelfde channel — Kenjy in desktop, collega in PWA, beide zien elkaar

## 8. Fasering

### Fase 1 — Supabase + Auth (1 dag)
- [ ] Supabase project aanmaken
- [ ] GitHub OAuth App + Supabase config
- [ ] SQL schema runnen (tabellen + RLS + realtime publication)
- [ ] Eerste team handmatig aanmaken via SQL voor test
- [ ] `@supabase/supabase-js` toevoegen aan Vibemind
- [ ] Login-scherm in desktop (Tauri kan OAuth via tauri-plugin-oauth)

### Fase 2 — Desktop sync (2-3 dagen)
- [ ] Auth-context in store (`user`, `currentTeamId`)
- [ ] Sync layer: `pullTasks(workspaceId)` + `pushTask(task)` + realtime subscription
- [ ] `tasks.json` blijft cache, schrijfpad gaat eerst Supabase dan lokaal
- [ ] Conflict resolution implementatie
- [ ] MCP-binary blijft tegen lokale json praten (geen wijziging)
- [ ] Workspaces ook syncen (zelfde patroon)
- [ ] Onboarding-flow: nieuwe gebruiker → maak/join team → sync local workspaces

### Fase 3 — PWA (3-4 dagen)
- [ ] Nieuwe map `web/` in repo (of aparte repo `vibemind-web`)
- [ ] Vite + React scaffolding
- [ ] Login + team picker
- [ ] Kanban-view (4 kolommen, drag-and-drop)
- [ ] Task-detail editor
- [ ] Team-invites flow (email → magic-link → team-membership)
- [ ] Deploy op Vercel/Cloudflare

### Fase 4 — Presence (1 dag)
- [ ] Presence channel per workspace
- [ ] UI: avatar-stack op task-cards
- [ ] Desktop én PWA samen

**Totaal**: 7-9 dagen solo werk voor full MVP.

## 9. Onopgeloste beslispunten

1. **Workspace `cwd`**: desktop-specifiek (lokaal pad). PWA-user heeft geen `cwd`. Synced veld of per-user-mapping?
   - Voorstel: `cwd` in `workspaces` is NULL voor cloud-created workspaces; desktop laat user lokaal koppelen aan een eigen folder via UI ("kies folder voor deze workspace").

2. **Skills sync**: wel of niet?
   - Voorstel: niet voor MVP. Git-versionering van skills folder is logischer voor team-skills.

3. **Workspaces editen via PWA**: PM voegt workspace toe op web, jij krijgt 'm op desktop maar zonder cwd. Toon UI "Map koppelen" bij eerste keer openen.

4. **MCP tools voor multi-user**: nieuwe tools om assignee te zetten, team-info te zien? Wachten op feedback van werkelijk gebruik.

5. **Billing-strategie**: free voor altijd? Pro voor team-size > N? Nu nog geen beslissing nodig.

## 10. Risico's

- **Auth-flow in Tauri**: OAuth in een desktop-app vereist een local redirect server (tauri-plugin-oauth doet dit). Eerste keer-fudge te overwinnen.
- **Realtime quotas**: free tier heeft limieten op concurrent connections (200) en messages/uur. Voor 2-5 users geen issue.
- **Offline ↔ online merge**: bij langdurige offline kan delta groot worden. Voor MVP accepteren we eenvoudige resolution; later eventueel CRDT (yjs).
- **PWA-deploy**: Vercel/Cloudflare zijn gratis, geen issue. Domain-naam wel kost ~€10/jaar.

## 11. Wat we NIET doen in deze ronde

- Mobile-first PWA tuning
- Pane status sync (privacy + complex)
- Skill sync
- Self-hosting / on-premise
- Audit logs
- Stripe / billing
- Multiple GitHub orgs / SSO

---

**Reviewchecklist voor Kenjy:**
- [ ] Akkoord met scope (alleen tasks + workspaces sync, geen skills/panes)
- [ ] Akkoord met fase-1 stack: Supabase + GitHub OAuth + React+Vite PWA
- [ ] Akkoord met aparte Supabase-project (los van Beheerly)
- [ ] Akkoord met conflict resolution: last-write-wins voor MVP
- [ ] Wijzigingen of red flags?
