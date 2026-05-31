-- Fix infinite recursion in RLS policies by introducing SECURITY DEFINER
-- helpers. Without these, a SELECT on team_members triggers its own SELECT
-- policy (which queries team_members) → infinite loop → 42P17.
--
-- The pattern: a function marked SECURITY DEFINER runs with the owner's
-- privileges and bypasses RLS, so the membership lookup happens once,
-- safely, without re-entering policy evaluation.

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER) — bypass RLS for membership / role checks.
-- ---------------------------------------------------------------------------

create or replace function public.is_team_member(_team_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.team_members
    where team_id = _team_id and user_id = auth.uid()
  );
$$;

create or replace function public.has_team_role(_team_id uuid, _roles text[])
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.team_members
    where team_id = _team_id
      and user_id = auth.uid()
      and role = any(_roles)
  );
$$;

create or replace function public.workspace_team(_workspace_id text)
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select team_id from public.workspaces where id = _workspace_id limit 1;
$$;

-- Restrict execution to authenticated users only.
revoke all on function public.is_team_member(uuid) from public;
revoke all on function public.has_team_role(uuid, text[]) from public;
revoke all on function public.workspace_team(text) from public;
grant execute on function public.is_team_member(uuid) to authenticated;
grant execute on function public.has_team_role(uuid, text[]) to authenticated;
grant execute on function public.workspace_team(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Replace policies to use the helpers
-- ---------------------------------------------------------------------------

-- teams
drop policy if exists "view own teams" on public.teams;
create policy "view own teams" on public.teams
  for select using (public.is_team_member(teams.id));

drop policy if exists "owners update teams" on public.teams;
create policy "owners update teams" on public.teams
  for update using (public.has_team_role(teams.id, array['owner']));

drop policy if exists "owners delete teams" on public.teams;
create policy "owners delete teams" on public.teams
  for delete using (public.has_team_role(teams.id, array['owner']));

-- team_members
drop policy if exists "view team members" on public.team_members;
create policy "view team members" on public.team_members
  for select using (public.is_team_member(team_members.team_id));

drop policy if exists "owners admins manage members" on public.team_members;
create policy "owners admins manage members" on public.team_members
  for all using (public.has_team_role(team_members.team_id, array['owner', 'admin']));

-- team_invites
drop policy if exists "team admins manage invites" on public.team_invites;
create policy "team admins manage invites" on public.team_invites
  for all using (public.has_team_role(team_invites.team_id, array['owner', 'admin']));

-- workspaces
drop policy if exists "team workspaces select" on public.workspaces;
create policy "team workspaces select" on public.workspaces
  for select using (public.is_team_member(workspaces.team_id));

drop policy if exists "team workspaces insert" on public.workspaces;
create policy "team workspaces insert" on public.workspaces
  for insert with check (public.is_team_member(workspaces.team_id));

drop policy if exists "team workspaces update" on public.workspaces;
create policy "team workspaces update" on public.workspaces
  for update using (public.is_team_member(workspaces.team_id));

drop policy if exists "team workspaces delete" on public.workspaces;
create policy "team workspaces delete" on public.workspaces
  for delete using (public.is_team_member(workspaces.team_id));

-- tasks
drop policy if exists "team tasks select" on public.tasks;
create policy "team tasks select" on public.tasks
  for select using (public.is_team_member(public.workspace_team(tasks.workspace_id)));

drop policy if exists "team tasks insert" on public.tasks;
create policy "team tasks insert" on public.tasks
  for insert with check (public.is_team_member(public.workspace_team(tasks.workspace_id)));

drop policy if exists "team tasks update" on public.tasks;
create policy "team tasks update" on public.tasks
  for update using (public.is_team_member(public.workspace_team(tasks.workspace_id)));

drop policy if exists "team tasks delete" on public.tasks;
create policy "team tasks delete" on public.tasks
  for delete using (public.is_team_member(public.workspace_team(tasks.workspace_id)));
