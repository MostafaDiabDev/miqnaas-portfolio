// The service layer on its own: file checks, settings readers, exports, and that the
// permission table in the code is the one in the database.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {database} from './helpers/database.mjs'
import {formDefaults, readForm, readMotion} from '../src/studio/config.js'
import {checkFile, operations, permissions, StudioError} from '../src/studio/operations.js'

test('permissions in code match the database', async () => {
  const {db} = await database({seed: false}), rows = (await db.query('select role, array_agg(permission order by permission) as list from private.role_permissions group by role')).rows
  assert.deepEqual(Object.fromEntries(rows.map(r => [r.role, r.list])), Object.fromEntries(Object.entries(permissions).map(([k, v]) => [k, [...v].sort()])))
})
test('files are judged by their content', async () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0, 0, 0, 0]), file = (data, name) => new File([data], name)
  assert.equal((await checkFile(file(png, 'a.PNG'))).type, 'image/png')
  for (const [data, name] of [[png, 'a.jpg'], ['<svg/>', 'a.svg'], ['<script>', 'a.html'], ['MZ', 'a.exe'], ['<script>', 'a.webp']]) await assert.rejects(checkFile(file(data, name)), e => e instanceof StudioError && e.code === 'file_type', name)
})
test('a failed call says why', async () => {
  const db = answer => ({rpc: async () => answer}), code = (answer, expected) => assert.rejects(operations(db(answer)).get_access(), e => e.code === expected)
  await code({error: {message: 'TypeError: Failed to fetch'}, status: 0}, 'network'); await code({error: {code: 'PGRST202', message: 'x'}, status: 404}, 'not_ready')
  await code({error: {code: 'PT409', message: 'conflict', details: '5'}, status: 409}, 'conflict'); await code({error: {code: '42501', message: 'permission denied for table x'}, status: 403}, 'not_allowed'); await code({error: {code: 'XX', message: 'syntax error at'}, status: 400}, 'unknown')
})
test('stored settings are never trusted', () => {
  assert.deepEqual(readForm(null), formDefaults); assert.deepEqual(readForm({goals: 'x', company: 'evil', budgets: [{ar: ''}]}).goals, formDefaults.goals)
  assert.deepEqual(readForm(null, {ar: ['قديم'], en: []}).budgets, [{ar: 'قديم', en: 'قديم'}], 'ranges saved in the first dashboard still work')
  assert.deepEqual(readMotion({reveal: 99999, quality: '<x>', wing: false}), {enabled: true, opening: true, wing: false, scenes: true, hover: true, intensity: 'full', reveal: 1400, quality: 'auto'})
})
test('the browser fetches content only when something newer is published', async () => {
  const {published} = await import('../src/cms.js'), asked = [], real = globalThis.fetch, rows = [{item_id: '1', kind: 'page', key: 'home', sort: 0, featured_rank: null, published_at: '2026-12-23T10:00:00+00:00', data: {title: {ar: 'x'}}}]
  globalThis.fetch = async url => { asked.push(String(url)); return new Response(JSON.stringify(rows), {headers: {'content-range': '0-0/1'}}) }
  try {
    assert.equal(await published({stamp: '2026-12-23T10:00:00+00:00/1'}), null); assert.equal(asked.length, 1)
    const site = await published({stamp: '2026-12-22T10:00:00+00:00/1'}); assert.equal(asked.length, 3); assert.equal(site.stamp, '2026-12-23T10:00:00+00:00/1')
    globalThis.fetch = async () => { throw TypeError('offline') }; assert.equal(await published({stamp: 'x'}), null)
  } finally { globalThis.fetch = real }
})
