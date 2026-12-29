-- Miqnaas Production Platform: connected assistants, staged publishing, redirects, private previews,
-- live-site version, monitoring. Run after 6-alerts.sql. Adds only; safe to run again; keeps every row.
-- Do not run 4-studio.sql after this file: it holds older rules. The database refuses it.

-- ---------------------------------------------------------------- 1. configuration
-- mcp_resource: address of the MCP server. Empty means that no assistant can connect at all.
-- project_url: this Supabase project's own address. A copy such as staging must set its own.
-- mcp_hosts: where an assistant may send people back to after they approve it.
-- media_delivery: "copy" while GitHub Pages serves the site, "private" once the server does.
create table if not exists private.platform_config (key text primary key, value text not null default '');
insert into private.platform_config values ('mcp_resource', ''), ('mcp_hosts', 'claude.ai,claude.com,chatgpt.com,chat.openai.com,localhost,127.0.0.1'), ('media_delivery', 'copy'), ('project_url', 'https://REPLACE-production-project.supabase.co'), ('ip_salt', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict do nothing;
create or replace function private.config(name text) returns text language sql stable security definer set search_path = '' as $$ select value from private.platform_config where key = name $$;

-- ---------------------------------------------------------------- 2. connected assistants
create table if not exists private.ai_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null check (char_length(client_id) between 1 and 200),
  client_name text not null default '' check (char_length(client_name) <= 120),
  client_host text not null default '' check (char_length(client_host) <= 200),
  scopes text[] not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null
);
create unique index if not exists ai_connections_active on private.ai_connections (user_id, client_id) where revoked_at is null;
create index if not exists ai_connections_revoked_by on private.ai_connections (revoked_by);
create table if not exists private.ai_calls (
  connection_id uuid not null references private.ai_connections (id) on delete cascade,
  minute timestamptz not null, calls integer not null default 0,
  primary key (connection_id, minute)
);
create table if not exists private.ai_operations (
  connection_id uuid not null references private.ai_connections (id) on delete cascade,
  key text not null check (char_length(key) between 8 and 100),
  tool text not null, request_hash text not null, result jsonb not null,
  at timestamptz not null default now(),
  primary key (connection_id, key)
);
create index if not exists ai_operations_recent on private.ai_operations (connection_id, at desc);

-- A token issued to an outside application carries client_id. A person signed in to the studio has none.
create or replace function private.direct() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'client_id', '') = ''
$$;
-- The live connection behind this token: right person, right application, made for our MCP server, not expired or revoked.
create or replace function private.connection() returns private.ai_connections language sql stable security definer set search_path = '' as $$
  select c from private.ai_connections c
  where c.user_id = (select auth.uid()) and c.client_id = (select auth.jwt()) ->> 'client_id'
    and c.revoked_at is null and c.expires_at > now()
    and private.config('mcp_resource') <> '' and (select auth.jwt()) ->> 'aud' = private.config('mcp_resource')
$$;
-- What a scope can add up to. Publishing, requests, settings, users and the log are never on this list.
create or replace function private.scope_allows(scopes text[], wanted text) returns boolean language sql immutable set search_path = '' as $$
  select case wanted
    when 'content.read' then scopes && array['content:read', 'design:read', 'media:read', 'seo:read']
    when 'content.write' then scopes && array['content:draft', 'seo:draft']
    when 'design.write' then 'design:draft' = any (scopes)
    else false end
$$;
create or replace function private.scope_reads(of_kind text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.direct() or exists (select 1 from private.connection() c where c.id is not null and
    case when of_kind in ('global', 'template', 'section') then c.scopes && array['design:read', 'design:draft']
         when of_kind = 'media' then c.scopes && array['media:read']
         else c.scopes && array['content:read', 'content:draft', 'seo:read', 'seo:draft'] end)
$$;

-- The role of the caller. People with a verified second factor must have used it; for an assistant
-- that was checked when its owner approved it, and the connection itself must still be alive.
create or replace function private.my_role() returns text language sql stable security definer set search_path = '' as $$
  select r.role from private.user_roles r
  where r.user_id = (select auth.uid())
    and case when private.direct()
      then coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2' or not exists (select 1 from auth.mfa_factors f where f.user_id = r.user_id and f.status = 'verified')
      else (select c.id from private.connection() c) is not null end
$$;
-- An assistant gets what its person may do AND what they granted it, never more.
create or replace function private.can(wanted text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.role_permissions p where p.permission = wanted and p.role = (select private.my_role()))
    and (private.direct() or coalesce((select private.scope_allows(c.scopes, wanted) from private.connection() c), false))
$$;
create or replace function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select private.direct() and coalesce((select private.my_role()) in ('owner', 'administrator'), false)
$$;
-- Functions that change something: an assistant may reach them only through connector_write(), which
-- limits, records and de-duplicates. Calling them directly with its token is refused.
create or replace function private.need(wanted text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can(wanted) or not (private.direct() or coalesce(current_setting('miqnaas.tool', true), '') <> '') then
    raise exception 'not_allowed' using errcode = 'PT403', detail = wanted;
  end if;
end $$;
create or replace function private.need_direct() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.direct() or private.my_role() is null then raise exception 'not_allowed' using errcode = 'PT403', detail = 'studio'; end if;
end $$;

create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'role', (select private.my_role()),
    'permissions', coalesce((select jsonb_agg(p.permission order by p.permission) from private.role_permissions p where p.role = (select private.my_role()) and private.can(p.permission)), '[]'::jsonb),
    'needs_mfa', (select private.my_role()) is null and private.direct() and exists (select 1 from private.user_roles where user_id = (select auth.uid())))
$$;

-- ---------------------------------------------------------------- 3. audit: who, through what, in which request
alter table public.audit_events add column if not exists connection_id uuid;
alter table public.audit_events add column if not exists client text;
alter table public.audit_events add column if not exists request_id text;
create index if not exists audit_events_actor on public.audit_events (actor);
create index if not exists audit_events_connection on public.audit_events (connection_id, at desc) where connection_id is not null;
create or replace function private.header(name text) returns text language plpgsql stable set search_path = '' as $$
begin return nullif(current_setting('request.headers', true), '')::json ->> name; exception when others then return null; end $$;
create or replace function private.log(what text, on_kind text, on_item uuid, more jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c private.ai_connections; r text := private.header('x-request-id');
begin
  if not private.direct() then c := private.connection(); end if;
  insert into public.audit_events (actor, action, kind, item_id, detail, connection_id, client, request_id)
  values ((select auth.uid()), what, coalesce(on_kind, ''), on_item, coalesce(more, '{}'::jsonb), c.id, nullif(c.client_name, ''), case when r ~ '^[A-Za-z0-9-]{8,64}$' then r end);
end $$;

-- ---------------------------------------------------------------- 4. live-site version
-- One number that grows whenever anything public changes. The server compares it on every visit,
-- so a page that was published or withdrawn is right without waiting for a build or a cache to expire.
create table if not exists public.site_state (id boolean primary key default true check (id), version bigint not null default 1, changed_at timestamptz not null default now());
insert into public.site_state (id) values (true) on conflict do nothing;
create or replace function private.bump_site() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.site_state set version = version + 1, changed_at = clock_timestamp() where id; return null; end $$;

create table if not exists public.redirects (
  id uuid primary key default gen_random_uuid(),
  source text not null unique check (char_length(source) <= 300),
  target text not null check (char_length(target) <= 300),
  status integer not null default 301 check (status in (301, 302)),
  active boolean not null default true,
  automatic boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (source <> target)
);
create index if not exists redirects_target on public.redirects (target);
create index if not exists redirects_created_by on public.redirects (created_by);
create or replace trigger site_changed after insert or update or delete on public.published_content for each statement execute function private.bump_site();
create or replace trigger site_changed after update on public.site_settings for each statement execute function private.bump_site();
create or replace trigger site_changed after insert or update or delete on public.redirects for each statement execute function private.bump_site();

-- Everything the public site is made of, read in one moment.
create or replace function public.site_snapshot() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'version', (select version from public.site_state),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('item_id', item_id, 'kind', kind, 'key', key, 'sort', sort, 'featured_rank', featured_rank, 'data', data, 'published_at', published_at) order by sort, key) from public.published_content), '[]'::jsonb),
    'settings', (select to_jsonb(s) from public.site_settings s),
    'redirects', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'target', target, 'status', status)) from public.redirects where active), '[]'::jsonb))
$$;

-- ---------------------------------------------------------------- 5. addresses and redirects
create or replace function private.public_path(of_kind text, of_key text, doc jsonb, locale text) returns text language sql immutable set search_path = '' as $$
  select case when of_kind not in ('page', 'project', 'service', 'article') then null
    else case when locale = 'en' then '/en/' else '/' end
      || case of_kind when 'project' then 'projects/' when 'service' then 'services/' when 'article' then 'insights/' else '' end
      || case when of_kind = 'page' and of_key = 'home' then '' else coalesce(nullif(doc #>> array['slug', locale], ''), nullif(doc #>> '{slug,ar}', ''), of_key) || '/' end end
$$;
create or replace function private.live_path(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select path in ('/', '/en/', '/projects/', '/services/', '/insights/', '/en/projects/', '/en/services/', '/en/insights/')
    or exists (select 1 from public.published_content p, unnest(array['ar', 'en']) l where private.public_path(p.kind, p.key, p.data, l) = path)
$$;
create or replace function private.clean_path(given text) returns text language plpgsql immutable set search_path = '' as $$
declare p text := trim(coalesce(given, ''));
begin
  if p = '' or char_length(p) > 300 or p !~ '^/[^\s?#\\"<>%]*$' or p ~ '//' or p ~ '/\.\.?(/|$)' or p ~* '^/(admin|api|mcp|media|preview|healthz|readyz|oauth|\.well-known)(/|$)' then
    raise exception 'invalid_path' using errcode = 'PT400';
  end if;
  return case when p ~ '/$' or p ~ '\.[a-z0-9]{1,8}$' then p else p || '/' end;
end $$;
create or replace function public.redirect_save(p_id uuid, p_source text, p_target text, p_status integer default 301, p_active boolean default true) returns uuid language plpgsql security definer set search_path = '' as $$
declare s text; t text; made uuid; onward text;
begin
  perform private.need('content.publish');
  perform pg_advisory_xact_lock(7203005);
  s := private.clean_path(p_source); t := private.clean_path(p_target);
  if s = t or p_status not in (301, 302) then raise exception 'redirect_loop' using errcode = 'PT400'; end if;
  if p_active then
    if private.live_path(s) then raise exception 'redirect_conflict' using errcode = 'PT409', detail = s; end if;
    if exists (select 1 from public.redirects where source = t and target = s and active and id is distinct from p_id) then raise exception 'redirect_loop' using errcode = 'PT400'; end if;
    select target into onward from public.redirects where source = t and active and id is distinct from p_id;
    if onward is null then select s into onward from public.redirects where target = s and active and id is distinct from p_id limit 1; end if;
    if onward is not null then raise exception 'redirect_chain' using errcode = 'PT409', detail = onward; end if;
    if not private.live_path(t) then raise exception 'redirect_target' using errcode = 'PT400', detail = t; end if;
  end if;
  if p_id is null then insert into public.redirects (source, target, status, active, created_by) values (s, t, p_status, p_active, (select auth.uid())) returning id into made;
  else update public.redirects set source = s, target = t, status = p_status, active = p_active, automatic = false where id = p_id returning id into made; end if;
  if made is null then raise exception 'not_found' using errcode = 'PT404'; end if;
  perform private.log('update', 'redirect', made, jsonb_build_object('title', s, 'to', t, 'status', p_status, 'active', p_active));
  return made;
exception when unique_violation then raise exception 'redirect_exists' using errcode = 'PT409';
end $$;
create or replace function public.redirect_delete(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare old public.redirects;
begin
  perform private.need('content.publish');
  delete from public.redirects where id = p_id returning * into old;
  if old.id is null then raise exception 'not_found' using errcode = 'PT404'; end if;
  perform private.log('delete', 'redirect', p_id, jsonb_build_object('title', old.source, 'to', old.target));
end $$;

-- ---------------------------------------------------------------- 6. media: checked on the server, private until used by something public
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'media_assets' and column_name = 'verified_at') then
    alter table public.media_assets add column verified_at timestamptz;
    update public.media_assets set verified_at = now();       -- files that were already here
  end if;
end $$;
-- Called only by the studio-api function, after it has read the file's first bytes.
create or replace function public.media_verified(p_id uuid, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
begin update public.media_assets set verified_at = case when p_ok then now() end, archived_at = case when p_ok then archived_at else now() end where id = p_id and source = 'storage'; end $$;
create or replace function private.media_is_public(file text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.media_assets m join public.media_references r on r.media_id = m.id and r.published where m.source = 'storage' and m.path = file and m.archived_at is null)
$$;

-- ---------------------------------------------------------------- 7. publishing
-- preparing -> published | failed;   failed -> preparing (same key, tried again)
create table if not exists private.publications (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.content_items (id) on delete cascade,
  version integer not null, key text not null check (char_length(key) between 8 and 100),
  actor uuid references auth.users (id) on delete set null,
  state text not null default 'preparing' check (state in ('preparing', 'published', 'failed')),
  files text[] not null default '{}', note text not null default '', redirects boolean not null default true,
  revision_id uuid, error text,
  started_at timestamptz not null default now(), finished_at timestamptz,
  unique (actor, key)
);
create index if not exists publications_item on private.publications (item_id, started_at desc);
create index if not exists publications_open on private.publications (started_at) where state = 'preparing';
-- pending -> approved -> published;   pending -> rejected;   approved -> revoked | expired;   any open one -> superseded when the draft changes
create table if not exists private.publication_requests (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.content_items (id) on delete cascade,
  version integer not null, fingerprint text not null,
  state text not null default 'pending' check (state in ('pending', 'approved', 'published', 'rejected', 'revoked', 'expired', 'superseded')),
  requested_by uuid references auth.users (id) on delete set null,
  connection_id uuid references private.ai_connections (id) on delete set null,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  decided_by uuid references auth.users (id) on delete set null, decided_at timestamptz, expires_at timestamptz, used_at timestamptz
);
create unique index if not exists publication_requests_open on private.publication_requests (item_id, version) where state in ('pending', 'approved');
create index if not exists publication_requests_by on private.publication_requests (requested_by);
create index if not exists publication_requests_decider on private.publication_requests (decided_by);
create index if not exists publication_requests_connection on private.publication_requests (connection_id);
create or replace function private.request_steps() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.item_id <> old.item_id or new.version <> old.version or new.fingerprint <> old.fingerprint then raise exception 'append_only' using errcode = 'PT403'; end if;
  if new.state <> old.state and not (case old.state when 'pending' then new.state in ('approved', 'rejected', 'superseded', 'published') when 'approved' then new.state in ('published', 'revoked', 'expired', 'superseded') else false end) then
    raise exception 'invalid_step' using errcode = 'PT409', detail = old.state || ' > ' || new.state;
  end if;
  return new;
end $$;
create or replace trigger request_steps before update on private.publication_requests for each row execute function private.request_steps();
-- Any change to a draft cancels what was asked or approved for the version before it.
create or replace function private.draft_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.version <> old.version then update private.publication_requests set state = 'superseded' where item_id = new.id and state in ('pending', 'approved') and version <> new.version; end if;
  return null;
end $$;
create or replace trigger draft_changed after update on public.content_items for each row execute function private.draft_changed();
create or replace function private.fingerprint(doc jsonb) returns text language sql immutable set search_path = '' as $$ select md5(doc::text) $$;

-- Same rules as before. New: a file must have been checked on the server. While files are being
-- staged, "not public yet" is expected and not an error.
create or replace function private.check_publish(of_kind text, doc jsonb, staging boolean) returns void language plpgsql stable security definer set search_path = '' as $$
declare result jsonb; bad uuid;
begin
  if of_kind not in ('global', 'section') and coalesce(trim(doc #>> '{title,ar}'), '') = '' then raise exception 'title_missing' using errcode = 'PT400'; end if;
  if of_kind in ('page', 'project', 'service', 'article') and coalesce(doc #>> '{slug,ar}', '') = '' then raise exception 'slug_missing' using errcode = 'PT400'; end if;
  if of_kind = 'page' and coalesce((doc ->> 'legal')::boolean, false) and not coalesce((doc ->> 'approved')::boolean, false) then raise exception 'legal_not_approved' using errcode = 'PT400'; end if;
  if of_kind = 'client' and not coalesce((doc ->> 'authorized')::boolean, false) then raise exception 'client_not_authorized' using errcode = 'PT400'; end if;
  if of_kind = 'testimonial' and not coalesce((doc ->> 'verified')::boolean, false) then raise exception 'testimonial_not_verified' using errcode = 'PT400'; end if;
  for result in select b from jsonb_array_elements(case when of_kind = 'project' and jsonb_typeof(doc -> 'results') = 'array' then doc -> 'results' else '[]'::jsonb end) b
    union all select b from jsonb_path_query(doc, '$.blocks[*] ? (@.type == "statistics").props.items[*]') b loop
    if coalesce(trim(result ->> 'evidence'), '') = '' then raise exception 'result_without_evidence' using errcode = 'PT400'; end if;
  end loop;
  select m.id into bad from public.media_assets m join private.ids_in(doc) i on i = m.id where m.source = 'storage' and m.verified_at is null limit 1;
  if bad is not null then raise exception 'media_not_checked' using errcode = 'PT400', detail = bad::text; end if;
  select m.id into bad from public.media_assets m join private.ids_in(doc) i on i = m.id
    where m.archived_at is not null or (m.source = 'storage' and m.public_path is null and not staging and private.config('media_delivery') = 'copy') limit 1;
  if bad is not null then raise exception 'media_not_public' using errcode = 'PT400', detail = bad::text; end if;
end $$;
create or replace function private.check_publish(of_kind text, doc jsonb) returns void language sql stable security definer set search_path = '' as $$ select private.check_publish(of_kind, doc, false) $$;

/* The only code that changes what visitors see. One transaction: check, freeze as a revision, copy to
   the public table, keep old addresses working, close the request. */
create or replace function private.publish_now(it public.content_items, why text, move boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare made uuid; files jsonb; was public.published_content; l text; old_path text; new_path text; moved jsonb := '[]'::jsonb;
begin
  if it.archived_at is not null then raise exception 'archived' using errcode = 'PT409'; end if;
  perform private.check_doc(it.kind, it.draft);
  perform private.check_publish(it.kind, it.draft, false);
  select * into was from public.published_content where item_id = it.id;
  made := private.add_revision(it, 'published', why);
  select coalesce(jsonb_object_agg(m.id, jsonb_build_object('source', m.source, 'path', coalesce(m.public_path, m.path), 'small', m.small_path, 'kind', m.kind,
    'w', m.width, 'h', m.height, 'alt', jsonb_build_object('ar', m.alt_ar, 'en', m.alt_en))), '{}'::jsonb)
    into files from public.media_assets m join private.ids_in(it.draft) i on i = m.id;
  insert into public.published_content as p (item_id, kind, key, slug_ar, slug_en, sort, featured_rank, data, revision_id, published_at)
  values (it.id, it.kind, it.key, nullif(it.draft #>> '{slug,ar}', ''), nullif(it.draft #>> '{slug,en}', ''), it.sort, it.featured_rank,
    private.public_doc(it.draft) || jsonb_build_object('media', files), made, clock_timestamp())
  on conflict (item_id) do update set slug_ar = excluded.slug_ar, slug_en = excluded.slug_en, sort = excluded.sort, featured_rank = excluded.featured_rank,
    data = excluded.data, revision_id = excluded.revision_id, published_at = excluded.published_at;
  update public.content_items set published_version = version, published_at = clock_timestamp(), review_version = null where id = it.id;
  delete from public.media_references where item_id = it.id and published;
  insert into public.media_references select it.id, m.id, true from public.media_assets m join private.ids_in(it.draft) i on i = m.id;
  update private.publication_requests set state = 'published', used_at = now() where item_id = it.id and version = it.version and state in ('pending', 'approved');
  -- A live page always wins over a redirect from the same address.
  perform pg_advisory_xact_lock(7203005);
  foreach l in array array['ar', 'en'] loop
    new_path := private.public_path(it.kind, it.key, it.draft, l);
    if new_path is null then continue; end if;
    delete from public.redirects where source = new_path;
    old_path := case when was.item_id is not null then private.public_path(was.kind, was.key, was.data, l) end;
    if move and old_path <> new_path and not private.live_path(old_path) then
      update public.redirects set target = new_path where target = old_path;
      insert into public.redirects (source, target, automatic, created_by) values (old_path, new_path, true, (select auth.uid())) on conflict (source) do update set target = excluded.target, status = 301, active = true;
      moved := moved || jsonb_build_object('from', old_path, 'to', new_path);
    end if;
  end loop;
  if it.kind = 'global' and it.key = 'motion' then update public.site_settings set motion = it.draft - 'title' where id and motion is distinct from it.draft - 'title'; end if;
  perform private.log('publish', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}', 'version', it.version, 'revision', made) || case when moved <> '[]'::jsonb then jsonb_build_object('moved', moved) else '{}'::jsonb end);
  return jsonb_build_object('revision', made, 'version', it.version, 'moved', moved, 'site', (select version from public.site_state));
end $$;

-- Kept for a studio that is still open in a browser while this is being rolled out.
create or replace function public.content_publish(p_item uuid, p_version integer, p_note text default '') returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_version is null then raise exception 'version_required' using errcode = 'PT400'; end if;
  return private.publish_now(private.take(p_item, p_version, 'publish'), p_note, true);
end $$;

-- Step 1: everything is checked before a single file is touched. Returns the files to copy, if any.
create or replace function public.publish_begin(p_item uuid, p_version integer, p_key text, p_note text default '', p_redirects boolean default true) returns jsonb language plpgsql security definer set search_path = '' as $$
declare it public.content_items; p private.publications; wanted text[]; l text; moves jsonb := '[]'::jsonb; was public.published_content;
begin
  if p_version is null then raise exception 'version_required' using errcode = 'PT400'; end if;
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text || p_key, 0));
  select * into p from private.publications where actor = (select auth.uid()) and key = p_key;
  if p.id is not null and (p.item_id <> p_item or p.version <> p_version) then raise exception 'key_reused' using errcode = 'PT409'; end if;
  if p.state = 'published' then return jsonb_build_object('id', p.id, 'state', p.state, 'files', '[]'::jsonb, 'revision', p.revision_id, 'version', p.version); end if;
  it := private.take(p_item, p_version, 'publish');
  if it.archived_at is not null then raise exception 'archived' using errcode = 'PT409'; end if;
  perform private.check_doc(it.kind, it.draft);
  perform private.check_publish(it.kind, it.draft, true);
  select coalesce(array_agg(m.path), '{}') into wanted from public.media_assets m join private.ids_in(it.draft) i on i = m.id
    where m.source = 'storage' and m.public_path is null and private.config('media_delivery') = 'copy';
  if p.id is null then
    insert into private.publications (item_id, version, key, actor, files, note, redirects) values (p_item, p_version, p_key, (select auth.uid()), wanted, left(coalesce(p_note, ''), 300), p_redirects) returning * into p;
  else update private.publications set state = 'preparing', files = wanted, error = null, started_at = now(), finished_at = null where id = p.id returning * into p; end if;
  select * into was from public.published_content where item_id = p_item;
  if was.item_id is not null then
    foreach l in array array['ar', 'en'] loop
      if private.public_path(it.kind, it.key, was.data, l) <> private.public_path(it.kind, it.key, it.draft, l) then
        moves := moves || jsonb_build_object('from', private.public_path(it.kind, it.key, was.data, l), 'to', private.public_path(it.kind, it.key, it.draft, l));
      end if;
    end loop;
  end if;
  return jsonb_build_object('id', p.id, 'state', p.state, 'version', p.version, 'files', to_jsonb(p.files), 'moves', moves,
    'unpublished_links', coalesce((select jsonb_agg(c.draft #>> '{title,ar}') from public.content_items c join private.ids_in(it.draft) i on i = c.id where c.published_version is null and c.id <> it.id), '[]'::jsonb));
end $$;
-- Step 2: permission, version and content are checked again under a lock, then everything changes at once.
create or replace function public.publish_commit(p_id uuid, p_note text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p private.publications; it public.content_items; out jsonb; missing text;
begin
  select * into p from private.publications where id = p_id and actor = (select auth.uid()) for update;
  if p.id is null then raise exception 'not_found' using errcode = 'PT404'; end if;
  if p.state = 'published' then return jsonb_build_object('revision', p.revision_id, 'version', p.version, 'moved', '[]'::jsonb, 'repeated', true); end if;
  if p.state <> 'preparing' then raise exception 'publication_closed' using errcode = 'PT409'; end if;
  it := private.take(p.item_id, p.version, 'publish');
  select f into missing from unnest(p.files) f where not exists (select 1 from storage.objects o where o.bucket_id = 'media-public' and o.name = f) limit 1;
  if missing is not null then raise exception 'media_not_public' using errcode = 'PT400', detail = missing; end if;
  update public.media_assets set public_path = path where source = 'storage' and path = any (p.files);
  out := private.publish_now(it, coalesce(left(p_note, 300), p.note), p.redirects);
  update private.publications set state = 'published', revision_id = (out ->> 'revision')::uuid, finished_at = now() where id = p_id;
  return out;
end $$;
-- When step 2 did not happen: returns the copies to take away again. Nothing published ever used them.
create or replace function public.publish_abort(p_id uuid, p_error text default '') returns text[] language plpgsql security definer set search_path = '' as $$
declare p private.publications;
begin
  perform private.need_direct();
  update private.publications set state = 'failed', error = left(coalesce(p_error, ''), 80), finished_at = now() where id = p_id and actor = (select auth.uid()) and state = 'preparing' returning * into p;
  if p.id is null then return '{}'; end if;
  perform private.log('publish_failed', (select kind from public.content_items where id = p.item_id), p.item_id, jsonb_build_object('version', p.version, 'reason', p.error));
  return coalesce((select array_agg(f) from unnest(p.files) f join public.media_assets m on m.path = f and m.public_path is null), '{}');
end $$;
-- Public copies that nothing public uses any more (after unpublishing), and uploads that never became a file in the library.
create or replace function public.media_leftovers() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_direct();
  if not (private.can('content.publish') or private.can('media.delete')) then raise exception 'not_allowed' using errcode = 'PT403'; end if;
  update private.publications set state = 'failed', error = 'abandoned', finished_at = now() where state = 'preparing' and started_at < now() - interval '30 minutes';
  update public.media_assets m set public_path = null where m.source = 'storage' and m.public_path is not null and not exists (select 1 from public.media_references r where r.media_id = m.id and r.published);
  return jsonb_build_object(
    'media-public', coalesce((select jsonb_agg(o.name) from storage.objects o where o.bucket_id = 'media-public' and private.is_leftover(o.bucket_id, o.name)), '[]'::jsonb),
    'media-private', coalesce((select jsonb_agg(o.name) from storage.objects o where o.bucket_id = 'media-private' and private.is_leftover(o.bucket_id, o.name)), '[]'::jsonb));
end $$;
create or replace function private.is_leftover(bucket text, file text) returns boolean language sql stable security definer set search_path = '' as $$
  select case bucket
    when 'media-public' then not exists (select 1 from public.media_assets m where m.public_path = file)
      and not exists (select 1 from private.publications p where p.state = 'preparing' and file = any (p.files) and p.actor is distinct from (select auth.uid()))
    when 'media-private' then not exists (select 1 from public.media_assets m where m.path = file)
      and exists (select 1 from storage.objects o where o.bucket_id = bucket and o.name = file and o.created_at < now() - interval '1 day')
    else false end
$$;
create or replace function private.may_stage(file text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.direct() and exists (select 1 from private.publications p where p.actor = (select auth.uid()) and p.state = 'preparing' and file = any (p.files))
$$;

-- An editor or an assistant asks; the exact version and its content are remembered.
create or replace function private.ask(it public.content_items, why text) returns uuid language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  update private.publication_requests set state = 'expired' where item_id = it.id and state = 'approved' and expires_at <= now();
  select id into made from private.publication_requests where item_id = it.id and version = it.version and state in ('pending', 'approved');
  if made is null then
    insert into private.publication_requests (item_id, version, fingerprint, requested_by, connection_id, note)
    values (it.id, it.version, private.fingerprint(it.draft), (select auth.uid()), (select c.id from private.connection() c), left(coalesce(why, ''), 300)) returning id into made;
    update public.content_items set review_version = it.version where id = it.id;
    perform private.log('request_publish', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}', 'version', it.version, 'request', made));
  end if;
  return made;
end $$;
create or replace function public.content_request_publish(p_item uuid, p_version integer) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.ask(private.take(p_item, p_version, 'write'), ''); end $$;
create or replace function public.requests_list() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_direct(); perform private.need('content.read');
  update private.publication_requests set state = 'expired' where state = 'approved' and expires_at <= now();
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'item_id', r.item_id, 'kind', i.kind, 'title', i.draft -> 'title', 'version', r.version, 'state', r.state, 'note', r.note, 'created_at', r.created_at, 'requested_by', r.requested_by,
    'client', c.client_name, 'decided_by', r.decided_by, 'decided_at', r.decided_at, 'expires_at', r.expires_at) order by r.state = 'pending' desc, r.created_at desc)
    from (select * from private.publication_requests order by state = 'pending' desc, created_at desc limit 50) r join public.content_items i on i.id = r.item_id left join private.ai_connections c on c.id = r.connection_id), '[]'::jsonb);
end $$;
/* approve: 15 minutes, once, for exactly this version. Only a person in the studio who may publish it. */
create or replace function public.request_decide(p_id uuid, p_decision text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r private.publication_requests; it public.content_items;
begin
  perform private.need_direct();
  select * into r from private.publication_requests where id = p_id for update;
  if r.id is null then raise exception 'not_found' using errcode = 'PT404'; end if;
  it := private.take(r.item_id, null, 'publish');
  if p_decision = 'approve' then
    if r.state <> 'pending' or it.version <> r.version or private.fingerprint(it.draft) <> r.fingerprint then raise exception 'conflict' using errcode = 'PT409', detail = it.version::text; end if;
    perform private.check_doc(it.kind, it.draft); perform private.check_publish(it.kind, it.draft, true);
    update private.publication_requests set state = 'approved', decided_by = (select auth.uid()), decided_at = now(), expires_at = now() + interval '15 minutes' where id = p_id returning * into r;
  elsif p_decision in ('reject', 'revoke') then
    update private.publication_requests set state = case p_decision when 'reject' then 'rejected' else 'revoked' end, decided_by = (select auth.uid()), decided_at = now() where id = p_id returning * into r;
    update public.content_items set review_version = null where id = r.item_id and review_version = r.version;
  else raise exception 'invalid_step' using errcode = 'PT400'; end if;
  perform private.log('request_' || p_decision, it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}', 'version', r.version, 'request', r.id));
  return jsonb_build_object('state', r.state, 'expires_at', r.expires_at);
end $$;

-- Motion settings as a draft like everything else, so an assistant's change needs approval too.
insert into public.content_items (id, kind, key, draft, sort) select 'c0000000-0000-4000-8000-000000000093', 'global', 'motion', jsonb_build_object('title', jsonb_build_object('ar', 'الحركة', 'en', 'Motion')) || coalesce(motion, '{}'::jsonb), 3 from public.site_settings on conflict do nothing;
create or replace function private.motion_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.motion is distinct from old.motion then
    update public.content_items set draft = jsonb_build_object('title', draft -> 'title') || coalesce(new.motion, '{}'::jsonb), version = version + 1, updated_by = (select auth.uid()), updated_at = now()
      where kind = 'global' and key = 'motion' and draft - 'title' is distinct from coalesce(new.motion, '{}'::jsonb);
  end if;
  return null;
end $$;
create or replace trigger motion_changed after update of motion on public.site_settings for each row execute function private.motion_changed();

-- ---------------------------------------------------------------- 8. private previews
create table if not exists private.previews (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  item_id uuid not null references public.content_items (id) on delete cascade,
  version integer not null, data jsonb not null, media jsonb not null default '{}'::jsonb check (char_length(media::text) <= 200000),
  created_by uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(), expires_at timestamptz not null, revoked_at timestamptz
);
create index if not exists previews_item on private.previews (item_id, created_at desc);
create index if not exists previews_created_by on private.previews (created_by);
-- p_media: short-lived links to private files, used by the server only and never sent to the browser.
create or replace function public.preview_create(p_item uuid, p_version integer, p_minutes integer default 60, p_media jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare it public.content_items; token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); made private.previews;
begin
  if not private.can('content.read') then raise exception 'not_allowed' using errcode = 'PT403'; end if;
  select * into it from public.content_items where id = p_item;
  if it.id is null or not private.scope_reads(it.kind) then raise exception 'not_found' using errcode = 'PT404'; end if;
  if it.version <> p_version then raise exception 'conflict' using errcode = 'PT409', detail = it.version::text; end if;
  if (select count(*) from private.previews where created_by = (select auth.uid()) and created_at > now() - interval '1 hour') >= 60 then raise exception 'wait' using errcode = 'PT429'; end if;
  delete from private.previews where expires_at < now() - interval '7 days';
  insert into private.previews (token_hash, item_id, version, data, media, created_by, expires_at)
  values (encode(sha256(token::bytea), 'hex'), it.id, it.version, private.public_doc(it.draft), coalesce(p_media, '{}'::jsonb), (select auth.uid()), now() + make_interval(mins => least(greatest(coalesce(p_minutes, 60), 5), 1440))) returning * into made;
  perform private.log('preview', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}', 'version', it.version));
  return jsonb_build_object('id', made.id, 'token', token, 'expires_at', made.expires_at, 'version', made.version);
end $$;
create or replace function public.preview_open(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p private.previews; it public.content_items;
begin
  select * into p from private.previews where token_hash = encode(sha256(coalesce(p_token, '')::bytea), 'hex');
  if p.id is null then raise exception 'not_found' using errcode = 'PT404'; end if;
  -- It also ends when the person who made it loses their access.
  if p.revoked_at is not null or p.expires_at <= now() or not exists (select 1 from private.user_roles r where r.user_id = p.created_by) then raise exception 'preview_ended' using errcode = 'PT410'; end if;
  select * into it from public.content_items where id = p.item_id;
  return jsonb_build_object('item_id', it.id, 'kind', it.kind, 'key', it.key, 'sort', it.sort, 'featured_rank', it.featured_rank, 'version', p.version, 'current', it.version = p.version, 'data', p.data, 'links', p.media, 'expires_at', p.expires_at,
    'media', coalesce((select jsonb_object_agg(m.id, jsonb_build_object('source', m.source, 'path', m.path, 'small', m.small_path, 'kind', m.kind, 'w', m.width, 'h', m.height, 'alt', jsonb_build_object('ar', m.alt_ar, 'en', m.alt_en)))
      from public.media_assets m join private.ids_in(p.data) i on i = m.id), '{}'::jsonb));
end $$;
create or replace function public.preview_revoke(p_item uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; k text;
begin
  perform private.need_direct();
  select kind into k from public.content_items where id = p_item;
  update private.previews set revoked_at = now() where item_id = p_item and revoked_at is null and expires_at > now() and (created_by = (select auth.uid()) or private.can(private.area(k) || '.publish'));
  get diagnostics n = row_count;
  if n > 0 then perform private.log('preview_revoke', k, p_item, jsonb_build_object('count', n)); end if;
  return n;
end $$;

-- ---------------------------------------------------------------- 9. connecting, using and revoking an assistant
create or replace function public.ai_status() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_direct();
  return jsonb_build_object('endpoint', private.config('mcp_resource'), 'hosts', to_jsonb(string_to_array(private.config('mcp_hosts'), ',')), 'all', private.can('users.manage'), 'connections', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'client_id', c.client_id, 'client', c.client_name, 'host', c.client_host, 'user_id', c.user_id, 'mine', c.user_id = (select auth.uid()), 'scopes', c.scopes,
    'created_at', c.created_at, 'last_used_at', c.last_used_at, 'expires_at', c.expires_at, 'revoked_at', c.revoked_at) order by c.revoked_at is null desc, c.created_at desc)
    from private.ai_connections c where c.user_id = (select auth.uid()) or private.can('users.manage')), '[]'::jsonb));
end $$;
/* Called from the consent screen, before Supabase is told that the person agreed. */
create or replace function public.ai_connect(p_client_id text, p_client_name text, p_client_host text, p_scopes text[], p_days integer default 90) returns uuid language plpgsql security definer set search_path = '' as $$
declare made uuid; s text; needs text;
begin
  perform private.need_direct(); perform private.need('content.read');
  if private.config('mcp_resource') = '' then raise exception 'ai_off' using errcode = 'PT409'; end if;
  if not coalesce(p_client_host, '') = any (string_to_array(private.config('mcp_hosts'), ',')) then raise exception 'client_not_allowed' using errcode = 'PT403'; end if;
  if coalesce(cardinality(p_scopes), 0) = 0 then raise exception 'scope_not_allowed' using errcode = 'PT400'; end if;
  foreach s in array p_scopes loop
    needs := case s when 'content:read' then 'content.read' when 'design:read' then 'content.read' when 'media:read' then 'content.read' when 'seo:read' then 'content.read'
      when 'content:draft' then 'content.write' when 'seo:draft' then 'content.write' when 'design:draft' then 'design.write' when 'publish:request' then 'content.write' when 'publish:approve' then 'content.publish' end;
    if needs is null or not private.can(needs) then raise exception 'scope_not_allowed' using errcode = 'PT403', detail = s; end if;
  end loop;
  update private.ai_connections set revoked_at = now(), revoked_by = (select auth.uid()) where user_id = (select auth.uid()) and client_id = p_client_id and revoked_at is null;
  insert into private.ai_connections (user_id, client_id, client_name, client_host, scopes, expires_at)
  values ((select auth.uid()), p_client_id, left(regexp_replace(coalesce(p_client_name, ''), '[[:cntrl:]<>]', '', 'g'), 120), left(coalesce(p_client_host, ''), 200), (select array_agg(distinct x order by x) from unnest(p_scopes) x), now() + make_interval(days => least(greatest(coalesce(p_days, 90), 1), 365))) returning id into made;
  perform private.log('connect', 'connection', made, jsonb_build_object('title', p_client_name, 'scopes', p_scopes));
  return made;
end $$;
create or replace function public.ai_revoke(p_id uuid default null) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform private.need_direct();
  update private.ai_connections set revoked_at = now(), revoked_by = (select auth.uid()) where revoked_at is null
    and case when p_id is null then user_id = (select auth.uid()) else id = p_id and (user_id = (select auth.uid()) or private.can('users.manage')) end;
  get diagnostics n = row_count;
  if n > 0 then perform private.log('disconnect', 'connection', p_id, jsonb_build_object('count', n)); end if;
  return n;
end $$;
create or replace function public.ai_history(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_direct();
  if not exists (select 1 from private.ai_connections where id = p_id and (user_id = (select auth.uid()) or private.can('users.manage'))) then raise exception 'not_found' using errcode = 'PT404'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at', at, 'action', action, 'kind', kind, 'item_id', item_id, 'detail', detail) order by at desc) from (select * from public.audit_events where connection_id = p_id order by at desc limit 100) e), '[]'::jsonb);
end $$;
-- The first thing the MCP server does for every call: is this connection alive, and is it calling too often?
create or replace function public.connector_begin(p_tool text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c private.ai_connections := private.connection(); n integer;
begin
  if c.id is null or private.my_role() is null then raise exception 'not_connected' using errcode = 'PT401'; end if;
  insert into private.ai_calls as a (connection_id, minute, calls) values (c.id, date_trunc('minute', now()), 1) on conflict (connection_id, minute) do update set calls = a.calls + 1 returning calls into n;
  if n = 1 then delete from private.ai_calls where connection_id = c.id and minute < now() - interval '1 hour'; end if;
  update private.ai_connections set last_used_at = now() where id = c.id;
  return jsonb_build_object('connection', c.id, 'client', c.client_name, 'scopes', to_jsonb(c.scopes), 'role', private.my_role(), 'limited', n > 120);
end $$;
/* Every change an assistant makes. One transaction: limit, repeat check, the change itself, the record. */
create or replace function public.connector_write(p_key text, p_tool text, p_args jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c private.ai_connections := private.connection(); done private.ai_operations; out jsonb; it public.content_items; r private.publication_requests;
  item uuid := nullif(p_args ->> 'item', '')::uuid; ver integer := (p_args ->> 'version')::integer; doc jsonb := p_args -> 'doc'; hash text := md5(p_tool || p_args::text);
begin
  if c.id is null or private.my_role() is null then raise exception 'not_connected' using errcode = 'PT401'; end if;
  if p_tool !~ '^[a-z_]{3,40}$' or coalesce(char_length(p_key), 0) not between 8 and 100 then raise exception 'invalid_key' using errcode = 'PT400'; end if;
  perform pg_advisory_xact_lock(hashtextextended(c.id::text, 0));                                  -- one change at a time per connection
  select * into done from private.ai_operations where connection_id = c.id and key = p_key;
  if done.key is not null then
    if done.request_hash <> hash then raise exception 'key_reused' using errcode = 'PT409'; end if;
    return done.result || '{"repeated": true}'::jsonb;
  end if;
  if (select count(*) from private.ai_operations where connection_id = c.id and at > now() - interval '1 minute') >= 30
  or (select count(*) from private.ai_operations where connection_id = c.id and at > now() - interval '1 day') >= 500 then raise exception 'wait' using errcode = 'PT429'; end if;
  perform set_config('miqnaas.tool', p_tool, true);
  if p_args ->> 'action' <> 'create' then
    if ver is null then raise exception 'version_required' using errcode = 'PT400'; end if;
    select * into it from public.content_items where id = item for update;
    if it.id is null or not private.scope_reads(it.kind) then raise exception 'not_found' using errcode = 'PT404'; end if;
    if it.version <> ver then raise exception 'conflict' using errcode = 'PT409', detail = it.version::text; end if;
  end if;
  -- Confirmations that only a person can give, whichever way the call arrives.
  if p_args ->> 'action' in ('create', 'save') and exists (select 1 from unnest(array['approved', 'authorized', 'verified']) f where coalesce(doc -> f, 'false') = 'true' and coalesce(it.draft -> f, 'false') <> 'true')
  or p_args ->> 'action' in ('create', 'save') and coalesce(it.kind, p_args ->> 'kind') = 'project' and coalesce(doc -> 'concept', 'true') = 'false' and coalesce(it.draft -> 'concept', 'true') <> 'false' then
    raise exception 'person_only' using errcode = 'PT403', detail = 'approval';
  end if;
  case p_args ->> 'action'
    when 'create' then
      if coalesce(p_args ->> 'kind', '') not in ('page', 'project', 'service', 'article') then raise exception 'wrong_kind' using errcode = 'PT400'; end if;
      if not 'content:draft' = any (c.scopes) then raise exception 'scope_missing' using errcode = 'PT403', detail = 'content:draft'; end if;
      out := public.content_create(p_args ->> 'kind', p_args ->> 'key', doc);
    when 'save' then
      -- A connection that may only touch search details cannot change anything else with them.
      if private.area(it.kind) = 'content' and not 'content:draft' = any (c.scopes) and (it.draft - 'seo') is distinct from (doc - 'seo') then raise exception 'scope_missing' using errcode = 'PT403', detail = 'content:draft'; end if;
      out := public.content_save(item, ver, doc);
    when 'restore' then out := public.content_restore(item, (p_args ->> 'revision')::uuid, ver) - 'doc';
    when 'request_publish' then
      if not 'publish:request' = any (c.scopes) then raise exception 'scope_missing' using errcode = 'PT403', detail = 'publish:request'; end if;
      perform private.need(private.area(it.kind) || '.write');
      perform private.check_doc(it.kind, it.draft); perform private.check_publish(it.kind, it.draft, true);
      out := jsonb_build_object('request', private.ask(it, p_args ->> 'note'), 'version', it.version);
    when 'publish' then
      if not 'publish:approve' = any (c.scopes) then raise exception 'scope_missing' using errcode = 'PT403', detail = 'publish:approve'; end if;
      if not exists (select 1 from private.role_permissions p where p.role = private.my_role() and p.permission = private.area(it.kind) || '.publish') then raise exception 'not_allowed' using errcode = 'PT403', detail = 'publish'; end if;
      select * into r from private.publication_requests where id = (p_args ->> 'request')::uuid and item_id = item for update;
      if r.id is null or r.connection_id is distinct from c.id or r.version <> ver or r.fingerprint <> private.fingerprint(it.draft) then raise exception 'approval_missing' using errcode = 'PT403'; end if;
      if r.state = 'approved' and r.expires_at <= now() then raise exception 'approval_expired' using errcode = 'PT403'; end if;
      if r.state <> 'approved' then raise exception 'approval_missing' using errcode = 'PT403', detail = r.state; end if;
      -- The approval is only as good as the person behind it is now.
      if not exists (select 1 from private.user_roles u join private.role_permissions p on p.role = u.role and p.permission = private.area(it.kind) || '.publish' where u.user_id = r.decided_by) then raise exception 'approval_missing' using errcode = 'PT403'; end if;
      out := private.publish_now(it, 'AI: ' || c.client_name, true);
    else raise exception 'invalid_step' using errcode = 'PT400';
  end case;
  insert into private.ai_operations (connection_id, key, tool, request_hash, result) values (c.id, p_key, p_tool, hash, out);
  perform private.log('ai_' || p_tool, coalesce(it.kind, p_args ->> 'kind'), coalesce(item, (out ->> 'id')::uuid), jsonb_strip_nulls(jsonb_build_object('title', coalesce(doc, it.draft) #>> '{title,ar}', 'version', out -> 'version')));
  return out;
end $$;
/* Supabase runs this when it issues a token (Authentication > Hooks > Customize Access Token). A token for an
   outside application is made out to the MCP server and to nothing else. Other sign-ins are untouched. */
create or replace function public.access_token_hook(event jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare resource text;
begin
  if coalesce(event #>> '{claims,client_id}', event ->> 'client_id', '') = '' then return event; end if;
  resource := private.config('mcp_resource');
  return case when coalesce(resource, '') = '' then event else jsonb_set(event, '{claims,aud}', to_jsonb(resource)) end;
end $$;

-- ---------------------------------------------------------------- 10. requests from one address, and health
create table if not exists private.enquiry_sources (source text not null, at timestamptz not null default now());
create index if not exists enquiry_sources_recent on private.enquiry_sources (source, at desc);
-- One visitor cannot use up the hourly allowance of everyone else. Only a salted hash is kept, for a day.
create or replace function private.limit_source() returns trigger language plpgsql security definer set search_path = '' as $$
declare address text := coalesce(private.header('cf-connecting-ip'), split_part(private.header('x-forwarded-for'), ',', 1)); hashed text;
begin
  if coalesce(address, '') = '' then return new; end if;
  hashed := encode(sha256((private.config('ip_salt') || address)::bytea), 'hex');
  delete from private.enquiry_sources where at < now() - interval '1 day';
  if (select count(*) from private.enquiry_sources where source = hashed and at > now() - interval '1 hour') >= 15 then raise exception 'too_many_messages' using errcode = 'PT429'; end if;
  insert into private.enquiry_sources (source) values (hashed);
  return new;
end $$;
create or replace trigger limit_source before insert on public.messages for each row execute function private.limit_source();
-- 6-alerts.sql named the production address. Each environment now wakes only its own email function.
create or replace function private.alerts_kick() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.lead_alerts where state = 'pending' and next_at <= now()) then
    perform net.http_post(url := private.config('project_url') || '/functions/v1/lead-alert', body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-token', private.alert_token()), timeout_milliseconds := 30000);
  end if;
end $$;
-- Alerts that were never set up start in the private form: the email says that a request arrived, not who sent it.
update private.alert_settings set details = false where not enabled and recipients = '{}' and version = 1;

create or replace function public.system_health() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_direct(); perform private.need('audit.read');
  return jsonb_build_object('at', now(), 'site_version', (select version from public.site_state), 'site_changed_at', (select changed_at from public.site_state),
    'media_delivery', private.config('media_delivery'), 'mcp', private.config('mcp_resource') <> '',
    'alerts_failed', (select count(*) from private.lead_alerts where state = 'failed'), 'alerts_waiting', (select count(*) from private.lead_alerts where state = 'pending' and attempts > 0),
    'alerts_oldest', (select min(created_at) from private.lead_alerts where state = 'pending'),
    'publish_failed', (select count(*) from private.publications where state = 'failed' and started_at > now() - interval '7 days'), 'publish_stuck', (select count(*) from private.publications where state = 'preparing' and started_at < now() - interval '30 minutes'),
    'requests_pending', (select count(*) from private.publication_requests where state = 'pending'), 'media_unchecked', (select count(*) from public.media_assets where source = 'storage' and verified_at is null and archived_at is null),
    'connections', (select count(*) from private.ai_connections where revoked_at is null and expires_at > now()), 'ai_changes_today', (select count(*) from private.ai_operations where at > now() - interval '1 day'),
    'leads_today', (select count(*) from public.messages where created_at > now() - interval '1 day'));
end $$;

-- ---------------------------------------------------------------- 11. who may read what
do $$ declare t text; begin
  foreach t in array array['platform_config', 'ai_connections', 'ai_calls', 'ai_operations', 'publications', 'publication_requests', 'previews', 'enquiry_sources'] loop
    execute format('alter table private.%I enable row level security', t); execute format('revoke all on private.%I from public, anon, authenticated', t);
  end loop;
  foreach t in array array['site_state', 'redirects'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t); execute format('grant select on public.%I to anon, authenticated', t);
    execute format('drop policy if exists "studio read" on public.%I', t);
  end loop;
end $$;
create policy "studio read" on public.site_state for select to anon, authenticated using (true);
create policy "studio read" on public.redirects for select to anon, authenticated using (active or (select private.can('content.read')));
-- An assistant sees only the kinds its scopes name, and never the team, the log or requests.
drop policy if exists "studio read" on public.content_items; create policy "studio read" on public.content_items for select to authenticated using ((select private.can('content.read')) and ((select private.direct()) or private.scope_reads(kind)));
drop policy if exists "studio read" on public.content_revisions; create policy "studio read" on public.content_revisions for select to authenticated using ((select private.can('content.read')) and ((select private.direct()) or exists (select 1 from public.content_items i where i.id = item_id)));
drop policy if exists "studio read" on public.content_localizations; create policy "studio read" on public.content_localizations for select to authenticated using ((select private.can('content.read')) and ((select private.direct()) or private.scope_reads(kind)));
drop policy if exists "studio read" on public.media_assets; create policy "studio read" on public.media_assets for select to authenticated using ((select private.can('content.read')) and (select private.scope_reads('media')));
drop policy if exists "studio read" on public.profiles; create policy "studio read" on public.profiles for select to authenticated using ((select private.direct()) and (select private.my_role()) is not null);
drop policy if exists "own profile add" on public.profiles; create policy "own profile add" on public.profiles for insert to authenticated with check (user_id = (select auth.uid()) and (select private.direct()) and (select private.my_role()) is not null);
drop policy if exists "own profile change" on public.profiles; create policy "own profile change" on public.profiles for update to authenticated using (user_id = (select auth.uid()) and (select private.direct())) with check (user_id = (select auth.uid()));
-- The older admin policies on requests repeat the newer role policies.
drop policy if exists "admins read" on public.messages; drop policy if exists "admins update" on public.messages;

drop policy if exists "studio media read" on storage.objects; create policy "studio media read" on storage.objects for select to authenticated using (bucket_id in ('media-private', 'media-public') and (select private.can('content.read')) and (select private.scope_reads('media')));
drop policy if exists "published media read" on storage.objects; create policy "published media read" on storage.objects for select to anon using (bucket_id = 'media-private' and private.media_is_public(name));
-- A public copy can be made only for a publication that has just passed every check, by the person publishing.
drop policy if exists "studio media publish" on storage.objects; create policy "studio media publish" on storage.objects for insert to authenticated with check (bucket_id = 'media-public' and private.may_stage(name));
drop policy if exists "studio media remove" on storage.objects; create policy "studio media remove" on storage.objects for delete to authenticated using (bucket_id in ('media-private', 'media-public') and (select private.direct()) and ((select private.can('media.delete')) or (bucket_id = 'media-public' and (select private.can('content.publish')) and private.is_leftover(bucket_id, name))));

create or replace function public.team_list() returns table (user_id uuid, name text, sales boolean) language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_direct();
  return query select r.user_id, coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1)::text), exists (select 1 from private.role_permissions x where x.role = r.role and x.permission = 'leads.read')
    from private.user_roles r join auth.users u on u.id = r.user_id left join public.profiles p on p.user_id = r.user_id;
end $$;
drop function if exists public.users_list();
create function public.users_list() returns table (user_id uuid, email text, display_name text, role text, last_sign_in_at timestamptz, mfa boolean, invited boolean, suspended boolean) language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('users.manage');
  return query select u.id, u.email::text, coalesce(p.display_name, ''), r.role, u.last_sign_in_at, exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified'), u.invited_at is not null and u.last_sign_in_at is null, coalesce(u.banned_until > now(), false)
    from auth.users u left join private.user_roles r on r.user_id = u.id left join public.profiles p on p.user_id = u.id order by r.role nulls last, u.email;
end $$;
-- Making a file public on its own is no longer possible; publish_commit() does it.
create or replace function public.media_mark_public(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin raise exception 'publish_instead' using errcode = 'PT409'; end $$;

create index if not exists user_roles_granted_by on private.user_roles (granted_by);
create index if not exists content_items_created_by on public.content_items (created_by); create index if not exists content_items_updated_by on public.content_items (updated_by);
create index if not exists content_revisions_actor on public.content_revisions (actor); create index if not exists lead_notes_author on public.lead_notes (author);
create index if not exists media_assets_created_by on public.media_assets (created_by); create index if not exists published_content_revision on public.published_content (revision_id);

-- ---------------------------------------------------------------- 12. who may call what
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' or (n.nspname = 'public' and p.proname in ('site_snapshot', 'redirect_save', 'redirect_delete', 'media_verified', 'publish_begin', 'publish_commit', 'publish_abort', 'media_leftovers', 'requests_list', 'request_decide', 'preview_create', 'preview_open', 'preview_revoke',
      'ai_status', 'ai_connect', 'ai_revoke', 'ai_history', 'connector_begin', 'connector_write', 'access_token_hook', 'system_health', 'my_access', 'content_publish', 'content_request_publish', 'team_list', 'users_list', 'media_mark_public')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant usage on schema private to anon;
grant execute on function private.my_role(), private.can(text), private.is_admin(), private.direct(), private.scope_reads(text), private.may_stage(text), private.is_leftover(text, text) to authenticated;
grant execute on function private.media_is_public(text), private.can(text) to anon;
grant execute on function public.site_snapshot(), public.preview_open(text) to anon, authenticated;
grant execute on function public.redirect_save(uuid, text, text, integer, boolean), public.redirect_delete(uuid), public.publish_begin(uuid, integer, text, text, boolean), public.publish_commit(uuid, text), public.publish_abort(uuid, text), public.media_leftovers(), public.requests_list(), public.request_decide(uuid, text),
  public.preview_create(uuid, integer, integer, jsonb), public.preview_revoke(uuid), public.ai_status(), public.ai_connect(text, text, text, text[], integer), public.ai_revoke(uuid), public.ai_history(uuid), public.connector_begin(text), public.connector_write(text, text, jsonb),
  public.system_health(), public.my_access(), public.content_publish(uuid, integer, text), public.content_request_publish(uuid, integer), public.team_list(), public.users_list(), public.media_mark_public(uuid) to authenticated;
grant execute on function public.media_verified(uuid, boolean) to service_role;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema public, private to supabase_auth_admin; grant execute on function public.access_token_hook(jsonb), private.config(text) to supabase_auth_admin;
  end if;
end $$;
