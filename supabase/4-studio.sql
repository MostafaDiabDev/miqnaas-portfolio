-- Miqnaas Studio: roles, content, revisions, media, leads, audit.
-- Additive. Run after 1-setup.sql and 3-brief-and-settings.sql. Safe to run again.
-- Nothing is dropped, and existing messages, settings, admins and audio are kept.
--
-- Rules of the design:
--   * the browser never writes content tables directly: it calls the functions below
--   * drafts live in content_items, which visitors cannot read at all
--   * publishing copies one validated version to published_content, the only public content table
--   * content_revisions is append-only

-- ---------------------------------------------------------------- 1. roles
create table if not exists private.role_permissions (
  role text not null check (role in ('owner', 'administrator', 'publisher', 'editor', 'sales', 'viewer')),
  permission text not null,
  primary key (role, permission)
);
insert into private.role_permissions (role, permission)
select r, p from (values
  ('owner', array['content.read','content.write','content.publish','design.write','design.publish','media.write','media.delete','leads.read','leads.write','leads.export','settings.write','audit.read','users.manage']),
  ('administrator', array['content.read','content.write','content.publish','design.write','design.publish','media.write','media.delete','leads.read','leads.write','leads.export','settings.write','audit.read']),
  ('publisher', array['content.read','content.write','content.publish','design.write','design.publish','media.write','audit.read']),
  ('editor', array['content.read','content.write','media.write']),
  ('sales', array['leads.read','leads.write','leads.export']),
  ('viewer', array['content.read'])
) as t(r, ps), unnest(ps) as p
on conflict do nothing;

create table if not exists private.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'administrator', 'publisher', 'editor', 'sales', 'viewer')),
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now()
);
-- Everyone who could open the old dashboard keeps full access.
insert into private.user_roles (user_id, role) select user_id, 'owner' from private.admins on conflict do nothing;

create or replace function private.adopt_admin() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.user_roles (user_id, role) values (new.user_id, 'owner') on conflict do nothing;
  return new;
end $$;
create or replace trigger adopt_admin after insert on private.admins for each row execute function private.adopt_admin();

alter table private.role_permissions enable row level security;
alter table private.user_roles enable row level security;
alter table private.admins enable row level security;
revoke all on private.role_permissions, private.user_roles, private.admins from anon, authenticated;

-- The role of the caller. An account with a verified second factor must have used it.
create or replace function private.my_role() returns text language sql stable security definer set search_path = '' as $$
  select r.role from private.user_roles r
  where r.user_id = (select auth.uid())
    and (coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = r.user_id and f.status = 'verified'))
$$;
create or replace function private.can(wanted text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.role_permissions p where p.permission = wanted and p.role = (select private.my_role()))
$$;
-- Used by the older policies; now answers from the roles.
create or replace function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.my_role()) in ('owner', 'administrator'), false)
$$;
create or replace function private.need(wanted text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can(wanted) then raise exception 'not_allowed' using errcode = 'PT403', detail = wanted; end if;
end $$;
revoke all on function private.my_role(), private.can(text), private.need(text), private.adopt_admin() from public;
grant execute on function private.my_role(), private.can(text) to authenticated;

create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'role', (select private.my_role()),
    'permissions', coalesce((select jsonb_agg(p.permission order by p.permission) from private.role_permissions p where p.role = (select private.my_role())), '[]'::jsonb),
    'needs_mfa', (select private.my_role()) is null and exists (select 1 from private.user_roles where user_id = (select auth.uid())))
$$;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- 2. audit
create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default clock_timestamp(),
  actor uuid references auth.users (id) on delete set null,
  action text not null,
  kind text not null default '',
  item_id uuid,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists audit_events_at on public.audit_events (at desc);
create index if not exists audit_events_item on public.audit_events (item_id, at desc);
create or replace function private.log(what text, on_kind text, on_item uuid, more jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_events (actor, action, kind, item_id, detail) values ((select auth.uid()), what, coalesce(on_kind, ''), on_item, coalesce(more, '{}'::jsonb))
$$;
create or replace function private.frozen() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'append_only' using errcode = 'PT403'; end $$;

-- ---------------------------------------------------------------- 3. media
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'storage' check (source in ('static', 'storage')),
  path text not null check (char_length(path) <= 200),      -- file in media-private, or a file shipped with the site
  small_path text,                                          -- smaller version, static files only
  public_path text,                                         -- copy in media-public, made when first published
  kind text not null check (kind in ('image', 'video', 'audio', 'model')),
  mime text not null, bytes bigint not null default 0, width integer, height integer,
  title text not null default '' check (char_length(title) <= 160),
  alt_ar text not null default '' check (char_length(alt_ar) <= 300),
  alt_en text not null default '' check (char_length(alt_en) <= 300),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (source, path)
);

-- ---------------------------------------------------------------- 4. content
create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('page', 'project', 'service', 'article', 'client', 'testimonial', 'member', 'term', 'template', 'section', 'global')),
  key text not null check (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(key) <= 80),   -- stable name used by code, never changes
  draft jsonb not null,
  version integer not null default 1,                       -- grows on every save; guards against overwriting
  sort integer not null default 0,
  featured_rank integer,
  review_version integer,                                   -- the version an editor asked to publish
  published_version integer, published_at timestamptz,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (kind, key)
);
create index if not exists content_items_list on public.content_items (kind, sort, created_at);

create table if not exists public.content_localizations (
  item_id uuid not null references public.content_items (id) on delete cascade,
  locale text not null check (locale in ('ar', 'en')),
  kind text not null, title text not null default '', slug text,
  complete boolean not null default false,
  primary key (item_id, locale),
  unique (kind, locale, slug)
);
create table if not exists public.content_revisions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.content_items (id) on delete restrict,
  number integer not null,
  action text not null check (action in ('saved', 'published', 'seeded')),
  data jsonb not null, note text not null default '' check (char_length(note) <= 300),
  actor uuid references auth.users (id) on delete set null,
  at timestamptz not null default now(),
  unique (item_id, number)
);
create or replace trigger content_revisions_frozen before delete or update of item_id, number, action, data, note, at on public.content_revisions for each row execute function private.frozen();
create or replace trigger audit_events_frozen before delete or update of at, action, kind, item_id, detail on public.audit_events for each row execute function private.frozen();

create table if not exists public.published_content (
  item_id uuid primary key references public.content_items (id) on delete restrict,
  kind text not null, key text not null, slug_ar text, slug_en text,
  sort integer not null default 0, featured_rank integer,
  data jsonb not null,
  revision_id uuid not null references public.content_revisions (id),
  published_at timestamptz not null default now()
);
create index if not exists published_content_kind on public.published_content (kind, sort);
create table if not exists public.content_links (
  item_id uuid not null references public.content_items (id) on delete cascade,
  target_id uuid not null references public.content_items (id) on delete cascade,
  primary key (item_id, target_id)
);
create index if not exists content_links_target on public.content_links (target_id);
create table if not exists public.media_references (
  item_id uuid not null references public.content_items (id) on delete cascade,
  media_id uuid not null references public.media_assets (id) on delete restrict,
  published boolean not null default false,
  primary key (item_id, media_id, published)
);
create index if not exists media_references_media on public.media_references (media_id);

-- ---------------------------------------------------------------- 5. validation
create or replace function private.area(of_kind text) returns text language sql immutable set search_path = '' as $$
  select case when of_kind in ('global', 'template', 'section') then 'design' else 'content' end
$$;
create or replace function private.ids_in(doc jsonb) returns setof uuid language sql immutable set search_path = '' as $$
  select distinct (v #>> '{}')::uuid from jsonb_path_query(doc, 'strict $.**') v
  where jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
create or replace function private.check_doc(of_kind text, doc jsonb) returns void language plpgsql immutable set search_path = '' as $$
declare block jsonb; loc text; slug text; seen text[] := '{}';
begin
  if jsonb_typeof(doc) is distinct from 'object' or char_length(doc::text) > 400000 then
    raise exception 'invalid_document' using errcode = 'PT400';
  end if;
  -- Text is always escaped when shown; links are the one place where a scheme could run.
  if doc::text ~* '"\s*(javascript\s*:|vbscript\s*:|data\s*:\s*(text|image|application))' then raise exception 'unsafe_link' using errcode = 'PT400'; end if;
  if doc::text ~* '\]\(\s*(javascript|vbscript|data)\s*:' then raise exception 'unsafe_link' using errcode = 'PT400'; end if;
  foreach loc in array array['ar', 'en'] loop
    slug := doc #>> array['slug', loc];
    if slug is not null and slug <> '' and (char_length(slug) > 90 or slug !~ '^[a-z0-9ء-ي٠-٩]+(-[a-z0-9ء-ي٠-٩]+)*$'
      or (of_kind = 'page' and slug in ('admin', 'en', 'projects', 'services', 'insights', 'index', '404'))) then
      raise exception 'invalid_slug' using errcode = 'PT400', detail = loc;
    end if;
  end loop;
  if doc ? 'blocks' then
    if jsonb_typeof(doc -> 'blocks') <> 'array' or jsonb_array_length(doc -> 'blocks') > 60 then raise exception 'invalid_blocks' using errcode = 'PT400'; end if;
    for block in select * from jsonb_array_elements(doc -> 'blocks') loop
      if jsonb_typeof(block) <> 'object' or coalesce(block ->> 'id', '') !~ '^[a-z0-9-]{4,40}$' or (block ->> 'id') = any (seen)
        or coalesce(block ->> 'type', '') !~ '^[a-zA-Z]{2,30}$' or jsonb_typeof(block -> 'schemaVersion') is distinct from 'number'
        or jsonb_typeof(block -> 'props') is distinct from 'object' then
        raise exception 'invalid_blocks' using errcode = 'PT400', detail = coalesce(block ->> 'id', '');
      end if;
      seen := seen || (block ->> 'id');
    end loop;
  end if;
end $$;

-- Stricter rules for going public.
create or replace function private.check_publish(of_kind text, doc jsonb) returns void language plpgsql stable set search_path = '' as $$
declare result jsonb; missing uuid;
begin
  if of_kind not in ('global', 'section') and coalesce(trim(doc #>> '{title,ar}'), '') = '' then raise exception 'title_missing' using errcode = 'PT400'; end if;
  if of_kind in ('page', 'project', 'service', 'article') and coalesce(doc #>> '{slug,ar}', '') = '' then raise exception 'slug_missing' using errcode = 'PT400'; end if;
  if of_kind = 'page' and coalesce((doc ->> 'legal')::boolean, false) and not coalesce((doc ->> 'approved')::boolean, false) then
    raise exception 'legal_not_approved' using errcode = 'PT400';
  end if;
  if of_kind = 'client' and not coalesce((doc ->> 'authorized')::boolean, false) then raise exception 'client_not_authorized' using errcode = 'PT400'; end if;
  if of_kind = 'testimonial' and not coalesce((doc ->> 'verified')::boolean, false) then raise exception 'testimonial_not_verified' using errcode = 'PT400'; end if;
  if of_kind = 'project' then
    for result in select * from jsonb_array_elements(case when jsonb_typeof(doc -> 'results') = 'array' then doc -> 'results' else '[]'::jsonb end) loop
      if coalesce(trim(result ->> 'evidence'), '') = '' then raise exception 'result_without_evidence' using errcode = 'PT400'; end if;
    end loop;
  end if;
  for result in select b from jsonb_path_query(doc, '$.blocks[*] ? (@.type == "statistics").props.items[*]') b loop
    if coalesce(trim(result ->> 'evidence'), '') = '' then raise exception 'result_without_evidence' using errcode = 'PT400'; end if;
  end loop;
  select m.id into missing from public.media_assets m join private.ids_in(doc) i on i = m.id
    where m.archived_at is not null or (m.source = 'storage' and m.public_path is null) limit 1;
  if missing is not null then raise exception 'media_not_public' using errcode = 'PT400', detail = missing::text; end if;
end $$;

-- Evidence is for the team: it is required for publishing and never published itself.
create or replace function private.public_doc(doc jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(doc) = 'object' then return coalesce((select jsonb_object_agg(key, private.public_doc(value)) from jsonb_each(doc) where key <> 'evidence'), '{}'::jsonb); end if;
  if jsonb_typeof(doc) = 'array' then return coalesce((select jsonb_agg(private.public_doc(value) order by n) from jsonb_array_elements(doc) with ordinality as e(value, n)), '[]'::jsonb); end if;
  return doc;
end $$;

create or replace function private.sync_item(item public.content_items) returns void language plpgsql security definer set search_path = '' as $$
declare loc text;
begin
  foreach loc in array array['ar', 'en'] loop
    insert into public.content_localizations as l (item_id, locale, kind, title, slug, complete)
    values (item.id, loc, item.kind, left(coalesce(item.draft #>> array['title', loc], ''), 300), nullif(item.draft #>> array['slug', loc], ''),
      coalesce(trim(item.draft #>> array['title', loc]), '') <> '')
    on conflict (item_id, locale) do update set title = excluded.title, slug = excluded.slug, complete = excluded.complete;
  end loop;
  delete from public.content_links where item_id = item.id;
  insert into public.content_links select item.id, c.id from public.content_items c join private.ids_in(item.draft) i on i = c.id where c.id <> item.id;
  delete from public.media_references where item_id = item.id and not published;
  insert into public.media_references select item.id, m.id, false from public.media_assets m join private.ids_in(item.draft) i on i = m.id;
end $$;

-- ---------------------------------------------------------------- 6. content operations
create or replace function private.take(item uuid, expected integer, wanted text) returns public.content_items language plpgsql security definer set search_path = '' as $$
declare it public.content_items;
begin
  select * into it from public.content_items where id = item for update;
  if it.id is null then raise exception 'not_found' using errcode = 'PT404'; end if;
  perform private.need(private.area(it.kind) || '.' || wanted);
  if expected is not null and it.version <> expected then
    raise exception 'conflict' using errcode = 'PT409', detail = it.version::text;
  end if;
  return it;
end $$;

create or replace function public.content_create(p_kind text, p_key text, p_doc jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare it public.content_items;
begin
  perform private.need(private.area(p_kind) || '.write');
  if p_kind = 'global' then raise exception 'protected' using errcode = 'PT400'; end if;
  perform private.check_doc(p_kind, p_doc);
  insert into public.content_items (kind, key, draft, sort, created_by, updated_by)
  values (p_kind, p_key, p_doc, coalesce((select max(sort) + 1 from public.content_items where kind = p_kind), 0), (select auth.uid()), (select auth.uid())) returning * into it;
  perform private.sync_item(it);
  perform private.log('create', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}'));
  return jsonb_build_object('id', it.id, 'version', it.version);
exception when unique_violation then raise exception 'slug_taken' using errcode = 'PT409';
end $$;

create or replace function public.content_save(p_item uuid, p_version integer, p_doc jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare it public.content_items;
begin
  it := private.take(p_item, p_version, 'write');
  if it.archived_at is not null then raise exception 'archived' using errcode = 'PT409'; end if;
  perform private.check_doc(it.kind, p_doc);
  update public.content_items set draft = p_doc, version = version + 1, updated_by = (select auth.uid()), updated_at = now() where id = p_item returning * into it;
  perform private.sync_item(it);
  return jsonb_build_object('version', it.version, 'updated_at', it.updated_at);
exception when unique_violation then raise exception 'slug_taken' using errcode = 'PT409';
end $$;

create or replace function private.add_revision(it public.content_items, what text, why text) returns uuid language sql security definer set search_path = '' as $$
  insert into public.content_revisions (item_id, number, action, data, note, actor)
  values (it.id, coalesce((select max(number) + 1 from public.content_revisions where item_id = it.id), 1), what, it.draft, left(coalesce(why, ''), 300), (select auth.uid())) returning id
$$;
create or replace function public.content_snapshot(p_item uuid, p_version integer, p_note text default '') returns uuid language plpgsql security definer set search_path = '' as $$
declare it public.content_items; made uuid;
begin
  it := private.take(p_item, p_version, 'write');
  made := private.add_revision(it, 'saved', p_note);
  perform private.log('save_version', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}'));
  return made;
end $$;

create or replace function public.content_request_publish(p_item uuid, p_version integer) returns void language plpgsql security definer set search_path = '' as $$
declare it public.content_items;
begin
  it := private.take(p_item, p_version, 'write');
  update public.content_items set review_version = p_version where id = p_item;
  perform private.log('request_publish', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}', 'version', p_version));
end $$;

-- One transaction: check, freeze as a revision, copy to the public table.
create or replace function public.content_publish(p_item uuid, p_version integer, p_note text default '') returns jsonb language plpgsql security definer set search_path = '' as $$
declare it public.content_items; made uuid; files jsonb;
begin
  if p_version is null then raise exception 'version_required' using errcode = 'PT400'; end if;
  it := private.take(p_item, p_version, 'publish');
  if it.archived_at is not null then raise exception 'archived' using errcode = 'PT409'; end if;
  perform private.check_doc(it.kind, it.draft);
  perform private.check_publish(it.kind, it.draft);
  made := private.add_revision(it, 'published', p_note);
  select coalesce(jsonb_object_agg(m.id, jsonb_build_object('source', m.source, 'path', coalesce(m.public_path, m.path), 'small', m.small_path, 'kind', m.kind,
    'w', m.width, 'h', m.height, 'alt', jsonb_build_object('ar', m.alt_ar, 'en', m.alt_en))), '{}'::jsonb)
    into files from public.media_assets m join private.ids_in(it.draft) i on i = m.id;
  insert into public.published_content as p (item_id, kind, key, slug_ar, slug_en, sort, featured_rank, data, revision_id, published_at)
  values (it.id, it.kind, it.key, nullif(it.draft #>> '{slug,ar}', ''), nullif(it.draft #>> '{slug,en}', ''), it.sort, it.featured_rank,
    private.public_doc(it.draft) || jsonb_build_object('media', files), made, clock_timestamp())
  on conflict (item_id) do update set slug_ar = excluded.slug_ar, slug_en = excluded.slug_en, sort = excluded.sort, featured_rank = excluded.featured_rank,
    data = excluded.data, revision_id = excluded.revision_id, published_at = excluded.published_at;
  update public.content_items set published_version = version, published_at = clock_timestamp(), review_version = null where id = p_item;
  delete from public.media_references where item_id = p_item and published;
  insert into public.media_references select p_item, m.id, true from public.media_assets m join private.ids_in(it.draft) i on i = m.id;
  perform private.log('publish', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}', 'version', p_version, 'revision', made));
  return jsonb_build_object('revision', made, 'version', it.version);
end $$;

create or replace function private.withdraw(it public.content_items) returns void language plpgsql security definer set search_path = '' as $$
begin
  if it.kind = 'global' or (it.kind = 'page' and it.key = 'home') then raise exception 'protected' using errcode = 'PT400'; end if;
  delete from public.published_content where item_id = it.id;
  delete from public.media_references where item_id = it.id and published;
  update public.content_items set published_version = null, published_at = null, featured_rank = null where id = it.id;
end $$;
create or replace function public.content_unpublish(p_item uuid) returns void language plpgsql security definer set search_path = '' as $$
declare it public.content_items;
begin
  it := private.take(p_item, null, 'publish');
  perform private.withdraw(it);
  perform private.log('unpublish', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}'));
end $$;
create or replace function public.content_archive(p_item uuid, p_archived boolean) returns void language plpgsql security definer set search_path = '' as $$
declare it public.content_items;
begin
  it := private.take(p_item, null, 'write');
  if p_archived then
    if it.published_version is not null then perform private.need(private.area(it.kind) || '.publish'); end if;
    perform private.withdraw(it);
  end if;
  update public.content_items set archived_at = case when p_archived then now() end, review_version = null where id = p_item;
  perform private.log(case when p_archived then 'archive' else 'unarchive' end, it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}'));
end $$;
-- Restoring makes a new draft from an old revision; the public version stays until someone publishes.
create or replace function public.content_restore(p_item uuid, p_revision uuid, p_version integer) returns jsonb language plpgsql security definer set search_path = '' as $$
declare it public.content_items; old public.content_revisions;
begin
  it := private.take(p_item, p_version, 'write');
  select * into old from public.content_revisions where id = p_revision and item_id = p_item;
  if old.id is null then raise exception 'not_found' using errcode = 'PT404'; end if;
  update public.content_items set draft = old.data, version = version + 1, updated_by = (select auth.uid()), updated_at = now() where id = p_item returning * into it;
  perform private.sync_item(it);
  perform private.log('restore', it.kind, it.id, jsonb_build_object('title', it.draft #>> '{title,ar}', 'from', old.number));
  return jsonb_build_object('version', it.version, 'doc', it.draft);
exception when unique_violation then raise exception 'slug_taken' using errcode = 'PT409';
end $$;
create or replace function public.content_order(p_kind text, p_items uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(private.area(p_kind) || '.publish');
  update public.content_items c set sort = o.n from unnest(p_items) with ordinality as o(id, n) where c.id = o.id and c.kind = p_kind;
  update public.published_content c set sort = o.n, published_at = clock_timestamp() from unnest(p_items) with ordinality as o(id, n) where c.item_id = o.id and c.kind = p_kind;
  perform private.log('reorder', p_kind, null, jsonb_build_object('count', cardinality(p_items)));
end $$;
create or replace function public.content_feature(p_items uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('content.publish');
  if cardinality(p_items) > 6 then raise exception 'too_many' using errcode = 'PT400'; end if;
  if exists (select 1 from unnest(p_items) i left join public.published_content p on p.item_id = i and p.kind = 'project' where p.item_id is null) then
    raise exception 'not_published' using errcode = 'PT400';
  end if;
  update public.content_items set featured_rank = array_position(p_items, id) where kind = 'project';
  update public.published_content set featured_rank = array_position(p_items, item_id), published_at = clock_timestamp()
    where kind = 'project' and featured_rank is distinct from array_position(p_items, item_id);
  perform private.log('feature', 'project', null, jsonb_build_object('count', cardinality(p_items)));
end $$;

-- ---------------------------------------------------------------- 7. media operations
create or replace function public.media_add(p_path text, p_title text, p_width integer default null, p_height integer default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare file record; type text; made uuid;
begin
  perform private.need('media.write');
  select name, metadata ->> 'mimetype' as mime, (metadata ->> 'size')::bigint as bytes into file from storage.objects where bucket_id = 'media-private' and name = p_path;
  if file.name is null then raise exception 'not_found' using errcode = 'PT404'; end if;
  type := case when file.mime like 'image/%' then 'image' when file.mime like 'video/%' then 'video' when file.mime like 'audio/%' then 'audio' when file.mime = 'model/gltf-binary' then 'model' end;
  if type is null or file.mime = 'image/svg+xml' then raise exception 'file_type' using errcode = 'PT400'; end if;
  insert into public.media_assets (path, kind, mime, bytes, width, height, title, created_by)
  values (p_path, type, file.mime, coalesce(file.bytes, 0), p_width, p_height, left(coalesce(p_title, ''), 160), (select auth.uid())) returning id into made;
  perform private.log('upload', 'media', made, jsonb_build_object('title', p_title));
  return made;
end $$;
create or replace function public.media_update(p_id uuid, p_title text, p_alt_ar text, p_alt_en text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('media.write');
  update public.media_assets set title = left(p_title, 160), alt_ar = left(p_alt_ar, 300), alt_en = left(p_alt_en, 300), updated_at = now() where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'PT404'; end if;
end $$;
-- Called after a publisher copied the file to the public bucket.
create or replace function public.media_mark_public(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare asset public.media_assets;
begin
  if not private.can('content.publish') then perform private.need('design.publish'); end if;
  select * into asset from public.media_assets where id = p_id for update;
  if asset.id is null or not exists (select 1 from storage.objects where bucket_id = 'media-public' and name = asset.path) then raise exception 'not_found' using errcode = 'PT404'; end if;
  update public.media_assets set public_path = path where id = p_id;
end $$;
create or replace function public.media_archive(p_id uuid, p_archived boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('media.delete');
  if p_archived and exists (select 1 from public.media_references where media_id = p_id) then raise exception 'in_use' using errcode = 'PT409'; end if;
  update public.media_assets set archived_at = case when p_archived then now() end, public_path = case when p_archived then null else public_path end where id = p_id and source = 'storage';
  if not found then raise exception 'not_found' using errcode = 'PT404'; end if;
  perform private.log(case when p_archived then 'archive' else 'unarchive' end, 'media', p_id);
end $$;

-- ---------------------------------------------------------------- 8. leads
-- "status" keeps its meaning (new / read / archived). The sales pipeline is a separate column.
alter table public.messages add column if not exists stage text not null default 'new' check (stage in ('new', 'in_progress', 'qualified', 'proposal_sent', 'won', 'lost'));
alter table public.messages add column if not exists assigned_to uuid references auth.users (id) on delete set null;
alter table public.messages add column if not exists request_id uuid;
create unique index if not exists messages_request_id on public.messages (request_id);
create index if not exists messages_stage on public.messages (stage, created_at desc);
create index if not exists messages_assigned_to on public.messages (assigned_to);
create table if not exists public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  author uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists lead_notes_message on public.lead_notes (message_id, created_at);

create or replace function public.lead_update(p_id uuid, p_stage text default null, p_assigned_to uuid default null, p_unassign boolean default false) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('leads.write');
  if p_assigned_to is not null and not exists (select 1 from private.user_roles u join private.role_permissions p on p.role = u.role and p.permission = 'leads.read' where u.user_id = p_assigned_to) then
    raise exception 'cannot_assign' using errcode = 'PT400';
  end if;
  update public.messages set stage = coalesce(p_stage, stage), assigned_to = case when p_unassign then null else coalesce(p_assigned_to, assigned_to) end where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'PT404'; end if;
  perform private.log('update', 'lead', p_id, jsonb_strip_nulls(jsonb_build_object('stage', p_stage, 'assigned_to', p_assigned_to)));
exception when check_violation then raise exception 'invalid_stage' using errcode = 'PT400';
end $$;
create or replace function public.lead_note(p_id uuid, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  perform private.need('leads.write');
  insert into public.lead_notes (message_id, body, author) values (p_id, trim(p_body), (select auth.uid())) returning id into made;
  return made;
exception when check_violation or foreign_key_violation then raise exception 'invalid_note' using errcode = 'PT400';
end $$;
create or replace function public.leads_export() returns setof public.messages language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('leads.export');
  perform private.log('export', 'lead', null);
  return query select * from public.messages order by created_at desc limit 10000;
end $$;

-- Same signature as before. New: a lock so parallel requests cannot pass the limit, and
-- answers.request_id so a retry after a lost reply does not store the enquiry twice.
create or replace function public.send_enquiry(
  sender_name text, sender_email text, project_goal text default '', body text default '', answers jsonb default '{}'::jsonb, trap text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare
  clean_email text := lower(trim(coalesce(sender_email, '')));
  clean_name text := trim(coalesce(sender_name, ''));
  given jsonb := coalesce(answers, '{}'::jsonb);
  kept jsonb := '{}'::jsonb;
  request uuid;
  field text;
begin
  if coalesce(trap, '') <> '' then return; end if;
  if clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(clean_email) > 200 then raise exception 'invalid_email' using errcode = 'PT422'; end if;
  if clean_name = '' or char_length(clean_name) > 120 or char_length(coalesce(project_goal, '')) > 120
  or char_length(coalesce(body, '')) > 1500 or jsonb_typeof(given) <> 'object' or char_length(given::text) > 3000 then
    raise exception 'invalid_message' using errcode = 'PT400';
  end if;
  foreach field in array array['scope', 'timeline', 'budget', 'company', 'language'] loop
    if jsonb_typeof(given -> field) = 'string' and trim(given ->> field) <> '' then
      kept := kept || jsonb_build_object(field, left(trim(given ->> field), 300));
    end if;
  end loop;
  if (given ->> 'request_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then request := (given ->> 'request_id')::uuid; end if;
  perform pg_advisory_xact_lock(7203001);
  if request is not null and exists (select 1 from public.messages where request_id = request) then return; end if;
  if (select count(*) from public.messages where email = clean_email and created_at > now() - interval '1 hour') >= 5
  or (select count(*) from public.messages where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'too_many_messages' using errcode = 'PT429';
  end if;
  insert into public.messages (name, email, goal, message, details, request_id)
  values (clean_name, clean_email, trim(coalesce(project_goal, '')), trim(coalesce(body, '')), kept, request);
end $$;
-- The older endpoint stays for pages still open in a browser, with the same protection.
create or replace function public.send_message(sender_name text, sender_email text, project_goal text default '', body text default '', trap text default '') returns void
language sql security definer set search_path = '' as $$ select public.send_enquiry(sender_name, sender_email, project_goal, body, '{}'::jsonb, trap) $$;

-- ---------------------------------------------------------------- 9. settings and users
alter table public.site_settings add column if not exists form jsonb check (form is null or (jsonb_typeof(form) = 'object' and char_length(form::text) <= 20000));
alter table public.site_settings add column if not exists motion jsonb check (motion is null or (jsonb_typeof(motion) = 'object' and char_length(motion::text) <= 2000));
alter table public.site_settings add column if not exists version integer not null default 1;
grant update (form, motion) on public.site_settings to authenticated;
-- The version grows on every change, so an older open screen cannot overwrite a newer save.
create or replace function private.count_settings() returns trigger language plpgsql set search_path = '' as $$
begin new.version := old.version + 1; return new; end $$;
create or replace trigger count_settings before update on public.site_settings for each row execute function private.count_settings();
create or replace function private.log_settings() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform private.log('update', 'settings', null); return null; end $$;
create or replace trigger log_settings after update on public.site_settings for each row execute function private.log_settings();

create or replace function public.users_list() returns table (user_id uuid, email text, display_name text, role text, last_sign_in_at timestamptz, mfa boolean) language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('users.manage');
  return query select u.id, u.email::text, coalesce(p.display_name, ''), r.role, u.last_sign_in_at, exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified')
    from auth.users u left join private.user_roles r on r.user_id = u.id left join public.profiles p on p.user_id = u.id order by r.role nulls last, u.email;
end $$;
-- Names for "edited by" and lead assignment; never exposes accounts without a role.
create or replace function public.team_list() returns table (user_id uuid, name text, sales boolean) language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is null then raise exception 'not_allowed' using errcode = 'PT403'; end if;
  return query select r.user_id, coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1)::text), exists (select 1 from private.role_permissions x where x.role = r.role and x.permission = 'leads.read')
    from private.user_roles r join auth.users u on u.id = r.user_id left join public.profiles p on p.user_id = r.user_id;
end $$;
create or replace function public.user_set_role(p_user uuid, p_role text) returns void language plpgsql security definer set search_path = '' as $$
declare before text;
begin
  perform private.need('users.manage');
  perform pg_advisory_xact_lock(7203002);
  select role into before from private.user_roles where user_id = p_user;
  if before = 'owner' and p_role is distinct from 'owner' and (select count(*) from private.user_roles where role = 'owner') = 1 then
    raise exception 'last_owner' using errcode = 'PT409';
  end if;
  if p_role is null then delete from private.user_roles where user_id = p_user;
  else insert into private.user_roles (user_id, role, granted_by) values (p_user, p_role, (select auth.uid()))
    on conflict (user_id) do update set role = excluded.role, granted_by = excluded.granted_by, granted_at = now(); end if;
  perform private.log('set_role', 'user', p_user, jsonb_build_object('from', before, 'to', p_role));
exception when check_violation or foreign_key_violation then raise exception 'invalid_role' using errcode = 'PT400';
end $$;

-- ---------------------------------------------------------------- 10. who may read what
do $$ declare t text; begin
  foreach t in array array['profiles', 'audit_events', 'media_assets', 'content_items', 'content_localizations', 'content_revisions', 'published_content', 'content_links', 'media_references', 'lead_notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists "studio read" on public.%I', t);
  end loop;
end $$;
create policy "studio read" on public.profiles for select to authenticated using ((select private.my_role()) is not null);
create policy "studio read" on public.audit_events for select to authenticated using ((select private.can('audit.read')));
create policy "studio read" on public.media_assets for select to authenticated using ((select private.can('content.read')));
create policy "studio read" on public.content_items for select to authenticated using ((select private.can('content.read')));
create policy "studio read" on public.content_localizations for select to authenticated using ((select private.can('content.read')));
create policy "studio read" on public.content_revisions for select to authenticated using ((select private.can('content.read')));
create policy "studio read" on public.content_links for select to authenticated using ((select private.can('content.read')));
create policy "studio read" on public.media_references for select to authenticated using ((select private.can('content.read')));
create policy "studio read" on public.lead_notes for select to authenticated using ((select private.can('leads.read')));
grant select on public.published_content to anon;
create policy "studio read" on public.published_content for select to anon, authenticated using (true);

grant insert (user_id, display_name), update (user_id, display_name) on public.profiles to authenticated;
drop policy if exists "own profile add" on public.profiles; drop policy if exists "own profile change" on public.profiles;
create policy "own profile add" on public.profiles for insert to authenticated with check (user_id = (select auth.uid()) and (select private.my_role()) is not null);
create policy "own profile change" on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Leads: the older admin policies stay; these add the sales role.
drop policy if exists "leads read" on public.messages; drop policy if exists "leads mark" on public.messages;
create policy "leads read" on public.messages for select to authenticated using ((select private.can('leads.read')));
create policy "leads mark" on public.messages for update to authenticated using ((select private.can('leads.write'))) with check ((select private.can('leads.write')));

-- ---------------------------------------------------------------- 11. files
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media-private', 'media-private', false, 52428800, array['image/jpeg','image/png','image/webp','image/avif','image/gif','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/ogg','audio/wav','model/gltf-binary']),
  ('media-public', 'media-public', true, 52428800, array['image/jpeg','image/png','image/webp','image/avif','image/gif','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/ogg','audio/wav','model/gltf-binary'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "studio media read" on storage.objects; drop policy if exists "studio media upload" on storage.objects;
drop policy if exists "studio media publish" on storage.objects; drop policy if exists "studio media remove" on storage.objects;
create policy "studio media read" on storage.objects for select to authenticated using (bucket_id in ('media-private', 'media-public') and (select private.can('content.read')));
create policy "studio media upload" on storage.objects for insert to authenticated with check (bucket_id = 'media-private' and (select private.can('media.write'))
  and name ~ '^[0-9a-f-]{36}\.(jpg|jpeg|png|webp|avif|gif|mp4|webm|mp3|m4a|ogg|wav|glb)$');
create policy "studio media publish" on storage.objects for insert to authenticated with check (bucket_id = 'media-public'
  and ((select private.can('content.publish')) or (select private.can('design.publish'))) and exists (select 1 from public.media_assets m where m.path = storage.objects.name and m.archived_at is null));
create policy "studio media remove" on storage.objects for delete to authenticated using (bucket_id in ('media-private', 'media-public') and (select private.can('media.delete')));

-- ---------------------------------------------------------------- 12. who may call what
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' or (n.nspname = 'public' and p.proname in ('my_access','content_create','content_save','content_snapshot','content_request_publish','content_publish','content_unpublish','content_archive','content_restore','content_order','content_feature','media_add','media_update','media_mark_public','media_archive','lead_update','lead_note','leads_export','users_list','team_list','user_set_role')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text !~ '^private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
grant execute on function private.my_role(), private.can(text), private.is_admin() to authenticated;
revoke all on function public.send_enquiry(text, text, text, text, jsonb, text), public.send_message(text, text, text, text, text) from public;
grant execute on function public.send_enquiry(text, text, text, text, jsonb, text), public.send_message(text, text, text, text, text) to anon, authenticated;
