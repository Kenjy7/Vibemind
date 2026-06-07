-- Closed-beta access codes. Reusable for paid license codes later (type column).
-- A signed-in user must redeem a valid code once; after that app_access has a
-- row for them and they're in. Redemption goes through a security-definer RPC
-- so clients can't forge access or read the code table.
--
-- Idempotent: safe to re-run.

create table if not exists public.access_codes (
  code text primary key,
  type text not null default 'beta' check (type in ('beta', 'license')),
  max_uses int,                      -- null = unlimited
  uses int not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.app_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text references public.access_codes(code),
  type text not null default 'beta',
  granted_at timestamptz not null default now()
);

alter table public.app_access enable row level security;
drop policy if exists "view own access" on public.app_access;
create policy "view own access" on public.app_access
  for select using (auth.uid() = user_id);

-- access_codes has RLS enabled but NO client policies → only the RPC (security
-- definer) can read/update it.
alter table public.access_codes enable row level security;

create or replace function public.redeem_access_code(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.access_codes;
begin
  if auth.uid() is null then
    raise exception 'Niet ingelogd';
  end if;

  -- Already has access → idempotent success.
  if exists (select 1 from public.app_access where user_id = auth.uid()) then
    return (select type from public.app_access where user_id = auth.uid());
  end if;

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

  insert into public.app_access (user_id, code, type)
    values (auth.uid(), c.code, c.type);
  update public.access_codes set uses = uses + 1 where code = c.code;
  return c.type;
end;
$$;

grant execute on function public.redeem_access_code(text) to authenticated;

-- Grandfather everyone who already signed up before the gate (so you're not
-- locked out). New users must redeem a code.
insert into public.app_access (user_id, code, type)
  select id, null, 'beta' from auth.users
  on conflict (user_id) do nothing;

-- A starter beta code (max 50 uses). Add/edit codes in the Table Editor.
insert into public.access_codes (code, type, max_uses, note)
  values ('VIBE-BETA', 'beta', 50, 'Eerste beta-ronde')
  on conflict (code) do nothing;
