-- Lightweight per-workspace people ("members") that tasks can be assigned to,
-- so everyone knows who owns what. Distinct from auth users / team_members —
-- just names + colours. Syncs web ↔ desktop like tasks/workspaces.
--
-- Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table if not exists public.members (
  id text primary key,                       -- nanoid 8
  workspace_id text references public.workspaces(id) on delete cascade not null,
  name text not null,
  color text not null default '#60a5fa',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists members_workspace_idx on public.members(workspace_id);

drop trigger if exists members_updated on public.members;
create trigger members_updated before update on public.members
  for each row execute procedure public.set_updated_at();

-- Lightweight assignee on tasks. Plain text (no hard FK) so sync ordering /
-- a deleted person can't block a task write; the UI treats an unknown id as
-- unassigned. The existing tasks.assignee_id (uuid → auth.users) is left as-is.
alter table public.tasks add column if not exists member_id text;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.members;

-- ---------------------------------------------------------------------------
-- Row-level security (mirrors tasks: scoped via workspace → team membership)
-- ---------------------------------------------------------------------------

alter table public.members enable row level security;

drop policy if exists "team members select" on public.members;
create policy "team members select" on public.members
  for select using (
    exists (
      select 1 from public.workspaces w
      join public.team_members m on m.team_id = w.team_id
      where w.id = members.workspace_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team members insert" on public.members;
create policy "team members insert" on public.members
  for insert with check (
    exists (
      select 1 from public.workspaces w
      join public.team_members m on m.team_id = w.team_id
      where w.id = members.workspace_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team members update" on public.members;
create policy "team members update" on public.members
  for update using (
    exists (
      select 1 from public.workspaces w
      join public.team_members m on m.team_id = w.team_id
      where w.id = members.workspace_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team members delete" on public.members;
create policy "team members delete" on public.members
  for delete using (
    exists (
      select 1 from public.workspaces w
      join public.team_members m on m.team_id = w.team_id
      where w.id = members.workspace_id and m.user_id = auth.uid()
    )
  );
