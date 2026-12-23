// Publishing in stages, connected assistants, approvals, redirects, previews: enforced by the database itself.
import assert from 'node:assert/strict'
import {before, describe, test} from 'node:test'
import {RESOURCE, database, people} from './helpers/database.mjs'

const L = (ar, en = ar) => ({ar, en}), code = (c, word) => e => { assert.equal(e.code, c, `${e.code} ${e.message}`); if (word) assert.equal(e.message, word); return true }
let s, n = 0
const q = async (sql, args) => (await s.db.query(sql, args)).rows, one = async (sql, args) => (await q(sql, args))[0]
const doc = (slug, more = {}) => ({title: L('عنوان ' + slug), slug: L(slug), ...more}), key = () => 'test-key-' + ++n
const make = async (slug, more, kind = 'project') => (await s.call('editor', 'content_create', {p_kind: kind, p_key: slug, p_doc: doc(slug, more)})).id
const version = async id => (await one('select version from content_items where id = $1', [id])).version
const save = async (id, d, who = 'editor') => (await s.call(who, 'content_save', {p_item: id, p_version: await version(id), p_doc: d})).version
const begin = async (id, k = key(), more = {}) => s.call('publisher', 'publish_begin', {p_item: id, p_version: await version(id), p_key: k, ...more})
const publish = async (id, more) => { const p = await begin(id, key(), more); return s.call('publisher', 'publish_commit', {p_id: p.id}) }
const live = id => one('select * from published_content where item_id = $1', [id])
const file = async (name, {bucket = 'media-private', who = 'editor', check = true} = {}) => {
  await s.as(who, `insert into storage.objects (bucket_id, name, metadata) values ($1, $2, '{"mimetype":"image/webp","size":10}')`, [bucket, name])
  if (bucket !== 'media-private') return
  const id = await s.call(who, 'media_add', {p_path: name, p_title: 'x'}); if (check) await q('select public.media_verified($1, true)', [id]); return id
}
const uuid = i => `${String(i).padStart(8, '0')}-0000-4000-9000-000000000000.webp`
before(async () => { s = await database({seed: true}) })

describe('publishing in stages', () => {
  test('a repeated request publishes once; a key cannot be used for something else', async () => {
    const id = await make('once'), k = key(), a = await begin(id, k), b = await begin(id, k); assert.equal(a.id, b.id)
    const x = await s.call('publisher', 'publish_commit', {p_id: a.id}), y = await s.call('publisher', 'publish_commit', {p_id: a.id}); assert.equal(x.revision, y.revision); assert.equal(y.repeated, true)
    assert.equal((await q('select * from content_revisions where item_id = $1', [id])).length, 1); assert.equal((await begin(id, k)).state, 'published')
    await assert.rejects(begin(await make('other'), k), code('PT409', 'key_reused'))
  })
  test('files: private until the publication passes; a failure or a conflict leaves nothing public', async () => {
    const name = uuid(1), media = await file(name), id = await make('files', {cover: media})
    await assert.rejects(file(name, {bucket: 'media-public', who: 'publisher'}), code('42501'), 'no publication, no public copy')
    const p = await begin(id); assert.deepEqual(p.files, [name]); assert.equal((await one('select public_path from media_assets where id = $1', [media])).public_path, null)
    await assert.rejects(file(name, {bucket: 'media-public', who: 'administrator'}), code('42501'), 'someone else’s publication'); await assert.rejects(s.call('publisher', 'publish_commit', {p_id: p.id}), code('PT400', 'media_not_public'))
    await file(name, {bucket: 'media-public', who: 'publisher'}); await save(id, doc('files', {cover: media, tag: 'new'}))                         // someone edits in the middle
    await assert.rejects(s.call('publisher', 'publish_commit', {p_id: p.id}), code('PT409', 'conflict')); assert.equal(await live(id), undefined)
    assert.deepEqual(await s.call('publisher', 'publish_abort', {p_id: p.id, p_error: 'conflict'}), [name]); assert.equal((await one('select public_path from media_assets where id = $1', [media])).public_path, null)
    assert.equal((await s.as('publisher', `delete from storage.objects where bucket_id = 'media-public' and name = $1 returning name`, [name])).length, 1, 'the copy can be taken away')
    assert.equal((await one(`select count(*)::int n from audit_events where action = 'publish_failed'`)).n, 1); await assert.rejects(s.call('publisher', 'publish_commit', {p_id: p.id}), code('PT409', 'publication_closed'))
  })
  test('an interrupted publication is found and cleaned; a file in use is not', async () => {
    const name = uuid(2), id = await make('stuck', {cover: await file(name)}), p = await begin(id); await file(name, {bucket: 'media-public', who: 'publisher'})
    assert.deepEqual((await s.call('administrator', 'media_leftovers'))['media-public'], [], 'still being published'); await q(`update private.publications set started_at = now() - interval '1 hour' where id = $1`, [p.id])
    assert.deepEqual((await s.call('administrator', 'media_leftovers'))['media-public'], [name]); assert.equal((await one('select state from private.publications where id = $1', [p.id])).state, 'failed')
    const again = await begin(id); await s.call('publisher', 'publish_commit', {p_id: again.id}); assert.deepEqual((await s.call('administrator', 'media_leftovers'))['media-public'], [])
    await s.call('publisher', 'content_unpublish', {p_item: id}); assert.deepEqual((await s.call('publisher', 'media_leftovers'))['media-public'], [name], 'its delivery ends with the page')
    await assert.rejects(s.call('editor', 'media_leftovers'), code('PT403'))
  })
  test('with private delivery nothing is copied; visitors may read a file only while something public uses it', async () => {
    await q(`update private.platform_config set value = 'private' where key = 'media_delivery'`)
    const name = uuid(3), id = await make('private-delivery', {cover: await file(name)}), reads = async () => (await s.as('visitor', `select name from storage.objects where bucket_id = 'media-private' and name = $1`, [name])).length
    assert.equal(await reads(), 0); assert.deepEqual((await begin(id)).files, []); await publish(id); assert.equal(await reads(), 1); assert.equal((await s.as('visitor', 'select name from storage.objects')).length, 1, 'only that one')
    await s.call('publisher', 'content_archive', {p_item: id, p_archived: true}); assert.equal(await reads(), 0); await q(`update private.platform_config set value = 'copy' where key = 'media_delivery'`)
  })
  test('a file the server has not checked cannot be published, and nobody can mark it themselves', async () => {
    const id = await make('unchecked', {cover: await file(uuid(4), {check: false})}); await assert.rejects(begin(id), code('PT400', 'media_not_checked'))
    for (const who of ['visitor', 'editor', 'owner']) await assert.rejects(s.call(who, 'media_verified', {p_id: people.owner, p_ok: true}), code('42501'))
  })
  test('the live-site number grows with every public change, and only then', async () => {
    const v = async () => Number((await one('select version from site_state')).version), id = await make('counted'); const a = await v(); await save(id, doc('counted', {tag: 'x'})); assert.equal(await v(), a)
    await publish(id); const b = await v(); assert.ok(b > a); await s.call('publisher', 'content_unpublish', {p_item: id}); const c = await v(); assert.ok(c > b); await q('update site_settings set sound_volume = sound_volume'); assert.ok(await v() > c)
    const snap = await s.call('visitor', 'site_snapshot'); assert.equal(snap.version, await v()); assert.ok(!JSON.stringify(snap).includes('counted')); assert.ok(snap.rows.length > 10)
  })
})

describe('redirects', () => {
  const add = (p_source, p_target, more = {}) => s.call('publisher', 'redirect_save', {p_id: null, p_source, p_target, ...more})
  test('a changed address keeps working, without chains, and a live page wins', async () => {
    const id = await make('first'); await publish(id); await save(id, doc('second')); const p = await begin(id); assert.deepEqual(p.moves[0], {from: '/projects/first/', to: '/projects/second/'}); await s.call('publisher', 'publish_commit', {p_id: p.id})
    await save(id, doc('third')); await publish(id); const all = await q(`select source, target, status from redirects where target like '%third/' order by source`)
    assert.deepEqual(all.map(x => x.source), ['/en/projects/first/', '/en/projects/second/', '/projects/first/', '/projects/second/']); assert.ok(all.every(x => x.status === 301))
    const other = (await s.call('editor', 'content_create', {p_kind: 'project', p_key: 'newcomer', p_doc: doc('first')})).id; await publish(other); assert.deepEqual((await q(`select source from redirects where source like '%/first/'`)), [], 'a live page wins')
  })
  test('loops, chains, conflicts and unsafe addresses are refused', async () => {
    await publish(await make('landing')); await add('/old', '/projects/landing/'); await assert.rejects(add('/old/', '/'), code('PT409', 'redirect_exists')); await assert.rejects(add('/older/', '/old/'), code('PT409', 'redirect_chain'))
    await assert.rejects(add('/same/', '/same'), code('PT400', 'redirect_loop')); await assert.rejects(add('/projects/landing/', '/'), code('PT409', 'redirect_conflict')); await assert.rejects(add('/x/', '/nowhere/'), code('PT400', 'redirect_target'))
    for (const bad of ['https://evil.test/', '//evil.test', '/a/../b', '/admin/x', '/mcp', '/a b', '/a?x=1', 'a', '/%2e%2e/', '/\\evil']) { await assert.rejects(add(bad, '/'), code('PT400', 'invalid_path'), bad); await assert.rejects(add('/fine/', bad), code('PT400', 'invalid_path'), bad) }
    await assert.rejects(s.call('editor', 'redirect_save', {p_id: null, p_source: '/e/', p_target: '/'}), code('PT403')); await add('/off/', '/', {p_active: false}); assert.ok(!(await s.as('visitor', 'select source from redirects')).some(x => x.source === '/off/'))
  })
})

describe('private previews', () => {
  test('bound to one version, ends by time, by hand and with its maker', async () => {
    const id = await make('preview', {results: [{value: '1', evidence: 'سري'}]}), v = await version(id), mk = async (who = 'editor') => s.call(who, 'preview_create', {p_item: id, p_version: v}), open = p_token => s.call('visitor', 'preview_open', {p_token})
    const a = await mk(), x = await open(a.token); assert.equal(x.version, v); assert.ok(x.current); assert.ok(!JSON.stringify(x).includes('سري')); await save(id, doc('preview', {tag: 'later'})); const y = await open(a.token); assert.equal(y.data.tag, undefined); assert.equal(y.current, false)
    await assert.rejects(mk(), code('PT409')); await assert.rejects(open('f'.repeat(64)), code('PT404')); assert.ok(!(await q('select token_hash from private.previews')).some(r => r.token_hash === a.token), 'only a hash is stored')
    await q(`update private.previews set expires_at = now() - interval '1 second'`); await assert.rejects(open(a.token), code('PT410')); const w = await version(id), b = await s.call('editor', 'preview_create', {p_item: id, p_version: w}); await s.call('editor', 'preview_revoke', {p_item: id}); await assert.rejects(open(b.token), code('PT410'))
    const c = await s.call('viewer', 'preview_create', {p_item: id, p_version: w}); await q('delete from private.user_roles where user_id = $1', [people.viewer]); await assert.rejects(open(c.token), code('PT410')); await q(`insert into private.user_roles values ($1, 'viewer')`, [people.viewer]); await assert.rejects(s.call('sales', 'preview_create', {p_item: id, p_version: w}), code('PT403'))
  })
})

describe('connected assistants', () => {
  const all = ['content:read', 'design:read', 'media:read', 'seo:read', 'content:draft', 'design:draft', 'seo:draft', 'publish:request', 'publish:approve'], editorScopes = all.filter(x => !/design:draft|publish:approve/.test(x))
  const connect = (who, client, p_scopes) => s.call(who, 'ai_connect', {p_client_id: client, p_client_name: 'Claude', p_client_host: 'claude.ai', p_scopes})
  const as = (who, client, name, args, more = {}) => s.call(who, name, args, {client, ...more}), write = (who, client, tool, args, k = key()) => as(who, client, 'connector_write', {p_key: k, p_tool: tool, p_args: args})
  before(async () => { await connect('owner', 'c-owner', all); await connect('editor', 'c-editor', editorScopes); await connect('publisher', 'c-read', ['content:read']) })
  const draft = async (slug, who = 'owner', client = 'c-owner') => write(who, client, 'create_project_draft', {action: 'create', kind: 'project', key: slug, doc: doc(slug)})

  test('a token alone opens nothing: connection, audience, expiry and revocation are checked on every call', async () => {
    const x = {p_tool: 'list_pages'}; assert.equal((await as('owner', 'c-owner', 'connector_begin', x)).role, 'owner')
    await assert.rejects(as('owner', 'unknown', 'connector_begin', x), code('PT401')); await assert.rejects(as('editor', 'c-owner', 'connector_begin', x), code('PT401'), 'another person’s connection'); await assert.rejects(as('owner', 'c-owner', 'connector_begin', x, {aud: 'authenticated'}), code('PT401')); await assert.rejects(as('owner', 'c-owner', 'connector_begin', x, {aud: 'https://evil.test/mcp'}), code('PT401'))
    await connect('viewer', 'c-tmp', ['content:read']); await s.call('viewer', 'ai_revoke'); await assert.rejects(as('viewer', 'c-tmp', 'connector_begin', x), code('PT401')); assert.equal((await s.as('viewer', 'select id from content_items', [], {client: 'c-tmp'})).length, 0, 'also straight at the data API')
    await connect('viewer', 'c-old', ['content:read']); await q(`update private.ai_connections set expires_at = now() where client_id = 'c-old'`); await assert.rejects(as('viewer', 'c-old', 'connector_begin', x), code('PT401'))
  })
  test('never more than its person, never more than was granted', async () => {
    await assert.rejects(connect('editor', 'x', ['publish:approve']), code('PT403', 'scope_not_allowed')); await assert.rejects(connect('editor', 'x', ['design:draft']), code('PT403')); await assert.rejects(connect('sales', 'x', ['content:read']), code('PT403')); await assert.rejects(connect('owner', 'x', ['leads:read']), code('PT403')); await assert.rejects(connect('owner', 'x', []), code('PT400'))
    await assert.rejects(write('publisher', 'c-read', 'create_project_draft', {action: 'create', kind: 'project', key: 'nope', doc: doc('nope')}), code('PT403', 'scope_missing')); assert.equal((await s.as('publisher', `select id from content_items where kind = 'global'`, [], {client: 'c-read'})).length, 0, 'design was not granted'); assert.equal((await s.as('publisher', 'select id from media_assets', [], {client: 'c-read'})).length, 0)
    await q(`update private.user_roles set role = 'viewer' where user_id = $1`, [people.editor]); await assert.rejects(draft('demoted', 'editor', 'c-editor'), code('PT403')); await q(`update private.user_roles set role = 'editor' where user_id = $1`, [people.editor])
  })
  test('its token is useless outside the connector: requests, team, users, settings, log, publishing, its own grants', async () => {
    const t = {client: 'c-owner'}, id = (await draft('direct')).id, v = 1
    await brief(); for (const table of ['messages', 'lead_notes', 'audit_events', 'profiles']) assert.equal((await s.as('owner', `select * from ${table}`, [], t)).length, 0, table)
    for (const [f, a] of [['content_save', {p_item: id, p_version: v, p_doc: doc('x')}], ['content_publish', {p_item: id, p_version: v}], ['publish_begin', {p_item: id, p_version: v, p_key: key()}], ['content_unpublish', {p_item: id}], ['content_archive', {p_item: id, p_archived: true}], ['team_list', {}], ['users_list', {}], ['user_set_role', {p_user: people.viewer, p_role: 'owner'}], ['leads_export', {}], ['alerts_get', {}], ['ai_status', {}], ['ai_revoke', {}], ['ai_connect', {p_client_id: 'c-owner', p_client_name: '', p_client_host: '', p_scopes: all}], ['requests_list', {}], ['request_decide', {p_id: id, p_decision: 'approve'}], ['redirect_save', {p_id: null, p_source: '/q/', p_target: '/'}], ['system_health', {}], ['media_leftovers', {}]]) await assert.rejects(s.call('owner', f, a, t), code('PT403'), f)
    assert.equal((await s.as('owner', 'update site_settings set sound_volume = 1 where id returning id', [], t)).length, 0); assert.equal((await s.as('owner', 'delete from messages returning id', [], t)).length, 0); await assert.rejects(s.as('owner', 'select * from private.ai_connections', [], t), code('42501'))
    await assert.rejects(s.as('owner', `insert into storage.objects (bucket_id, name) values ('media-private', '${uuid(9)}')`, [], t), code('42501'))
  })
  const brief = () => s.call('visitor', 'send_enquiry', {sender_name: 'n', sender_email: 'n@x.co'})
  test('changes: repeated safely, stopped by a newer version, recorded with the client’s name', async () => {
    const k = key(), a = await write('editor', 'c-editor', 'create_article_draft', {action: 'create', kind: 'article', key: 'ai-1', doc: doc('ai-1')}, k), b = await write('editor', 'c-editor', 'create_article_draft', {action: 'create', kind: 'article', key: 'ai-1', doc: doc('ai-1')}, k); assert.equal(a.id, b.id); assert.equal(b.repeated, true)
    await assert.rejects(write('editor', 'c-editor', 'create_article_draft', {action: 'create', kind: 'article', key: 'ai-2', doc: doc('ai-2')}, k), code('PT409', 'key_reused')); await save(a.id, doc('ai-1', {summary: L('بشر')}))
    await assert.rejects(write('editor', 'c-editor', 'update_article', {action: 'save', item: a.id, version: 1, doc: doc('ai-1')}), code('PT409', 'conflict')); const e = await one(`select * from audit_events where action = 'ai_create_article_draft'`); assert.equal(e.client, 'Claude'); assert.equal(e.actor, people.editor)
    await assert.rejects(write('editor', 'c-editor', 'update_article', {action: 'save', item: a.id, version: 2, doc: doc('ai-1', {body: L('[x](javascript:alert(1))')})}), code('PT400', 'unsafe_link'))
  })
  test('what only a person can confirm is refused by the database itself', async () => {
    const w = (d, kind = 'page') => write('owner', 'c-owner', 'create_page_draft', {action: 'create', kind, key: 'p-' + ++n, doc: {...doc('p-' + n), ...d}}); for (const [d, kind] of [[{legal: true, approved: true}], [{concept: false}, 'project']]) await assert.rejects(w(d, kind), code('PT403', 'person_only')); for (const kind of ['client', 'testimonial', 'global', 'template']) await assert.rejects(w({}, kind), code('PT400', 'wrong_kind'))
    const p = await w({legal: true, approved: false}); await assert.rejects(write('owner', 'c-owner', 'update_page', {action: 'save', item: p.id, version: 1, doc: {...doc('p-' + n), legal: true, approved: true}}), code('PT403', 'person_only'))
  })
  test('search-only access cannot change the text', async () => {
    const id = (await draft('seo-only')).id; await connect('administrator', 'c-seo', ['seo:read', 'seo:draft']); const w = d => write('administrator', 'c-seo', 'update_seo', {action: 'save', item: id, version: 1, doc: d})
    await assert.rejects(w(doc('seo-only', {tag: 'x'})), code('PT403', 'scope_missing')); assert.equal((await w(doc('seo-only', {seo: {title: L('بحث')}}))).version, 2)
  })
  test('publishing needs a person’s approval of that exact version, once, within 15 minutes', async () => {
    const id = (await draft('approve')).id, ask = v => write('owner', 'c-owner', 'request_publish', {action: 'request_publish', item: id, version: v}), pub = (request, v) => write('owner', 'c-owner', 'publish_revision', {action: 'publish', item: id, version: v, request}), decide = (p_id, d = 'approve', who = 'publisher') => s.call(who, 'request_decide', {p_id, p_decision: d})
    const a = await ask(1); await assert.rejects(pub(a.request, 1), code('PT403', 'approval_missing')); await assert.rejects(decide(a.request, 'approve', 'editor'), code('PT403')); await decide(a.request)
    await write('owner', 'c-owner', 'update_project', {action: 'save', item: id, version: 1, doc: doc('approve', {tag: 'sneaky'})}); await assert.rejects(pub(a.request, 2), code('PT403', 'approval_missing')); await assert.rejects(pub(a.request, 1), code('PT409')); assert.equal((await one('select state from private.publication_requests where id = $1', [a.request])).state, 'superseded')
    const b = await ask(2); await decide(b.request); await q(`update private.publication_requests set expires_at = now() - interval '1 second' where id = $1`, [b.request]); await assert.rejects(pub(b.request, 2), code('PT403', 'approval_expired'))
    const c = await ask(2); assert.notEqual(c.request, b.request); await decide(c.request); await decide(c.request, 'revoke'); await assert.rejects(pub(c.request, 2), code('PT403')); const d = await ask(2); await decide(d.request)
    await assert.rejects(write('editor', 'c-editor', 'publish_revision', {action: 'publish', item: id, version: 2, request: d.request}), code('PT403')); assert.equal((await pub(d.request, 2)).version, 2); assert.equal((await live(id)).data.tag, 'sneaky'); await assert.rejects(pub(d.request, 2), code('PT403', 'approval_missing'), 'used once')
  })
  test('theme and motion follow the same rule; the motion screen and the draft stay in step', async () => {
    const m = await one(`select * from content_items where key = 'motion'`), next = {...m.draft, wing: false}, v = (await write('owner', 'c-owner', 'update_motion_settings', {action: 'save', item: m.id, version: m.version, doc: next})).version
    assert.notEqual((await one('select motion from site_settings')).motion?.wing, false); const r = await write('owner', 'c-owner', 'request_publish', {action: 'request_publish', item: m.id, version: v}); await s.call('owner', 'request_decide', {p_id: r.request, p_decision: 'approve'}); await write('owner', 'c-owner', 'publish_revision', {action: 'publish', item: m.id, version: v, request: r.request})
    assert.equal((await one('select motion from site_settings')).motion.wing, false); await s.as('owner', `update site_settings set motion = '{"wing": true}' where id`); assert.equal((await one(`select draft from content_items where key = 'motion'`)).draft.wing, true)
  })
  test('calling too often is stopped', async () => {
    let last; for (let i = 0; i < 121; i++) last = await as('publisher', 'c-read', 'connector_begin', {p_tool: 'list_pages'}); assert.equal(last.limited, true)
    let stopped = 0; for (let i = 0; i < 32; i++) await draft('many-' + i).catch(e => { assert.equal(e.code, 'PT429'); stopped++ }); assert.ok(stopped > 0)
  })
  test('nothing connects while the server address is empty; the token hook only touches outside applications', async () => {
    const hook = async claims => (await one('select public.access_token_hook($1) h', [JSON.stringify({user_id: people.owner, claims})])).h.claims.aud
    assert.equal(await hook({aud: 'authenticated', client_id: 'x'}), RESOURCE); assert.equal(await hook({aud: 'authenticated'}), 'authenticated')
    const off = await database({seed: false, mcp: false}); await assert.rejects(off.call('owner', 'ai_connect', {p_client_id: 'c', p_client_name: '', p_client_host: '', p_scopes: ['content:read']}), code('PT409', 'ai_off')); await off.db.close()
  })
})

test('one address cannot use up everyone’s allowance', async () => {
  const from = (ip, i) => s.as('visitor', `select public.send_enquiry('n', '${ip.replace(/\W/g, '')}${i}@x.co')`, [], {headers: {'cf-connecting-ip': ip}}); for (let i = 0; i < 15; i++) await from('1.2.3.4', i)
  await assert.rejects(from('1.2.3.4', 99), code('PT429')); await from('5.6.7.8', 1); assert.ok(!(await q('select source from private.enquiry_sources')).some(x => x.source.includes('1.2.3')))
})
test('every privileged function has a fixed search path and no surprise callers', async () => {
  assert.deepEqual(await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prosecdef and not coalesce(p.proconfig::text like '%search_path=%', false)`), [])
  assert.deepEqual((await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute') order by 1`)).map(x => x.proname), ['alerts_claim', 'alerts_done', 'can', 'media_is_public', 'preview_open', 'send_enquiry', 'send_message', 'site_snapshot'])
  assert.deepEqual(await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity`), [])
})
test('the migration can run again and keeps everything', async () => {
  const count = async () => (await q(`select (select count(*) from content_items) a, (select count(*) from published_content) b, (select count(*) from private.ai_connections) c, (select count(*) from redirects) d, (select value from private.platform_config where key = 'ip_salt') e`))[0]
  const x = await count(); await file(uuid(20), {check: false}); await s.db.exec(await s.sql('7-platform.sql')); assert.deepEqual(await count(), x); assert.equal((await one('select verified_at from media_assets where path = $1', [uuid(20)])).verified_at, null, 'a new file is not waved through')
})
