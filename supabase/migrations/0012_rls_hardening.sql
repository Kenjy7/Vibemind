-- Security hardening of the RLS policies.
--
-- Drie zaken worden hier gefixt:
--   1. team_invites: de "by exact token" policy (using true) liet ELKE
--      ingelogde gebruiker ALLE invite-rijen lezen → enumeratie van tokens,
--      e-mails en team_ids, en zo via accept_invite(token) elk team binnen.
--      De client zoekt invites nooit zelf op (dat loopt via de
--      security-definer RPC accept_invite), dus de policy kan gewoon weg.
--   2. Ontbrekende WITH CHECK op de "FOR ALL"/UPDATE-policies: zonder check
--      wordt de NIEUWE rijwaarde niet gevalideerd, waardoor o.a. een admin
--      zichzelf tot owner kon promoveren en rijen naar een ander team kon
--      herschrijven.
--   3. SECURITY DEFINER triggers zonder set search_path + ontbrekende
--      revoke-from-public op redeem_access_code (defense-in-depth).
--
-- Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- 1. team_invites — verwijder de te brede select-policy
-- ---------------------------------------------------------------------------
-- De join-pagina toont haar status via accept_invite() (SECURITY DEFINER), dus
-- de client hoeft team_invites nooit rechtstreeks te SELECTen.
drop policy if exists "by exact token" on public.team_invites;

-- Beheer-policy: owners/admins zien en beheren de invites van hun eigen team.
-- WITH CHECK forceert nu dat een nieuwe/gewijzigde rij invited_by = auth.uid()
-- heeft, zodat invited_by niet vervalst kan worden.
drop policy if exists "team admins manage invites" on public.team_invites;
create policy "team admins manage invites" on public.team_invites
  for all
  using (public.has_team_role(team_invites.team_id, array['owner', 'admin']))
  with check (
    public.has_team_role(team_invites.team_id, array['owner', 'admin'])
    and invited_by = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- 2. team_members — voorkom privilege-escalatie naar owner
-- ---------------------------------------------------------------------------
-- USING (bestaande rij): admins mogen owner-rijen NIET wijzigen/verwijderen,
--   alleen owners mogen dat.
-- WITH CHECK (nieuwe rij): een rij met role='owner' aanmaken of promoveren mag
--   alleen door een owner → een admin kan zichzelf niet tot owner maken.
-- handle_new_team voegt de eerste owner toe via SECURITY DEFINER en omzeilt
-- deze policy, dus team-aanmaak blijft werken.
drop policy if exists "owners admins manage members" on public.team_members;
create policy "owners admins manage members" on public.team_members
  for all
  using (
    public.has_team_role(team_members.team_id, array['owner', 'admin'])
    and (
      team_members.role <> 'owner'
      or public.has_team_role(team_members.team_id, array['owner'])
    )
  )
  with check (
    public.has_team_role(team_members.team_id, array['owner', 'admin'])
    and (
      role <> 'owner'
      or public.has_team_role(team_members.team_id, array['owner'])
    )
  );

-- ---------------------------------------------------------------------------
-- 3. workspaces / tasks — WITH CHECK op UPDATE
-- ---------------------------------------------------------------------------
-- Zonder WITH CHECK kon een lid bij een UPDATE de team_id/workspace_id van een
-- rij naar een ander team herschrijven. De check valideert de nieuwe rij met
-- hetzelfde lidmaatschapspredicaat als USING.
drop policy if exists "team workspaces update" on public.workspaces;
create policy "team workspaces update" on public.workspaces
  for update
  using (public.is_team_member(workspaces.team_id))
  with check (public.is_team_member(workspaces.team_id));

drop policy if exists "team tasks update" on public.tasks;
create policy "team tasks update" on public.tasks
  for update
  using (public.is_team_member(public.workspace_team(tasks.workspace_id)))
  with check (public.is_team_member(public.workspace_team(tasks.workspace_id)));

-- ---------------------------------------------------------------------------
-- 4. SECURITY DEFINER hygiëne
-- ---------------------------------------------------------------------------
-- handle_new_team en handle_new_user draaien als definer maar misten
-- set search_path → pin op public tegen search-path-hijacking.
create or replace function public.handle_new_team()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.team_members (team_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict do nothing;
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  display text;
begin
  display := coalesce(
    new.raw_user_meta_data->>'user_name',
    new.raw_user_meta_data->>'name',
    split_part(new.email, '@', 1),
    'My team'
  );
  -- handle_new_team (bestaande trigger) maakt de creator team-owner.
  insert into public.teams (name, created_by) values (display, new.id);
  return new;
end;
$$;

-- redeem_access_code: was alleen granted to authenticated, maar PUBLIC kreeg
-- standaard ook execute → expliciet intrekken (consistent met de andere RPC's).
revoke all on function public.redeem_access_code(text) from public;
grant execute on function public.redeem_access_code(text) to authenticated;
