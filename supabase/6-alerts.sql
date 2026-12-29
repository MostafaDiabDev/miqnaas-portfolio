-- Email alerts for new project requests. Run after 4-studio.sql. Safe to run again.
-- A request is stored first. The alert is a separate row, sent in the background and tried again
-- when it fails, so email can never lose, delay or refuse a request.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- Site settings are public, so the addresses live here instead.
create table if not exists private.alert_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  recipients text[] not null default '{}' check (cardinality(recipients) <= 5),
  details boolean not null default true,                    -- false: the email says only that a request arrived
  sender text not null default 'Miqnaas <onboarding@resend.dev>' check (char_length(sender) <= 200),
  version integer not null default 1
);
insert into private.alert_settings (id) values (true) on conflict do nothing;
create table if not exists private.lead_alerts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid unique references public.messages (id) on delete cascade,   -- null: a test email
  state text not null default 'pending' check (state in ('pending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  next_at timestamptz not null default now(),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists lead_alerts_due on private.lead_alerts (next_at) where state = 'pending';
create index if not exists lead_alerts_recent on private.lead_alerts (created_at desc);
alter table private.alert_settings enable row level security;
alter table private.lead_alerts enable row level security;
revoke all on private.alert_settings, private.lead_alerts from anon, authenticated;

-- A long random token, made here and never shown. It is all the email function is trusted with:
-- the function holds no key to the database and can only collect alerts and report on them.
do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'lead_alert_token') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'lead_alert_token');
  end if;
end $$;
create or replace function private.alert_token() returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'lead_alert_token'
$$;

-- Wakes the email function when something is due.
create or replace function private.alerts_kick() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.lead_alerts where state = 'pending' and next_at <= now()) then
    perform net.http_post(
      url := 'https://REPLACE-production-project.supabase.co/functions/v1/lead-alert',
      body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-token', private.alert_token()),
      timeout_milliseconds := 30000);
  end if;
end $$;
create or replace function private.alert_new_lead() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into private.lead_alerts (message_id) select new.id from private.alert_settings where enabled and cardinality(recipients) > 0;
    perform private.alerts_kick();
  exception when others then raise warning 'lead alert not queued: %', sqlstate;
  end;
  return null;
end $$;
create or replace trigger alert_new_lead after insert on public.messages for each row execute function private.alert_new_lead();

-- For the email function only. Every collected alert already has its next try booked, so a crash loses nothing.
create or replace function public.alerts_claim(p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  waits integer[] := array[2, 10, 30, 120, 360, 720];       -- minutes between tries, about 20 hours in all
  s private.alert_settings;
  room integer;
  found_ jsonb;
begin
  if p_token is null or p_token is distinct from private.alert_token() then raise exception 'not_allowed' using errcode = 'PT401'; end if;
  perform pg_advisory_xact_lock(7203003);
  select * into s from private.alert_settings;
  update private.lead_alerts set state = 'failed', error = coalesce(error, 'no_answer') where state = 'pending' and attempts > cardinality(waits) and next_at <= now();
  -- At most 30 emails an hour. The rest wait their turn.
  select 30 - count(*) into room from private.lead_alerts where state = 'sent' and sent_at > now() - interval '1 hour';
  with due as (
    select id from private.lead_alerts
    where state = 'pending' and next_at <= now() and cardinality(s.recipients) > 0 and (s.enabled or message_id is null)
    order by created_at limit least(5, greatest(room, 0))
  ), taken as (
    update private.lead_alerts a set attempts = attempts + 1, next_at = now() + make_interval(mins => coalesce(waits[attempts + 1], 5))
    from due where a.id = due.id returning a.*
  )
  select jsonb_agg(jsonb_build_object('id', t.id, 'to', to_jsonb(s.recipients), 'from', s.sender, 'details', s.details,
    'lead', case when m.id is not null then jsonb_build_object('id', m.id, 'name', m.name, 'email', m.email, 'goal', m.goal, 'message', m.message, 'more', m.details) end) order by t.created_at)
    into found_ from taken t left join public.messages m on m.id = t.message_id;
  return coalesce(found_, '[]'::jsonb);
end $$;
create or replace function public.alerts_done(p_token text, p_id uuid, p_error text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_token is null or p_token is distinct from private.alert_token() then raise exception 'not_allowed' using errcode = 'PT401'; end if;
  update private.lead_alerts set
    state = case when p_error is null then 'sent' when attempts > 6 then 'failed' else state end,
    sent_at = case when p_error is null then now() end,
    error = left(p_error, 80)
  where id = p_id and state = 'pending';
end $$;

-- For the studio.
create or replace function public.alerts_get() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need('settings.write');
  return (select jsonb_build_object('enabled', enabled, 'recipients', recipients, 'details', details, 'sender', sender, 'version', version,
    'failed', (select count(*) from private.lead_alerts where state = 'failed' or (state = 'pending' and error is not null)),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'message_id', a.message_id, 'name', m.name, 'state', a.state, 'attempts', a.attempts, 'error', a.error, 'next_at', a.next_at, 'created_at', a.created_at, 'sent_at', a.sent_at) order by a.created_at desc)
      from (select * from private.lead_alerts order by created_at desc limit 10) a left join public.messages m on m.id = a.message_id), '[]'::jsonb))
    from private.alert_settings);
end $$;
create or replace function public.alerts_save(p_version integer, p_enabled boolean, p_recipients text[], p_details boolean, p_sender text) returns integer language plpgsql security definer set search_path = '' as $$
declare list text[]; made integer; address constant text := '[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+';
begin
  perform private.need('settings.write');
  select coalesce(array_agg(distinct x), '{}') into list from (select lower(trim(r)) x from unnest(p_recipients) r) t where x <> '';
  if cardinality(list) > 5 or exists (select 1 from unnest(list) r where r !~ ('^' || address || '$') or char_length(r) > 200) then raise exception 'invalid_recipient' using errcode = 'PT400'; end if;
  if p_enabled and cardinality(list) = 0 then raise exception 'no_recipient' using errcode = 'PT400'; end if;
  if coalesce(trim(p_sender), '') !~* ('^([^<>",;@[:cntrl:]]{1,60} <' || address || '>|' || address || ')$') then raise exception 'invalid_sender' using errcode = 'PT400'; end if;
  update private.alert_settings set enabled = p_enabled, recipients = list, details = p_details, sender = trim(p_sender), version = version + 1 where version = p_version returning version into made;
  if made is null then raise exception 'conflict' using errcode = 'PT409'; end if;
  -- Turned off: nothing old is sent if alerts are turned on again later.
  if not p_enabled then update private.lead_alerts set state = 'skipped' where state = 'pending' and message_id is not null; end if;
  perform private.log('update', 'alerts', null);
  return made;
end $$;
create or replace function public.alerts_test() returns uuid language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  perform private.need('settings.write');
  if not exists (select 1 from private.alert_settings where cardinality(recipients) > 0) then raise exception 'no_recipient' using errcode = 'PT400'; end if;
  perform pg_advisory_xact_lock(7203004);
  if (select count(*) from private.lead_alerts where message_id is null and created_at > now() - interval '1 hour') >= 10 then raise exception 'wait' using errcode = 'PT429'; end if;
  insert into private.lead_alerts default values returning id into made;
  perform private.alerts_kick();
  return made;
end $$;
-- After fixing a problem: send everything that did not get through.
create or replace function public.alerts_retry() returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform private.need('settings.write');
  update private.lead_alerts set state = 'pending', attempts = 0, next_at = now(), error = null where state = 'failed' or (state = 'pending' and error is not null);
  get diagnostics n = row_count;
  perform private.alerts_kick();
  return n;
end $$;

revoke all on function private.alert_token(), private.alerts_kick(), private.alert_new_lead() from public, anon, authenticated;
revoke all on function public.alerts_claim(text), public.alerts_done(text, uuid, text), public.alerts_get(), public.alerts_save(integer, boolean, text[], boolean, text), public.alerts_test(), public.alerts_retry() from public, anon, authenticated;
grant execute on function public.alerts_claim(text), public.alerts_done(text, uuid, text) to anon;
grant execute on function public.alerts_get(), public.alerts_save(integer, boolean, text[], boolean, text), public.alerts_test(), public.alerts_retry() to authenticated;

-- Tries again every five minutes when something is waiting, and clears the scheduler's own history.
select cron.schedule('lead-alerts', '*/5 * * * *', 'select private.alerts_kick()');
select cron.schedule('lead-alerts-tidy', '40 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
