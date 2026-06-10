-- Proefperiode (trial) met einddatum per gebruiker + server-side afdwinging.
--
-- Probleem dat dit oplost: vóór deze migratie kreeg een gebruiker bij het
-- inwisselen van een code PERMANENTE toegang (app_access zonder einddatum).
-- Een rondgestuurde code gaf dus levenslang toegang. Nu:
--   * krijgt een code een trial_days-duur;
--   * krijgt elke gebruiker bij inwisselen een per-persoon einddatum
--     (granted_at + trial_days), of permanent als trial_days null is (license);
--   * dwingt de RLS op de content-tabellen (workspaces/tasks/members/skills)
--     af dat de toegang nog geldig is, zodat de cloud-/sync-laag écht stopt na
--     het verlopen — niet enkel de UI.
--
-- Bestaande app_access-rijen (jij + eerste testers, aangemaakt in 0008) krijgen
-- expires_at = NULL en blijven dus permanent. Alleen nieuwe inwisselingen van
-- een trial-code krijgen een einddatum.
--
-- Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- 1. Schema-uitbreiding
-- ---------------------------------------------------------------------------
-- Per-gebruiker einddatum. NULL = permanent.
alter table public.app_access
  add column if not exists expires_at timestamptz;

-- Trial-duur van een code in dagen. NULL = de code geeft permanente toegang
-- (license). Een trial-code zet bv. trial_days = 14.
alter table public.access_codes
  add column if not exists trial_days int;

-- ---------------------------------------------------------------------------
-- 2. redeem_access_code: bereken en bewaar de per-gebruiker einddatum
-- ---------------------------------------------------------------------------
create or replace function public.redeem_access_code(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.access_codes;
  existing public.app_access;
  v_has_existing boolean;
  v_expires timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Niet ingelogd';
  end if;

  select * into existing from public.app_access where user_id = auth.uid();
  v_has_existing := found;

  -- Al permanent ontgrendeld → no-op success, verbruik geen code.
  if v_has_existing and existing.expires_at is null then
    return existing.type;
  end if;

  -- Valideer de code (zelf actief, niet verlopen, nog credits over).
  select * into c from public.access_codes
    where lower(code) = lower(p_code) and active = true
    for update;
  if not found then
    raise exception 'Ongeldige code';
  end if;
  if c.expires_at is not null and c.expires_at < now() then
    raise exception 'Code is verlopen';
  end if;
  if c.max_uses is not null and c.uses >= c.max_uses then
    raise exception 'Code is op';
  end if;

  -- Per-gebruiker einddatum: trial_days dagen vanaf nu, of permanent (null).
  v_expires := case
    when c.trial_days is not null then now() + make_interval(days => c.trial_days)
    else null
  end;

  if v_has_existing then
    -- Bestaande (verlopen of nog lopende trial) toegang → vervang door de
    -- nieuwe grant. Zo werkt "trial → license" en "verlopen → nieuwe code".
    update public.app_access
      set code = c.code, type = c.type, expires_at = v_expires, granted_at = now()
      where user_id = auth.uid();
  else
    insert into public.app_access (user_id, code, type, expires_at)
      values (auth.uid(), c.code, c.type, v_expires);
  end if;

  update public.access_codes set uses = uses + 1 where code = c.code;
  return c.type;
end;
$$;

revoke all on function public.redeem_access_code(text) from public;
grant execute on function public.redeem_access_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Helper: heeft de huidige gebruiker GELDIGE toegang?
-- ---------------------------------------------------------------------------
create or replace function public.has_app_access()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.app_access
    where user_id = auth.uid()
      and (expires_at is null or expires_at > now())
  );
$$;

revoke all on function public.has_app_access() from public;
grant execute on function public.has_app_access() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. RLS-afdwinging op de content-tabellen
-- ---------------------------------------------------------------------------
-- We poorten de WAARDEVOLLE synced data (workspaces, tasks, members, skills)
-- achter has_app_access(). Bewust NIET teams/team_members/team_invites: die
-- moeten leesbaar blijven zodat een gebruiker zonder (geldige) toegang kan
-- inloggen, zijn persoonlijke team gevormd wordt en de AccessGate netjes
-- verschijnt. Een verlopen gebruiker kan zo geen workspace/task/skill-data
-- meer lezen of schrijven via de API, ook niet als hij de UI omzeilt.

-- ---- workspaces ----
drop policy if exists "team workspaces select" on public.workspaces;
create policy "team workspaces select" on public.workspaces
  for select using (
    public.is_team_member(workspaces.team_id) and public.has_app_access()
  );

drop policy if exists "team workspaces insert" on public.workspaces;
create policy "team workspaces insert" on public.workspaces
  for insert with check (
    public.is_team_member(workspaces.team_id) and public.has_app_access()
  );

drop policy if exists "team workspaces update" on public.workspaces;
create policy "team workspaces update" on public.workspaces
  for update
  using (public.is_team_member(workspaces.team_id) and public.has_app_access())
  with check (public.is_team_member(workspaces.team_id) and public.has_app_access());

drop policy if exists "team workspaces delete" on public.workspaces;
create policy "team workspaces delete" on public.workspaces
  for delete using (
    public.is_team_member(workspaces.team_id) and public.has_app_access()
  );

-- ---- tasks ----
drop policy if exists "team tasks select" on public.tasks;
create policy "team tasks select" on public.tasks
  for select using (
    public.is_team_member(public.workspace_team(tasks.workspace_id))
    and public.has_app_access()
  );

drop policy if exists "team tasks insert" on public.tasks;
create policy "team tasks insert" on public.tasks
  for insert with check (
    public.is_team_member(public.workspace_team(tasks.workspace_id))
    and public.has_app_access()
  );

drop policy if exists "team tasks update" on public.tasks;
create policy "team tasks update" on public.tasks
  for update
  using (
    public.is_team_member(public.workspace_team(tasks.workspace_id))
    and public.has_app_access()
  )
  with check (
    public.is_team_member(public.workspace_team(tasks.workspace_id))
    and public.has_app_access()
  );

drop policy if exists "team tasks delete" on public.tasks;
create policy "team tasks delete" on public.tasks
  for delete using (
    public.is_team_member(public.workspace_team(tasks.workspace_id))
    and public.has_app_access()
  );

-- ---- members ----
drop policy if exists "team members select" on public.members;
create policy "team members select" on public.members
  for select using (
    public.is_team_member(public.workspace_team(members.workspace_id))
    and public.has_app_access()
  );

drop policy if exists "team members insert" on public.members;
create policy "team members insert" on public.members
  for insert with check (
    public.is_team_member(public.workspace_team(members.workspace_id))
    and public.has_app_access()
  );

drop policy if exists "team members update" on public.members;
create policy "team members update" on public.members
  for update
  using (
    public.is_team_member(public.workspace_team(members.workspace_id))
    and public.has_app_access()
  )
  with check (
    public.is_team_member(public.workspace_team(members.workspace_id))
    and public.has_app_access()
  );

drop policy if exists "team members delete" on public.members;
create policy "team members delete" on public.members
  for delete using (
    public.is_team_member(public.workspace_team(members.workspace_id))
    and public.has_app_access()
  );

-- ---- skills ----
drop policy if exists "team skills select" on public.skills;
create policy "team skills select" on public.skills
  for select using (
    public.is_team_member(skills.team_id) and public.has_app_access()
  );

drop policy if exists "team skills insert" on public.skills;
create policy "team skills insert" on public.skills
  for insert with check (
    public.is_team_member(skills.team_id) and public.has_app_access()
  );

drop policy if exists "team skills update" on public.skills;
create policy "team skills update" on public.skills
  for update
  using (public.is_team_member(skills.team_id) and public.has_app_access())
  with check (public.is_team_member(skills.team_id) and public.has_app_access());

drop policy if exists "team skills delete" on public.skills;
create policy "team skills delete" on public.skills
  for delete using (
    public.is_team_member(skills.team_id) and public.has_app_access()
  );

-- ---------------------------------------------------------------------------
-- 5. Starter trial-code (14 dagen, 100 inwisselingen)
-- ---------------------------------------------------------------------------
-- Stuur deze (of eigen codes) naar testers. Beheer codes verder in de Supabase
-- Table Editor: zet trial_days voor de proefduur, max_uses voor het aantal
-- testers, en expires_at als je wil dat de code zelf na een datum niet meer
-- inwisselbaar is.
insert into public.access_codes (code, type, max_uses, trial_days, note)
  values ('VIBE-TRIAL', 'beta', 100, 14, 'Proefperiode 14 dagen')
  on conflict (code) do nothing;
