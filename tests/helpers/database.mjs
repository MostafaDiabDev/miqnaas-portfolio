// A real Postgres (PGlite) with the parts of Supabase the migrations rely on.
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {seedSql} from '../../tools/build_seed_sql.mjs'
import * as demo from '../fixtures/demo.mjs'

const sql = async name => (await readFile(new URL('../../supabase/' + name, import.meta.url), 'utf8')).replace(/^create extension .*$/gm, '')      // stood in for below
export const people = Object.fromEntries(['owner', 'administrator', 'publisher', 'editor', 'sales', 'viewer', 'stranger'].map((role, i) => [role, `00000000-0000-4000-8000-00000000000${i + 1}`]))

/** The parts of Supabase the migrations rely on, for any Postgres. */
export const supabaseParts = `create role anon nologin; create role authenticated nologin; create role service_role nologin; create role supabase_auth_admin nologin;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text, last_sign_in_at timestamptz, invited_at timestamptz, banned_until timestamptz);
    create table auth.mfa_factors (user_id uuid, status text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_strip_nulls(jsonb_build_object('aal', coalesce(nullif(current_setting('test.aal', true), ''), 'aal1'), 'client_id', nullif(current_setting('test.client', true), ''), 'aud', coalesce(nullif(current_setting('test.aud', true), ''), 'authenticated'))) $$;
    create schema storage; grant usage on schema storage to anon, authenticated;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, metadata jsonb, created_at timestamptz default now(), unique (bucket_id, name)); alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated; alter role service_role bypassrls; grant usage on schema storage, public to service_role; grant all on storage.objects to service_role; grant usage on schema public to anon, authenticated;
    create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
    create function vault.create_secret(s text, n text) returns void language sql as $$ insert into vault.decrypted_secrets values (n, s) $$;
    create schema net; create table net.calls (id serial, url text, headers jsonb);
    create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls (url, headers) values (url, headers) returning id $$;
    create schema cron; create table cron.job (name text primary key, at text, command text); create table cron.job_run_details (end_time timestamptz);
    create function cron.schedule(n text, a text, c text) returns bigint language sql as $$ insert into cron.job values (n, a, c) on conflict (name) do update set at = excluded.at, command = excluded.command returning 1::bigint $$;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`
export const RESOURCE = 'https://miqnaas.test/mcp'

export async function database({seed = true /* demo content; 'real' for the website's own */, studio = true, platform = true, mcp = true, before} = {}) {
  const db = new PGlite()
  await db.exec(supabaseParts)
  for (const [role, id] of Object.entries(people)) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, role + '@miqnaas.test'])
  await db.exec(await sql('1-setup.sql')); await db.exec(await sql('3-brief-and-settings.sql'))
  await db.query('insert into private.admins values ($1)', [people.owner])
  await before?.(db)
  if (studio) {
    await db.exec(await sql('4-studio.sql'))
    if (seed) await db.exec(seed === 'real' ? await sql('5-studio-content.sql') : seedSql(demo))
    await db.exec(await sql('6-alerts.sql'))
    if (platform) { await db.exec(await sql('7-platform.sql')); await db.exec(await sql('8-handover.sql')) }
    if (platform && mcp) await db.query(`update private.platform_config set value = $1 where key = 'mcp_resource'`, [RESOURCE])
    for (const role of ['administrator', 'publisher', 'editor', 'sales', 'viewer']) await db.query('insert into private.user_roles (user_id, role) values ($1, $2)', [people[role], role])
  }
  /** Runs one statement the way the API would: as anon or as a signed-in person. */
  // aal may also be {aal, client, aud, headers}: a token of an outside application, or request headers.
  const as = (who, query, args, aal = 'aal1') => db.transaction(async t => {
    const token = typeof aal === 'string' ? {aal} : aal || {}
    await t.query(`select set_config('test.uid', $1, true), set_config('test.aal', $2, true), set_config('test.client', $3, true), set_config('test.aud', $4, true), set_config('request.headers', $5, true)`, [people[who] || '', token.aal || 'aal1', token.client || '', token.aud || (token.client ? RESOURCE : ''), token.headers ? JSON.stringify(token.headers) : ''])
    await t.exec('set local role ' + (who === 'visitor' ? 'anon' : who === 'service' ? 'service_role' : 'authenticated'))
    return (await t.query(query, args)).rows
  })
  const call = async (who, name, args = {}, aal) => {
    const keys = Object.keys(args)
    const rows = await as(who, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as out`, keys.map(k => args[k] && typeof args[k] === 'object' && !Array.isArray(args[k]) ? JSON.stringify(args[k]) : args[k]), aal)
    return rows[0]?.out
  }
  return {db, as, call, sql}
}
