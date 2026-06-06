-- Give every new auth user their own personal team on signup, so each user is
-- isolated by default. All data (workspaces, tasks, members) is already scoped
-- by team membership via RLS, so a new user never sees anyone else's data.
--
-- Idempotent: safe to re-run.

create or replace function public.handle_new_user()
returns trigger as $$
declare
  display text;
begin
  display := coalesce(
    new.raw_user_meta_data->>'user_name',
    new.raw_user_meta_data->>'name',
    split_part(new.email, '@', 1),
    'My team'
  );
  -- handle_new_team (existing trigger) adds the creator as the team owner.
  insert into public.teams (name, created_by) values (display, new.id);
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
