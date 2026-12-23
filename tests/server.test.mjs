// The public server over real HTTP in Cloudflare's runtime: status codes, publishing at once, outages, files, previews, headers.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {after, before, describe, test} from 'node:test'
import {people} from './helpers/database.mjs'
import {signed} from './helpers/supabase.mjs'
import {platform} from './helpers/server.mjs'

let w, s, n = 0
const L = (ar, en = ar) => ({ar, en}), q = async (sql, args) => (await s.db.query(sql, args)).rows, pause = ms => new Promise(r => setTimeout(r, ms)), settle = () => pause(1050)      // the server may reuse an answer for one second
const make = async (kind, slug, more = {}) => (await s.call('editor', 'content_create', {p_kind: kind, p_key: slug, p_doc: {title: L('عنوان ' + slug, slug), slug: L(slug), ...(kind === 'page' ? {blocks: []} : {}), ...more}})).id
const version = async id => (await q('select version from content_items where id = $1', [id]))[0].version
const publish = async id => { const p = await s.call('publisher', 'publish_begin', {p_item: id, p_version: await version(id), p_key: 'server-test-' + ++n}); return s.call('publisher', 'publish_commit', {p_id: p.id}) }
const status = async (path, o) => (await w.get(path, o)).status, to = async path => { const r = await w.get(path); return [r.status, decodeURI(r.headers.get('location') || '').replace(w.site, '/')] }
before(async () => { w = await platform(); s = w.api }); after(() => w?.close())

describe('addresses', () => {
  test('published pages are 200 and complete without JavaScript', async () => {
    for (const [path, text, lang] of [['', 'نحوّل طموحك', 'ar'], ['en/', 'made visible.', 'en'], ['projects/رائحة-تحكى-بالصورة/', 'رائحة تُحكى بالصورة', 'ar'], ['en/projects/identity-starts-on-paper/', 'Identity starts on paper', 'en'], ['services/استراتيجية-العلامة/', 'استراتيجية العلامة', 'ar'], ['projects/', 'أعمالنا', 'ar'], ['en/services/', 'Services', 'en'], ['insights/', 'مقالات', 'ar']]) {
      const r = await w.get(path), body = await r.text(); assert.equal(r.status, 200, path); assert.ok(body.includes(text), path); assert.ok(body.includes(`lang="${lang}"`)); assert.match(body, /<link rel="canonical" href="http/); assert.match(body, /hreflang="x-default"/); assert.ok(!/undefined|\[object/.test(body.replace(/<script[\s\S]*?<\/script>/g, '')), path)
    }
  })
  test('unpublished, draft, legal and unknown addresses are real 404s', async () => { for (const path of ['nope/', 'en/nope/', 'about/', 'الخصوصية/', 'privacy/', 'terms/', 'projects/none/', 'media/x', 'preview/x/', 'api/none', '.env', 'admin.php']) assert.equal(await status(path), 404, path); const b = await (await w.get('en/nope/')).text(); assert.ok(b.includes('lang="en"') && b.includes('noindex')) })
  test('a new page is 200 the moment it is published, and 404 the moment it is not', async () => {
    const id = await make('page', 'launch'); assert.equal(await status('launch/'), 404); await publish(id); assert.equal(await status('launch/'), 200, 'at once'); assert.equal(await status('en/launch/'), 200)
    const etag = (await w.get('launch/')).headers.get('etag'); assert.equal(await status('launch/', {headers: {'if-none-match': etag}}), 304)
    await s.call('publisher', 'content_unpublish', {p_item: id}); await settle(); assert.equal(await status('launch/', {headers: {'if-none-match': etag}}), 404, 'also for a browser that kept a copy'); await publish(id); assert.equal(await status('launch/'), 200)
    await s.call('publisher', 'content_archive', {p_item: id, p_archived: true}); await settle(); assert.equal(await status('launch/'), 404); assert.ok(!(await (await w.get('sitemap.xml')).text()).includes('launch'))
  })
  test('other spellings and old addresses move permanently', async () => {
    assert.deepEqual(await to('projects/scent/'), [301, '/projects/رائحة-تحكى-بالصورة/']); assert.deepEqual(await to('en/projects/a-scent-told-in-light'), [301, '/en/projects/a-scent-told-in-light/']); assert.deepEqual(await to('miqnaas-portfolio/en/'), [301, '/en/'])
    const id = await make('project', 'before'); await publish(id); await s.call('editor', 'content_save', {p_item: id, p_version: 1, p_doc: {title: L('x'), slug: L('after')}}); await publish(id); await settle(); assert.deepEqual(await to('projects/before/'), [301, '/projects/after/']); assert.deepEqual(await to('projects/before/?a=1'), [301, '/projects/after/?a=1']); assert.equal(await status('projects/after/'), 200)
    await s.call('publisher', 'redirect_save', {p_id: null, p_source: '/حملة', p_target: '/', p_status: 302}); await settle(); assert.deepEqual(await to('حملة'), [302, '/'])
  })
  test('bad addresses and methods', async () => { for (const p of ['%', '%ff', 'a//b', '%2e%2e/%2e%2e/etc/passwd', 'x%00', '%5Cevil.test']) assert.ok([400, 404].includes(await status(p)), p); assert.equal(await status('', {method: 'POST'}), 405); assert.equal(await status('', {method: 'HEAD'}), 200); assert.equal((await to('//evil.test/projects/scent'))[1].includes('evil'), false) })
  test('the 3D wing arrives compressed and complete', async () => { const file = await readFile(new URL('../public/wing.glb', import.meta.url)); const r = await w.get('wing.glb'); assert.equal(r.headers.get('content-encoding'), 'gzip'); assert.deepEqual(Buffer.from(await r.arrayBuffer()), file) })
  test('search files', async () => { const x = await (await w.get('sitemap.xml')).text(); assert.ok(x.includes('/projects/') && x.includes('hreflang="en"') && x.includes('<lastmod>')); assert.ok(!/about|privacy|الخصوصية/.test(decodeURI(x))); const home = await (await w.get('en/')).text(); assert.ok(home.includes('"@type":"Organization"')); assert.ok((await (await w.get('en/projects/identity-starts-on-paper/')).text()).includes('BreadcrumbList')) })
})
describe('files', () => {
  test('an uploaded file opens only while something published uses it', async () => {
    const name = '11111111-0000-4000-9000-000000000001.webp', data = Buffer.from('RIFF....WEBPdata'); s.files.set('media-private/' + name, {data, type: 'image/webp'}); await q(`insert into storage.objects (bucket_id, name, metadata) values ('media-private', $1, '{"mimetype":"image/webp","size":16}')`, [name])
    const media = await s.call('editor', 'media_add', {p_path: name, p_title: 'x'}), id = await make('project', 'with-file', {cover: media}), path = `media/${media}.webp`; await q('select public.media_verified($1, true)', [media])
    assert.equal(await status(path), 404); await publish(id); const r = await w.get(path); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/webp'); assert.match(r.headers.get('content-security-policy'), /sandbox/); assert.deepEqual(Buffer.from(await r.arrayBuffer()), data)
    assert.ok((await (await w.get('projects/with-file/')).text()).includes(`/media/${media}.webp`)); assert.equal(await status(`media/${media}.svg`), 404); assert.equal((await q(`select count(*)::int n from storage.objects where bucket_id = 'media-public'`))[0].n, 0, 'nothing was copied anywhere')
    await s.call('publisher', 'content_unpublish', {p_item: id}); await settle(); assert.equal(await status(path), 404)
  })
})
describe('private previews', () => {
  test('show one version, are never cached or indexed, and end', async () => {
    const id = await make('project', 'secret'), v = await version(id), p = await s.call('editor', 'preview_create', {p_item: id, p_version: v}), path = `preview/${p.token}/`, r = await w.get(path), body = await r.text()
    assert.equal(r.status, 200); assert.ok(body.includes('عنوان secret')); assert.match(r.headers.get('cache-control'), /no-store/); assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.equal(r.headers.get('referrer-policy'), 'no-referrer'); assert.ok(body.includes('data-preview="1"')); assert.ok((await (await w.get(path + '?lang=en')).text()).includes('lang="en"'))
    assert.equal(await status(`preview/${'0'.repeat(64)}/`), 404); assert.equal(await status(path + 'media/11111111-0000-4000-9000-000000000001'), 404); await s.call('editor', 'preview_revoke', {p_item: id}); assert.equal(await status(path), 410)
    const t = await s.call('owner', 'preview_create', {p_item: (await q(`select id from content_items where key = 'theme'`))[0].id, p_version: 1}); assert.ok((await (await w.get(`preview/${t.token}/`)).text()).includes('نحوّل طموحك'), 'the theme is seen on the homepage')
  })
  test('a preview cannot make the server fetch something else', async () => { const id = await make('project', 'ssrf'), file = '22222222-0000-4000-9000-000000000001', p = await s.call('editor', 'preview_create', {p_item: id, p_version: 1, p_media: {[file]: 'http://169.254.169.254/latest/meta-data'}}); assert.equal(await status(`preview/${p.token}/media/${file}`), 404) })
})
describe('security', () => {
  test('headers on pages, files and the studio', async () => {
    for (const path of ['', 'nope/', 'admin/', 'app.js', 'healthz', 'sitemap.xml']) { const h = (await w.get(path)).headers; assert.equal(h.get('x-content-type-options'), 'nosniff', path); assert.ok(h.get('referrer-policy'), path); assert.ok(h.get('permissions-policy'), path); assert.ok(h.get('x-request-id') || path === 'app.js', path) }
    const page = (await w.get('')).headers.get('content-security-policy'), admin = (await w.get('admin/')).headers.get('content-security-policy'), canvas = (await w.get('admin/preview.html')).headers.get('content-security-policy')
    for (const csp of [page, admin, canvas]) assert.ok(csp && !/script-src[^;]*unsafe/.test(csp) && /base-uri 'none'/.test(csp), csp); assert.match(page, /frame-ancestors 'none'/); assert.match(admin, /frame-ancestors 'none'/); assert.match(canvas, /frame-ancestors 'self'/); assert.match((await w.get('admin/')).headers.get('x-robots-tag'), /noindex/)
  })
  test('the refresh call needs a person’s own token; cookies mean nothing', async () => {
    const claims = {iss: w.base + '/auth/v1', sub: people.publisher}, call = (token, more = {}) => status('api/refresh', {method: 'POST', headers: {...(token ? {authorization: 'Bearer ' + token} : {}), ...more}})
    assert.equal(await call(), 401); assert.equal(await call('', {cookie: 'sb-access-token=' + signed(claims)}), 401); assert.equal(await call(signed(claims, {forged: true})), 401); assert.equal(await call(signed({...claims, exp: 1})), 401); assert.equal(await call(signed({...claims, iss: 'https://evil.test'})), 401); assert.equal(await call(signed({...claims, client_id: 'x'})), 401); assert.equal(await call(signed(claims)), 200)
    assert.equal((await w.get('api/refresh', {method: 'OPTIONS', headers: {origin: 'https://evil.test'}})).headers.get('access-control-allow-origin'), null)
  })
})
describe('when the database is away', () => {
  test('the last confirmed content stays, says so, and never brings back what was withdrawn', async () => {
    const gone = await make('page', 'withdrawn'); await publish(gone); assert.equal(await status('withdrawn/'), 200); await s.call('publisher', 'content_unpublish', {p_item: gone}); await settle(); assert.equal(await status('withdrawn/'), 404); await pause(300); s.down = true
    try {
      await settle(); const r = await w.get(''); assert.equal(r.status, 200); assert.equal(r.headers.get('x-content-state'), 'last-confirmed'); assert.equal((await w.get('readyz')).status, 503); assert.equal((await w.get('healthz')).status, 200)
      await w.restart(); const again = await w.get('en/'); assert.equal(again.status, 200, 'a new server instance uses the stored copy'); assert.ok((await again.text()).includes('made visible.')); assert.equal(await status('withdrawn/'), 404); assert.equal(await status('api/refresh', {method: 'POST', headers: {authorization: 'Bearer ' + signed({iss: w.base + '/auth/v1', sub: people.owner})}}), 401, 'keys cannot be read, so nobody is let in')
    } finally { s.down = false }
    await settle(); assert.equal((await w.get('readyz')).status, 200); assert.equal((await w.get('')).headers.get('x-content-state'), null)
  })
  test('with no confirmed copy at all it answers 503, never bundled content', async () => { const x = await platform({db: {seed: false}}); try { const r = await x.get(''); assert.equal(r.status, 503); assert.equal(r.headers.get('retry-after'), '30'); assert.ok(!(await r.text()).includes('نحوّل')); assert.equal((await x.get('readyz')).status, 503) } finally { await x.close() } })
})
