-- Vibemind multi-user initial schema.
-- Paste this into the Supabase SQL editor (one migration), or apply via
-- `supabase db push` if you set up the Supabase CLI later.
--
-- Idempotent: safe to re-run during dev; uses IF NOT EXISTS / CREATE OR REPLACE.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) not null
);

create table if not exists public.team_members (
  team_id uuid references public.teams(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams(id) on delete cascade not null,
  email text not null,
  invited_by uuid references auth.users(id) not null,
  token text not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists team_invites_email_idx on public.team_invites(email)
  where accepted_at is null;

-- workspaces.id is a short string (nanoid 8) to stay compatible with the
-- desktop's existing local data shape.
create table if not exists public.workspaces (
  id text primary key,
  team_id uuid references public.teams(id) on delete cascade not null,
  name text not null,
  cwd text,           -- desktop-only; null for cloud-created workspaces
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create index if not exists workspaces_team_idx on public.workspaces(team_id);

do $$ begin
  create type public.task_status as enum ('todo', 'doing', 'review', 'done');
exception when duplicate_object then null; end $$;

create table if not exists public.tasks (
  id text primary key,                       -- nanoid 8
  workspace_id text references public.workspaces(id) on delete cascade not null,
  title text not null,
  body text not null default '',
  status public.task_status not null default 'todo',
  assignee_id uuid references auth.users(id),
  -- Desktop-specific fields, kept here so a desktop sync doesn't lose them.
  assigned_pane_id text,
  injected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create index if not exists tasks_workspace_status_idx on public.tasks(workspace_id, status);
create index if not exists tasks_updated_at_idx on public.tasks(updated_at desc);

-- ---------------------------------------------------------------------------
-- 2. Updated-at trigger
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists tasks_updated on public.tasks;
create trigger tasks_updated before update on public.tasks
  for each row execute procedure public.set_updated_at();

drop trigger if exists workspaces_updated on public.workspaces;
create trigger workspaces_updated before update on public.workspaces
  for each row execute procedure public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Realtime publication
-- ---------------------------------------------------------------------------
-- Tasks + workspaces need to push updates to subscribed clients.

alter publication supabase_realtime add table public.tasks;
alter publication supabase_realtime add table public.workspaces;

-- ---------------------------------------------------------------------------
-- 4. Auto-onboarding helper: creator becomes owner of new team
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_team()
returns trigger as $$
begin
  insert into public.team_members (team_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists teams_creator_owner on public.teams;
create trigger teams_creator_owner after insert on public.teams
  for each row execute procedure public.handle_new_team();

-- ---------------------------------------------------------------------------
-- 5. Row-level security
-- ---------------------------------------------------------------------------

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.workspaces enable row level security;
alter table public.tasks enable row level security;

-- ---- teams ----
drop policy if exists "view own teams" on public.teams;
create policy "view own teams" on public.teams
  for select using (
    exists (
      select 1 from public.team_members m
      where m.team_id = teams.id and m.user_id = auth.uid()
    )
  );

drop policy if exists "authenticated create teams" on public.teams;
create policy "authenticated create teams" on public.teams
  for insert with check (auth.uid() = created_by);

drop policy if exists "owners update teams" on public.teams;
create policy "owners update teams" on public.teams
  for update using (
    exists (
      select 1 from public.team_members m
      where m.team_id = teams.id and m.user_id = auth.uid() and m.role = 'owner'
    )
  );

drop policy if exists "owners delete teams" on public.teams;
create policy "owners delete teams" on public.teams
  for delete using (
    exists (
      select 1 from public.team_members m
      where m.team_id = teams.id and m.user_id = auth.uid() and m.role = 'owner'
    )
  );

-- ---- team_members ----
drop policy if exists "view team members" on public.team_members;
create policy "view team members" on public.team_members
  for select using (
    exists (
      select 1 from public.team_members me
      where me.team_id = team_members.team_id and me.user_id = auth.uid()
    )
  );

drop policy if exists "owners admins manage members" on public.team_members;
create policy "owners admins manage members" on public.team_members
  for all using (
    exists (
      select 1 from public.team_members me
      where me.team_id = team_members.team_id
            and me.user_id = auth.uid()
            and me.role in ('owner', 'admin')
    )
  );

-- ---- team_invites ----
drop policy if exists "team admins manage invites" on public.team_invites;
create policy "team admins manage invites" on public.team_invites
  for all using (
    exists (
      select 1 from public.team_members me
      where me.team_id = team_invites.team_id
            and me.user_id = auth.uid()
            and me.role in ('owner', 'admin')
    )
  );

-- ---- workspaces ----
drop policy if exists "team workspaces select" on public.workspaces;
create policy "team workspaces select" on public.workspaces
  for select using (
    exists (
      select 1 from public.team_members m
      where m.team_id = workspaces.team_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team workspaces insert" on public.workspaces;
create policy "team workspaces insert" on public.workspaces
  for insert with check (
    exists (
      select 1 from public.team_members m
      where m.team_id = workspaces.team_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team workspaces update" on public.workspaces;
create policy "team workspaces update" on public.workspaces
  for update using (
    exists (
      select 1 from public.team_members m
      where m.team_id = workspaces.team_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team workspaces delete" on public.workspaces;
create policy "team workspaces delete" on public.workspaces
  for delete using (
    exists (
      select 1 from public.team_members m
      where m.team_id = workspaces.team_id and m.user_id = auth.uid()
    )
  );

-- ---- tasks ----
drop policy if exists "team tasks select" on public.tasks;
create policy "team tasks select" on public.tasks
  for select using (
    exists (
      select 1 from public.workspaces w
      join public.team_members m on m.team_id = w.team_id
      where w.id = tasks.workspace_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team tasks insert" on public.tasks;
create policy "team tasks insert" on public.tasks
  for insert with check (
    exists (
      select 1 from public.workspaces w
      join public.team_members m on m.team_id = w.team_id
      where w.id = tasks.workspace_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team tasks update" on public.tasks;
create policy "team tasks update" on public.tasks
  for update using (
    exists (
      select 1 from public.workspaces w
      join public.team_members m on m.team_id = w.team_id
      where w.id = tasks.workspace_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team tasks delete" on public.tasks;
create policy "team tasks delete" on public.tasks
  for delete using (
    exists (
      select 1 from public.workspaces w
      join public.team_members m on m.team_id = w.team_id
      where w.id = tasks.workspace_id and m.user_id = auth.uid()
    )
  );
