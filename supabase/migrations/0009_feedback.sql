-- In-app feedback from beta testers. Users can only insert their own rows;
-- only you (via the dashboard / SQL) read them.
--
-- Idempotent: safe to re-run.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text,
  app text,                          -- 'desktop' | 'web'
  version text,                      -- build commit (short)
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists feedback_created_idx on public.feedback(created_at desc);

alter table public.feedback enable row level security;

drop policy if exists "insert own feedback" on public.feedback;
create policy "insert own feedback" on public.feedback
  for insert with check (auth.uid() = user_id);
-- No select policy → clients can't read feedback (you read it in Supabase).
