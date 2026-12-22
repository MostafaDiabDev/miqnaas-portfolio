-- Guided brief answers, and the site settings the dashboard controls. Run after 1-setup.sql.
-- Safe to run again.

-- 1. The brief: goal and message stay where they are, the other answers sit in "details".
alter table public.messages add column if not exists details jsonb not null default '{}'::jsonb;

create or replace function public.send_enquiry(
  sender_name text, sender_email text, project_goal text default '', body text default '', answers jsonb default '{}'::jsonb, trap text default ''
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  clean_email text := lower(trim(coalesce(sender_email, '')));
  clean_name text := trim(coalesce(sender_name, ''));
  given jsonb := coalesce(answers, '{}'::jsonb);
  kept jsonb := '{}'::jsonb;
  field text;
begin
  if coalesce(trap, '') <> '' then return; end if;          -- filled in by a bot: drop it quietly
  if clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(clean_email) > 200 then
    raise exception 'invalid_email' using errcode = 'PT422';
  end if;
  if clean_name = '' or char_length(clean_name) > 120 or char_length(coalesce(project_goal, '')) > 120
  or char_length(coalesce(body, '')) > 1500 or jsonb_typeof(given) <> 'object' or char_length(given::text) > 3000 then
    raise exception 'invalid_message' using errcode = 'PT400';
  end if;
  -- Keep only the known answers, as short plain text.
  foreach field in array array['scope', 'timeline', 'budget', 'company', 'language'] loop
    if jsonb_typeof(given -> field) = 'string' and trim(given ->> field) <> '' then
      kept := kept || jsonb_build_object(field, left(trim(given ->> field), 300));
    end if;
  end loop;
  if (select count(*) from public.messages where email = clean_email and created_at > now() - interval '1 hour') >= 5
  or (select count(*) from public.messages where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'too_many_messages' using errcode = 'PT429';
  end if;
  insert into public.messages (name, email, goal, message, details)
  values (clean_name, clean_email, trim(coalesce(project_goal, '')), trim(coalesce(body, '')), kept);
end
$$;
revoke all on function public.send_enquiry(text, text, text, text, jsonb, text) from public;
grant execute on function public.send_enquiry(text, text, text, text, jsonb, text) to anon, authenticated;

-- 2. Site settings: one public row that only admins can change.
create table if not exists public.site_settings (
  id boolean primary key default true check (id),
  sound_enabled boolean not null default true,
  sound_theme text not null default 'titanium' check (sound_theme in ('titanium', 'ember', 'air')),
  sound_volume smallint not null default 45 check (sound_volume between 0 and 100),
  sound_track text check (sound_track ~ '^[a-z0-9-]{1,80}\.(mp3|m4a|ogg|wav)$'),
  budgets jsonb not null default '{"ar": [], "en": []}'::jsonb
    check (jsonb_typeof(budgets) = 'object' and char_length(budgets::text) <= 2000)
);
insert into public.site_settings (id) values (true) on conflict (id) do nothing;
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant update (sound_enabled, sound_theme, sound_volume, sound_track, budgets) on public.site_settings to authenticated;
drop policy if exists "everyone reads settings" on public.site_settings;
drop policy if exists "admins change settings" on public.site_settings;
create policy "everyone reads settings" on public.site_settings for select to anon, authenticated using (true);
create policy "admins change settings" on public.site_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- 3. Storage for an own soundtrack: anyone can listen, only admins can add, list or remove.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-audio', 'site-audio', true, 10485760, array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/wav', 'audio/x-wav'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "admins see site audio" on storage.objects;
drop policy if exists "admins add site audio" on storage.objects;
drop policy if exists "admins remove site audio" on storage.objects;
create policy "admins see site audio" on storage.objects for select to authenticated using (bucket_id = 'site-audio' and (select private.is_admin()));
create policy "admins add site audio" on storage.objects for insert to authenticated with check (bucket_id = 'site-audio' and (select private.is_admin()));
create policy "admins remove site audio" on storage.objects for delete to authenticated using (bucket_id = 'site-audio' and (select private.is_admin()));
