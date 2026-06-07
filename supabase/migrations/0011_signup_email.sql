-- E-mailmelding bij een nieuwe inschrijving. Een trigger op signups stuurt via
-- pg_net een mailtje naar jou, met de Resend-API-key veilig uit Supabase Vault.
--
-- Vereist vooraf (zie instructies):
--   1) Resend-account + API-key (re_...).
--   2) De key in Vault opslaan als 'resend_api_key'.
--   3) Het 'to'-adres hieronder op jouw e-mail zetten.
--
-- Idempotent: safe to re-run.

create extension if not exists pg_net;

create or replace function public.notify_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  api_key text;
begin
  select decrypted_secret into api_key
    from vault.decrypted_secrets
    where name = 'resend_api_key'
    limit 1;

  -- Geen key geconfigureerd → sla de mail stil over (inschrijving lukt wel).
  if api_key is null then
    return new;
  end if;

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || api_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      -- 'from' moet onboarding@resend.dev zijn (test) of een geverifieerd
      -- domein (bv. noreply@jukecoding.be) na domein-verificatie in Resend.
      'from', 'Vibemind <onboarding@resend.dev>',
      -- 👇 ZET DIT OP JOUW E-MAIL
      'to', jsonb_build_array('contact@jukecoding.be'),
      'subject', 'Nieuwe Vibemind-inschrijving',
      'html', format(
        '<h2>Nieuwe inschrijving</h2>'
        || '<p><b>E-mail:</b> %s</p>'
        || '<p><b>Naam:</b> %s</p>'
        || '<p><b>Reden:</b> %s</p>'
        || '<p style="color:#888">via %s</p>',
        coalesce(new.email, ''),
        coalesce(new.name, '—'),
        coalesce(new.reason, '—'),
        coalesce(new.source, 'website')
      )
    )
  );

  return new;
end;
$$;

drop trigger if exists on_signup_notify on public.signups;
create trigger on_signup_notify
  after insert on public.signups
  for each row execute function public.notify_signup();
