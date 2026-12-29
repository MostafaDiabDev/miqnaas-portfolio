// Permissions, publishing and history, enforced by the database itself.
import assert from 'node:assert/strict'
import {before, describe, test} from 'node:test'
import {database, people} from './helpers/database.mjs'

const L = (ar, en = ar) => ({ar, en})
const project = (slug, more = {}) => ({title: L('مشروع ' + slug, slug), slug: L(slug), ...more})
const code = expected => e => { assert.equal(e.code, expected, `${e.code} ${e.message}`); return true }
let s
before(async () => { s = await database({seed: false}) })
const make = (who, slug, more, kind = 'project') => s.call(who, 'content_create', {p_kind: kind, p_key: slug, p_doc: project(slug, more)})
const version = async id => (await s.db.query('select version from content_items where id = $1', [id])).rows[0].version
const publish = async (who, id) => s.call(who, 'content_publish', {p_item: id, p_version: await version(id)})

describe('migration', () => {
  test('keeps old data and can run twice', async () => {
    const t = await database({seed: false, platform: false, before: async db => {
      await db.exec(`select public.send_enquiry('سارة', 'sara@x.co', 'هدف', 'نص', '{"budget":"10"}'); update public.messages set status = 'archived'; update public.site_settings set sound_enabled = false, sound_volume = 35`)
    }})
    await t.db.exec(await t.sql('4-studio.sql')); await t.db.exec(await t.sql('7-platform.sql')); await t.db.exec(await t.sql('8-handover.sql'))
    // The older file would bring back older rules, so it must not run after the newer one. All of it is refused.
    await assert.rejects(t.db.exec('begin;' + await t.sql('4-studio.sql') + 'commit;'), code('42P13')); await t.db.exec('rollback'); assert.match((await t.db.query(`select prosrc from pg_proc where proname = 'can'`)).rows[0].prosrc, /scope_allows/)
    const [m] = (await t.db.query('select * from messages')).rows, [x] = (await t.db.query('select * from site_settings')).rows
    assert.equal(m.status, 'archived'); assert.equal(m.stage, 'new'); assert.deepEqual(m.details, {budget: '10'})
    assert.equal(x.sound_enabled, false); assert.equal(x.sound_volume, 35)
    assert.equal((await t.db.query('select role from private.user_roles where user_id = $1', [people.owner])).rows[0].role, 'owner')
  })
  test('the current live dashboard keeps working on the new schema', async () => {
    await s.call('visitor', 'send_message', {sender_name: 'قديم', sender_email: 'old@x.co'})
    const [m] = await s.as('owner', `select * from messages where email = 'old@x.co'`)
    assert.ok(m)
    assert.equal((await s.as('owner', `update messages set status = 'read' where id = $1 returning id`, [m.id])).length, 1)
    assert.equal((await s.as('owner', 'update site_settings set sound_volume = 40 where id returning id')).length, 1)
    assert.equal((await s.as('owner', 'delete from messages where id = $1 returning id', [m.id])).length, 1)
  })
  test('an admin added the old way becomes an owner', async () => {
    const t = await database({seed: false})
    await t.db.query('insert into private.admins values ($1)', [people.stranger])
    assert.equal((await t.call('stranger', 'my_access')).role, 'owner')
  })
})

describe('who may do what', () => {
  test('visitors and accounts without a role reach nothing private', async () => {
    for (const table of ['content_items', 'content_localizations', 'content_revisions', 'media_assets', 'audit_events', 'messages', 'lead_notes', 'profiles', 'media_references']) {
      await assert.rejects(s.as('visitor', `select * from ${table}`), code('42501'), table)
      assert.equal((await s.as('stranger', `select * from ${table}`)).length, 0, table)
    }
    await assert.rejects(s.call('visitor', 'content_create', {p_kind: 'page', p_key: 'x', p_doc: project('x')}), code('42501'))
    await assert.rejects(make('stranger', 'x'), code('PT403'))
    await assert.rejects(s.as('stranger', `insert into private.user_roles values ('${people.stranger}', 'owner')`), code('42501'))
    assert.equal((await s.call('stranger', 'my_access')).role, null)
  })
  test('nobody writes content tables directly', async () => {
    const {id} = await make('owner', 'direct')
    for (const query of [`update content_items set version = 9 where id = '${id}'`, `insert into published_content select * from published_content`, `delete from content_revisions`, `insert into audit_events (action) values ('x')`, `update media_assets set title = 'x'`]) {
      await assert.rejects(s.as('owner', query), code('42501'), query)
    }
  })
  test('editor drafts but cannot publish, order, feature or touch design', async () => {
    const {id} = await make('editor', 'by-editor')
    await s.call('editor', 'content_save', {p_item: id, p_version: 1, p_doc: project('by-editor', {note: 1})})
    await s.call('editor', 'content_request_publish', {p_item: id, p_version: 2})
    await assert.rejects(publish('editor', id), code('PT403'))
    await assert.rejects(s.call('editor', 'content_order', {p_kind: 'project', p_items: [id]}), code('PT403'))
    await assert.rejects(s.call('editor', 'content_feature', {p_items: [id]}), code('PT403'))
    await assert.rejects(make('editor', 'tpl', {}, 'template'), code('PT403'))
    await assert.rejects(s.call('editor', 'users_list'), code('PT403'))
    assert.equal((await s.as('editor', 'select * from messages')).length, 0)
    await publish('publisher', id)
    await assert.rejects(s.call('editor', 'content_archive', {p_item: id, p_archived: true}), code('PT403'), 'archiving a published item takes it off the site')
  })
  test('sales handles leads only', async () => {
    await s.call('visitor', 'send_enquiry', {sender_name: 'عميل', sender_email: 'lead@x.co', answers: {budget: '10'}})
    const [lead] = await s.as('sales', `select * from messages where email = 'lead@x.co'`)
    await s.call('sales', 'lead_update', {p_id: lead.id, p_stage: 'qualified', p_assigned_to: people.sales})
    await s.call('sales', 'lead_note', {p_id: lead.id, p_body: 'اتصلنا'})
    await s.as('sales', `update messages set status = 'read' where id = $1`, [lead.id])
    const [after] = await s.as('sales', 'select * from messages where id = $1', [lead.id])
    assert.deepEqual([after.stage, after.assigned_to, after.status], ['qualified', people.sales, 'read'])
    await assert.rejects(s.call('sales', 'lead_update', {p_id: lead.id, p_stage: 'nonsense'}), code('PT400'))
    await assert.rejects(s.call('sales', 'lead_update', {p_id: lead.id, p_assigned_to: people.editor}), code('PT400'))
    assert.ok((await s.as('sales', 'select * from leads_export()')).length >= 1)
    await assert.rejects(make('sales', 'nope'), code('PT403'))
    assert.equal((await s.as('sales', 'select * from content_items')).length, 0)
    assert.equal((await s.as('sales', 'update site_settings set sound_volume = 1 where id returning id')).length, 0)
    assert.equal((await s.as('sales', 'delete from messages returning id')).length, 0)
  })
  test('viewer reads content, never leads, and changes nothing', async () => {
    const {id} = await make('owner', 'for-viewer')
    assert.ok((await s.as('viewer', 'select * from content_items')).length > 0)
    assert.equal((await s.as('viewer', 'select * from messages')).length, 0)
    await assert.rejects(s.call('viewer', 'content_save', {p_item: id, p_version: 1, p_doc: project('for-viewer')}), code('PT403'))
    await assert.rejects(s.as('viewer', 'select * from leads_export()'), code('PT403'))
  })
  test('only owners manage roles, and the last owner stays', async () => {
    await assert.rejects(s.call('administrator', 'user_set_role', {p_user: people.stranger, p_role: 'viewer'}), code('PT403'))
    await assert.rejects(s.call('owner', 'user_set_role', {p_user: people.owner, p_role: 'viewer'}), code('PT409'))
    await assert.rejects(s.call('owner', 'user_set_role', {p_user: people.stranger, p_role: 'king'}), code('PT400'))
    await s.call('owner', 'user_set_role', {p_user: people.stranger, p_role: 'viewer'})
    assert.equal((await s.call('stranger', 'my_access')).role, 'viewer')
    await s.call('owner', 'user_set_role', {p_user: people.stranger, p_role: null})
    assert.equal((await s.call('stranger', 'my_access')).role, null)
  })
  test('an account with a second factor has no access until it is used', async () => {
    const t = await database({seed: false})
    await t.db.query(`insert into auth.mfa_factors values ($1, 'verified')`, [people.owner])
    const half = await t.call('owner', 'my_access')
    assert.deepEqual([half.role, half.needs_mfa, half.permissions.length], [null, true, 0])
    assert.equal((await t.as('owner', 'select * from messages')).length, 0)
    assert.equal((await t.call('owner', 'my_access', {}, 'aal2')).role, 'owner')
  })
})

describe('content', () => {
  test('drafts are private, publishing copies one version, unpublishing removes it', async () => {
    const {id} = await make('owner', 'flow')
    assert.equal((await s.as('visitor', `select * from published_content where key = 'flow'`)).length, 0)
    await publish('publisher', id)
    await s.call('editor', 'content_save', {p_item: id, p_version: 1, p_doc: project('flow', {title: L('سري', 'Secret')})})
    const [live] = await s.as('visitor', `select * from published_content where key = 'flow'`)
    assert.equal(live.data.title.en, 'flow')
    await s.call('publisher', 'content_unpublish', {p_item: id})
    assert.equal((await s.as('visitor', `select * from published_content where key = 'flow'`)).length, 0)
  })
  test('two people cannot overwrite each other', async () => {
    const {id} = await make('owner', 'race')
    await s.call('editor', 'content_save', {p_item: id, p_version: 1, p_doc: project('race', {a: 1})})
    await assert.rejects(s.call('owner', 'content_save', {p_item: id, p_version: 1, p_doc: project('race', {b: 1})}), e => code('PT409')(e) && e.detail === '2')
    await assert.rejects(s.call('owner', 'content_publish', {p_item: id, p_version: 1}), code('PT409'))
    assert.equal((await s.db.query('select draft from content_items where id = $1', [id])).rows[0].draft.a, 1)
  })
  test('history is append-only and restoring makes a new draft', async () => {
    const {id} = await make('owner', 'past', {step: 'one'})
    await publish('owner', id)
    await s.call('owner', 'content_save', {p_item: id, p_version: 1, p_doc: project('past', {step: 'two'})})
    await publish('owner', id)
    const old = (await s.db.query('select id from content_revisions where item_id = $1 and number = 1', [id])).rows[0].id
    assert.equal((await s.call('editor', 'content_restore', {p_item: id, p_revision: old, p_version: 2})).version, 3)
    const [item] = (await s.db.query('select draft, published_version from content_items where id = $1', [id])).rows
    assert.deepEqual([item.draft.step, item.published_version], ['one', 2])
    assert.equal((await s.as('visitor', `select data from published_content where key = 'past'`))[0].data.step, 'two')
    await assert.rejects(s.db.query(`update content_revisions set note = 'x' where id = $1`, [old]), code('PT403'))
    await assert.rejects(s.db.query('delete from audit_events'), code('PT403'))
  })
  test('documents are checked', async () => {
    const bad = [[{slug: L('Bad Slug')}, 'PT400'], [{link: 'javascript:alert(1)'}, 'PT400'], [{link: ' JavaScript:alert(1)'}, 'PT400'], [{text: '[x](javascript:alert(1))'}, 'PT400'], [{link: 'data:text/html,x'}, 'PT400'],
      [{blocks: [{id: 'aaaa', type: 'hero', schemaVersion: 1, props: {}}, {id: 'aaaa', type: 'hero', schemaVersion: 1, props: {}}]}, 'PT400'], [{blocks: [{id: 'aaaa', type: '<script>', schemaVersion: 1, props: {}}]}, 'PT400'], [{blocks: 'x'}, 'PT400'], [{big: 'x'.repeat(400001)}, 'PT400']]
    for (const [more, expected] of bad) await assert.rejects(s.call('owner', 'content_create', {p_kind: 'page', p_key: 'bad', p_doc: {...project('bad'), ...more}}), code(expected), JSON.stringify(more).slice(0, 60))
    await assert.rejects(make('owner', 'admin', {}, 'page'), code('PT400'), 'reserved address')
    await s.call('owner', 'content_create', {p_kind: 'page', p_key: 'fine', p_doc: project('fine', {title: L('Data: the story'), blocks: [{id: 'b-01', type: 'richText', schemaVersion: 1, props: {text: L('<script>x</script>')}}]})})
    await make('owner', 'taken')
    await assert.rejects(s.call('owner', 'content_create', {p_kind: 'project', p_key: 'taken-2', p_doc: project('taken')}), code('PT409'))
  })
  test('claims need evidence before they go public', async () => {
    const cases = [['project', {results: [{value: '40%', label: L('نمو')}]}], ['page', {legal: true}], ['client', {}], ['testimonial', {}], ['page', {blocks: [{id: 'stat', type: 'statistics', schemaVersion: 1, props: {items: [{value: '99'}]}}]}]]
    for (const [i, [kind, more]] of cases.entries()) {
      const {id} = await make('owner', 'claim-' + i, more, kind)
      await assert.rejects(publish('owner', id), code('PT400'), kind)
    }
    const {id} = await make('owner', 'claim-ok', {results: [{value: '40%', label: L('نمو'), evidence: 'تقرير موقّع'}]})
    await publish('owner', id)
    const [live] = await s.as('visitor', `select data from published_content where key = 'claim-ok'`)
    assert.deepEqual(live.data.results, [{value: '40%', label: L('نمو')}], 'visitors see the figure, never the evidence')
    assert.equal((await s.db.query('select draft from content_items where id = $1', [id])).rows[0].draft.results[0].evidence, 'تقرير موقّع')
  })
  test('order and featured reach the public table; only published projects can be featured', async () => {
    const a = (await make('owner', 'f-a')).id, b = (await make('owner', 'f-b')).id
    await assert.rejects(s.call('owner', 'content_feature', {p_items: [a]}), code('PT400'))
    await publish('owner', a); await publish('owner', b)
    await s.call('publisher', 'content_feature', {p_items: [b, a]}); await s.call('publisher', 'content_order', {p_kind: 'project', p_items: [b, a]})
    const rows = await s.as('visitor', `select key, featured_rank from published_content where key in ('f-a', 'f-b') order by featured_rank`)
    assert.deepEqual(rows.map(r => r.key), ['f-b', 'f-a'])
    await s.call('owner', 'content_archive', {p_item: b, p_archived: true})
    assert.equal((await s.as('visitor', `select * from published_content where key = 'f-b'`)).length, 0)
    await assert.rejects(s.call('owner', 'content_save', {p_item: b, p_version: 1, p_doc: project('f-b')}), code('PT409'))
  })
})

describe('media', () => {
  const name = n => `00000000-0000-4000-9000-00000000000${n}.webp`
  const upload = (who, bucket, file, mime = 'image/webp') => s.as(who, 'insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)', [bucket, file, JSON.stringify({mimetype: mime, size: 1200})])
  test('upload, use, publish, and removal rules', async () => {
    await assert.rejects(upload('visitor', 'media-private', name(1)), code('42501')); await assert.rejects(upload('viewer', 'media-private', name(1)), code('42501'))
    await assert.rejects(upload('editor', 'media-private', 'evil.svg'), code('42501')); await assert.rejects(upload('editor', 'media-public', name(1)), code('42501'))
    await upload('editor', 'media-private', name(1))
    assert.equal((await s.as('visitor', `select * from storage.objects where bucket_id = 'media-private'`)).length, 0)
    await assert.rejects(s.call('editor', 'media_add', {p_path: name(9), p_title: 'x'}), code('PT404'))
    const id = await s.call('editor', 'media_add', {p_path: name(1), p_title: 'صورة'})
    const item = (await make('owner', 'with-media', {cover: id})).id
    await assert.rejects(publish('owner', item), e => code('PT400')(e) && e.message === 'media_not_checked'); await s.db.query('select public.media_verified($1, true)', [id])
    await assert.rejects(publish('owner', item), e => code('PT400')(e) && e.message === 'media_not_public')
    await assert.rejects(s.call('publisher', 'media_mark_public', {p_id: id}), code('PT409')); await assert.rejects(upload('publisher', 'media-public', name(1)), code('42501'), 'only a publication makes a public copy')
    const p = await s.call('owner', 'publish_begin', {p_item: item, p_version: 1, p_key: 'media-test-1'}); await upload('owner', 'media-public', name(1)); await s.call('owner', 'publish_commit', {p_id: p.id})
    const [live] = await s.as('visitor', `select data from published_content where key = 'with-media'`)
    assert.equal(live.data.media[id].path, name(1))
    await assert.rejects(s.call('owner', 'media_archive', {p_id: id, p_archived: true}), code('PT409'))
    await assert.rejects(s.call('editor', 'media_archive', {p_id: id, p_archived: true}), code('PT403'))
  })
})

describe('enquiries', () => {
  test('a retry is stored once and the limit holds', async () => {
    const request_id = '11111111-1111-4111-8111-111111111111', send = (email, answers = {}) => s.call('visitor', 'send_enquiry', {sender_name: 'x', sender_email: email, answers})
    await send('twice@x.co', {request_id}); await send('twice@x.co', {request_id})
    const rows = (await s.db.query(`select details from messages where email = 'twice@x.co'`)).rows
    assert.equal(rows.length, 1); assert.equal(rows[0].details.request_id, undefined)
    for (let i = 0; i < 5; i++) await send('many@x.co')
    await assert.rejects(send('many@x.co'), code('PT429'))
    await assert.rejects(s.call('visitor', 'send_message', {sender_name: 'x', sender_email: 'many@x.co'}), code('PT429'), 'the older endpoint shares the limit')
    await assert.rejects(send('not-an-email'), code('PT422'))
  })
})
