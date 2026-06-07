-- Cloud-backed custom skills per account (team). The 60 bundled default skills
-- (vibe-* ids) stay shipped with the app and are NOT stored here; only
-- user-created skills sync, so "create a skill → it's remembered" works across
-- reinstalls and devices. Team-scoped + RLS, like workspaces.
--
-- Idempotent: safe to re-run.

create table if not exists public.skills (
  id text primary key,                       -- nanoid 8
  team_id uuid references public.teams(id) on delete cascade not null,
  name text not null,
  description text not null default '',
  body text not null default '',
  category text not null default '',
  badge text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists skills_team_idx on public.skills(team_id);

drop trigger if exists skills_updated on public.skills;
create trigger skills_updated before update on public.skills
  for each row execute procedure public.set_updated_at();

alter publication supabase_realtime add table public.skills;

alter table public.skills enable row level security;

drop policy if exists "team skills select" on public.skills;
create policy "team skills select" on public.skills
  for select using (
    exists (
      select 1 from public.team_members m
      where m.team_id = skills.team_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team skills insert" on public.skills;
create policy "team skills insert" on public.skills
  for insert with check (
    exists (
      select 1 from public.team_members m
      where m.team_id = skills.team_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team skills update" on public.skills;
create policy "team skills update" on public.skills
  for update using (
    exists (
      select 1 from public.team_members m
      where m.team_id = skills.team_id and m.user_id = auth.uid()
    )
  );

drop policy if exists "team skills delete" on public.skills;
create policy "team skills delete" on public.skills
  for delete using (
    exists (
      select 1 from public.team_members m
      where m.team_id = skills.team_id and m.user_id = auth.uid()
    )
  );
