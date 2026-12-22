-- Miqnaas messages. Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again: it keeps existing messages and admins.

create schema if not exists private;
revoke all on schema private from public;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 5 and 200),
  goal text not null default '' check (char_length(goal) <= 120),
  message text not null default '' check (char_length(message) <= 1500),
  status text not null default 'new' check (status in ('new', 'read', 'archived'))
);
create index if not exists messages_created_at on public.messages (created_at desc);

-- Only the people listed here can open the dashboard (see 2-add-admin.sql).
create table if not exists private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()))
$$;
revoke all on function private.is_admin() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;

-- Visitors have no access to the table at all; admins can read, change the status and delete.
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, delete on public.messages to authenticated;
grant update (status) on public.messages to authenticated;

drop policy if exists "admins read" on public.messages;
drop policy if exists "admins update" on public.messages;
drop policy if exists "admins delete" on public.messages;
create policy "admins read" on public.messages for select to authenticated using ((select private.is_admin()));
create policy "admins update" on public.messages for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admins delete" on public.messages for delete to authenticated using ((select private.is_admin()));

-- The website's only way in: it can add a message and gets nothing back.
create or replace function public.send_message(
  sender_name text, sender_email text, project_goal text default '', body text default '', trap text default ''
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  clean_email text := lower(trim(coalesce(sender_email, '')));
  clean_name text := trim(coalesce(sender_name, ''));
begin
  if coalesce(trap, '') <> '' then return; end if;          -- filled in by a bot: drop it quietly
  if clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(clean_email) > 200 then
    raise exception 'invalid_email' using errcode = 'PT422';
  end if;
  if clean_name = '' or char_length(clean_name) > 120 or char_length(coalesce(project_goal, '')) > 120 or char_length(coalesce(body, '')) > 1500 then
    raise exception 'invalid_message' using errcode = 'PT400';
  end if;
  if (select count(*) from public.messages where email = clean_email and created_at > now() - interval '1 hour') >= 5
  or (select count(*) from public.messages where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'too_many_messages' using errcode = 'PT429';
  end if;
  insert into public.messages (name, email, goal, message)
  values (clean_name, clean_email, trim(coalesce(project_goal, '')), trim(coalesce(body, '')));
end
$$;
revoke all on function public.send_message(text, text, text, text, text) from public;
grant execute on function public.send_message(text, text, text, text, text) to anon, authenticated;
