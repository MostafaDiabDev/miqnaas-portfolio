// What a single-connection test database cannot show: real simultaneous writes, and a backup that is really restored.
// Uses the PostgreSQL installed on the machine (GitHub's runners have it). Skipped, and says so, where there is none.
import assert from 'node:assert/strict'
import {execFileSync, spawn} from 'node:child_process'
import {chmodSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {after, before, test} from 'node:test'
import {seedSql} from '../tools/build_seed_sql.mjs'
import * as demo from './fixtures/demo.mjs'
import {people, supabaseParts} from './helpers/database.mjs'

const base = '/usr/lib/postgresql', bin = existsSync(base) ? join(base, readdirSync(base).sort((a, b) => b - a)[0], 'bin') : null, skip = !bin && 'PostgreSQL is not installed here'
const root = process.getuid?.() === 0, dir = bin && mkdtempSync(join(tmpdir(), 'miqnaas-pg-')), port = 54000 + process.pid % 1000
const run = (cmd, args, more) => root ? execFileSync('runuser', ['-u', 'postgres', '--', join(bin, cmd), ...args], {encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], cwd: dir, ...more}) : execFileSync(join(bin, cmd), args, {encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...more})
const at = db => ['-h', dir, '-p', String(port), '-U', 'postgres', '-d', db], sql = (text, db = 'site') => run('psql', [...at(db), '-qtAX', '-v', 'ON_ERROR_STOP=1'], {input: text}).trim()
/** Runs on its own connection; resolves with {ok, out}. */
const go = text => new Promise(done => { const args = [...at('site'), '-qtAX', '-v', 'ON_ERROR_STOP=1', '-c', text], p = root ? spawn('runuser', ['-u', 'postgres', '--', join(bin, 'psql'), ...args], {cwd: dir}) : spawn(join(bin, 'psql'), args); let out = ''; p.stdout.on('data', x => { out += x }); p.stderr.on('data', x => { out += x }); p.on('close', c => done({ok: c === 0, out: out.trim()})) })
const as = (who, text) => `begin; select set_config('test.uid', '${people[who]}', true) is null, set_config('test.aal', 'aal1', true) is null; set local role authenticated; ${text}; commit`
const last = r => r.out.split('\n').at(-1)

before(async () => {
  if (skip) return
  if (root) { chmodSync(dir, 0o755); execFileSync('chown', ['postgres', dir]) }
  run('initdb', ['-D', join(dir, 'data'), '-U', 'postgres', '-A', 'trust', '--no-sync', '-E', 'UTF8', '--locale=C.UTF-8']); run('pg_ctl', ['-D', join(dir, 'data'), '-w', '-l', join(dir, 'log'), '-o', `-k ${dir} -p ${port} -c listen_addresses='' -c fsync=off`, 'start'])
  sql('create database site', 'postgres'); sql(supabaseParts)
  for (const [role, id] of Object.entries(people)) sql(`insert into auth.users (id, email) values ('${id}', '${role}@miqnaas.test')`)
  for (const f of ['1-setup', '3-brief-and-settings', '4-studio', '5-studio-content', '6-alerts', '7-platform', '8-handover']) sql((f[0] === '5' ? seedSql(demo) : await readFile(new URL(`../supabase/${f}.sql`, import.meta.url), 'utf8')).replace(/^create extension .*$/gm, ''))
  sql(Object.entries(people).filter(([r]) => r !== 'stranger').map(([r, id]) => `insert into private.user_roles values ('${id}', '${r}') on conflict (user_id) do update set role = excluded.role`).join(';'))
})
after(() => { if (dir) { try { run('pg_ctl', ['-D', join(dir, 'data'), '-m', 'immediate', 'stop']) } catch {} rmSync(dir, {recursive: true, force: true}) } })

test('two editors saving at the same moment: one wins, the other is told', {skip}, async () => {
  const id = sql(`select id from content_items where key = 'scent'`), all = await Promise.all(Array.from({length: 8}, (_, i) => go(as('editor', `select content_save('${id}', 1, (select draft || '{"tag":"T${i}"}' from content_items where id = '${id}'))`))))
  assert.equal(all.filter(r => r.ok).length, 1); assert.equal(all.filter(r => /conflict/.test(r.out)).length, 7); assert.equal(sql(`select version from content_items where id = '${id}'`), '2')
})
test('the same publication sent many times at once happens once', {skip}, async () => {
  const id = sql(`select id from content_items where key = 'paper'`), begin = await Promise.all(Array.from({length: 6}, () => go(as('publisher', `select publish_begin('${id}', 1, 'same-key-1')->>'id'`)))); assert.equal(new Set(begin.map(last)).size, 1, begin[0].out)
  const done = await Promise.all(begin.map(r => go(as('publisher', `select publish_commit('${last(r)}')->>'revision'`)))); assert.ok(done.every(r => r.ok), done.find(r => !r.ok)?.out); assert.equal(new Set(done.map(last)).size, 1); assert.equal(sql(`select count(*) from content_revisions where item_id = '${id}'`), '2')
})
test('saving while someone publishes never publishes the wrong version', {skip}, async () => {
  const id = sql(`select id from content_items where key = 'commerce'`), p = last(await go(as('publisher', `select publish_begin('${id}', 1, 'race-key-1')->>'id'`)))
  const [saved, published] = await Promise.all([go(as('editor', `select content_save('${id}', 1, (select draft || '{"tag":"RACE"}' from content_items where id = '${id}'))`)), go(as('publisher', `select publish_commit('${p}')->>'version'`))])
  assert.ok(saved.ok); const tag = sql(`select data->>'tag' from published_content where item_id = '${id}'`); assert.notEqual(tag, 'RACE'); assert.ok(published.ok || /conflict/.test(published.out))
})
test('limits hold when requests arrive together', {skip}, async () => {
  const all = await Promise.all(Array.from({length: 12}, (_, i) => go(`begin; set local role anon; select send_enquiry('n', 'same@x.co', 'g', 'm${i}'); commit`))); assert.equal(all.filter(r => r.ok).length, 5); assert.equal(sql(`select count(*) from messages where email = 'same@x.co'`), '5')
})
test('the last owner cannot be removed by two people at once', {skip}, async () => {
  sql(`insert into auth.users values ('00000000-0000-4000-8000-0000000000aa', 'o2@x'); insert into private.user_roles values ('00000000-0000-4000-8000-0000000000aa', 'owner')`)
  await Promise.all([go(as('owner', `select user_set_role('00000000-0000-4000-8000-0000000000aa', null)`)), go(as('owner', `select user_set_role('${people.owner}', null)`))]); assert.ok(Number(sql(`select count(*) from private.user_roles where role = 'owner'`)) >= 1)
})
test('a backup restores into an empty database, with content, history, requests and rules intact', {skip}, async () => {
  const file = join(dir, 'backup.dump'); run('pg_dump', [...at('site'), '-Fc', '-f', file]); sql('create database restored', 'postgres'); run('pg_restore', [...at('restored'), '--exit-on-error', '--no-owner', file])
  const sum = `select md5(string_agg(x, '|' order by x)) from (select 'i' || id || draft::text || version x from content_items union all select 'p' || item_id || data::text from published_content union all select 'r' || id || data::text from content_revisions union all select 'm' || id || email from messages union all select 'u' || user_id || role from private.user_roles union all select 'f' || p.oid::regprocedure || md5(prosrc) from pg_proc p join pg_namespace n on n.oid = pronamespace where nspname in ('public', 'private') union all select 'y' || policyname || tablename || coalesce(qual, '') from pg_policies) t`
  assert.equal(sql(sum, 'restored'), sql(sum)); assert.match((() => { try { return sql('begin; set local role anon; select * from messages; commit', 'restored') } catch (e) { return e.stderr } })(), /permission denied/)
  writeFileSync(join(dir, 'done'), '')
})
