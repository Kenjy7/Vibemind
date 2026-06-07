-- Beta waitlist: people sign up from your website. Anyone may insert (public
-- form, anon role); only you read them (Supabase Table Editor / SQL).
--
-- Idempotent: safe to re-run.

create table if not exists public.signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  reason text,
  source text,                       -- e.g. 'website'
  status text not null default 'new', -- new | invited | declined
  created_at timestamptz not null default now()
);

create index if not exists signups_created_idx on public.signups(created_at desc);

alter table public.signups enable row level security;

-- Anyone (incl. not-logged-in) can submit the form. No select/update/delete for
-- clients → submissions are write-only from the public; you manage them in the
-- dashboard.
drop policy if exists "anyone can sign up" on public.signups;
create policy "anyone can sign up" on public.signups
  for insert to anon, authenticated with check (true);
