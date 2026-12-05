-- Vibemind is open source: geen toegangscodes of proefperiodes meer.
--
-- Vóór deze migratie gaf de RLS op workspaces/tasks/members/skills alleen
-- toegang met een geldige rij in app_access (een ingewisselde code). Nu volstaat
-- het om ingelogd te zijn. De afscherming per team blijft ongewijzigd: elke
-- policy controleert nog altijd is_team_member(), dus een gebruiker ziet enkel
-- de data van zijn eigen team(s).
--
-- De tabellen access_codes en app_access blijven bestaan (geen dataverlies),
-- maar worden niet meer gebruikt. Wie ze weg wil, kan ze na deze migratie
-- zelf droppen.
--
-- Idempotent: safe to re-run.

create or replace function public.has_app_access()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select auth.uid() is not null;
$$;

revoke all on function public.has_app_access() from public;
grant execute on function public.has_app_access() to authenticated;

-- Codes inwisselen bestaat niet meer.
drop function if exists public.redeem_access_code(text);
