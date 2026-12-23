// A real Postgres (PGlite) with the parts of Supabase the migrations rely on.
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'

const sql = name => readFile(new URL('../../supabase/' + name, import.meta.url), 'utf8')
export const people = Object.fromEntries(['owner', 'administrator', 'publisher', 'editor', 'sales', 'viewer', 'stranger'].map((role, i) => [role, `00000000-0000-4000-8000-00000000000${i + 1}`]))

export async function database({seed = true, studio = true, before} = {}) {
  const db = new PGlite()
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text, last_sign_in_at timestamptz);
    create table auth.mfa_factors (user_id uuid, status text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal', coalesce(nullif(current_setting('test.aal', true), ''), 'aal1')) $$;
    create schema storage; grant usage on schema storage to anon, authenticated;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text, metadata jsonb, unique (bucket_id, name)); alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated; grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`)
  for (const [role, id] of Object.entries(people)) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, role + '@miqnaas.test'])
  await db.exec(await sql('1-setup.sql')); await db.exec(await sql('3-brief-and-settings.sql'))
  await db.query('insert into private.admins values ($1)', [people.owner])
  await before?.(db)
  if (studio) {
    await db.exec(await sql('4-studio.sql'))
    if (seed) await db.exec(await sql('5-studio-content.sql'))
    for (const role of ['administrator', 'publisher', 'editor', 'sales', 'viewer']) await db.query('insert into private.user_roles (user_id, role) values ($1, $2)', [people[role], role])
  }
  /** Runs one statement the way the API would: as anon or as a signed-in person. */
  const as = (who, query, args, aal = 'aal1') => db.transaction(async t => {
    await t.query(`select set_config('test.uid', $1, true), set_config('test.aal', $2, true)`, [people[who] || '', aal])
    await t.exec('set local role ' + (who === 'visitor' ? 'anon' : 'authenticated'))
    return (await t.query(query, args)).rows
  })
  const call = async (who, name, args = {}, aal) => {
    const keys = Object.keys(args)
    const rows = await as(who, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as out`, keys.map(k => args[k] && typeof args[k] === 'object' && !Array.isArray(args[k]) ? JSON.stringify(args[k]) : args[k]), aal)
    return rows[0]?.out
  }
  return {db, as, call, sql}
}
