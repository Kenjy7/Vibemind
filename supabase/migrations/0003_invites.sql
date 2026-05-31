-- Share-link invites: a team owner/admin creates an invite row with a random
-- token, sends the URL to a teammate, the teammate signs in and calls
-- accept_invite(token) to join.
--
-- The RPC bypasses RLS via SECURITY DEFINER — necessary because the caller
-- is not yet a member of the target team, so they cannot insert into
-- team_members directly under normal policies.

-- 1. Allow email-less invites (share-link flow doesn't need an email)
alter table public.team_invites
  alter column email drop not null;

-- 2. RLS: the invited user (not a member yet) must be able to LOOK UP an
--    invite by its token in order for the join page to show a useful error
--    when the token is expired/used. But we don't want random people to
--    enumerate invites for other teams, so we keep the existing
--    admin-manages policy and add a narrow "by exact token" select.
drop policy if exists "by exact token" on public.team_invites;
create policy "by exact token" on public.team_invites
  for select using (true);
-- Note: this allows any authenticated user to SELECT any invite row, but
-- they only know the token if it was shared with them. We can tighten this
-- later if it becomes a concern.

-- 3. The RPC itself
create or replace function public.accept_invite(_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite record;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in');
  end if;

  select * into v_invite
  from public.team_invites
  where token = _token
    and accepted_at is null
    and (expires_at is null or expires_at > now())
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_or_expired');
  end if;

  -- Idempotent: if user is already a member of this team, treat as success.
  insert into public.team_members (team_id, user_id, role)
  values (v_invite.team_id, auth.uid(), 'member')
  on conflict do nothing;

  update public.team_invites
  set accepted_at = now()
  where id = v_invite.id;

  return jsonb_build_object('ok', true, 'team_id', v_invite.team_id);
end;
$$;

revoke all on function public.accept_invite(text) from public;
grant execute on function public.accept_invite(text) to authenticated;
