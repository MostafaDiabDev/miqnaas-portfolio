// The release candidate: a new, empty database filled by the real scripts, and the website visitors would get from it.
import assert from 'node:assert/strict'
import {after, before, describe, test} from 'node:test'
import {items, media, rows} from '../content/seed.mjs'
import {validate, untranslated, seoGaps} from '../src/studio/schema.js'
import {steps} from '../tools/production_sql.mjs'
import {people, supabaseParts} from './helpers/database.mjs'
import {platform} from './helpers/server.mjs'
import {PGlite} from '@electric-sql/pglite'

const demo = /رائحة تُحكى|هوية تبدأ من الورق|عمارة في راحة|A scent told|Identity starts on paper|Architecture in your palm|lorem ipsum|نموذج تصو|concept by our|Industries we design|قطاعات نصم|example\.com|REPLACE/i
describe('the content', () => {
  test('is valid, complete in both languages, and ready for search', () => {
    for (const x of items) { assert.deepEqual(validate(x.kind, x.data, x.key), [], `${x.kind} ${x.key}`); assert.equal(untranslated(x.kind, x.data, x.key), 0, `${x.kind} ${x.key}`) }
    for (const x of rows.filter(r => ['page', 'service', 'article'].includes(r.kind))) { assert.deepEqual(seoGaps(x.data).filter(g => g !== 'image'), [], x.key); for (const l of ['ar', 'en']) { const d = x.data.seo?.description?.[l] || x.data.summary?.[l]; assert.ok(d.length >= 50 && d.length <= 170, `${x.key} ${l} ${d.length}`) } }
  })
  test('claims nothing that is not there: no projects, clients, quotes, people or figures, and no demo words', () => {
    assert.deepEqual([...new Set(items.map(x => x.kind))].sort(), ['article', 'global', 'page', 'service', 'template', 'term'])
    const text = JSON.stringify([items, media]); assert.ok(!demo.test(text), text.match(demo)?.[0]); assert.ok(!/"type":"(statistics|testimonials|logoMarquee|team)"/.test(text)); assert.ok(!/شريك (رسمي|معتمد)|official partner|certified|award|\d+\s?%/i.test(text.replace(/"focus":"[^"]*"/g, '')))
  })
  test('legal pages stay drafts until the company approves them', () => { for (const k of ['privacy', 'terms']) { const x = items.find(i => i.key === k); assert.ok(x.draft && x.data.legal && !x.data.approved) } })
})
test('a new database: every step runs in order, and it starts without accounts, requests or test data', async () => {
  const db = new PGlite(); await db.exec(supabaseParts); const n = async t => Number((await db.query(`select count(*) n from ${t}`)).rows[0].n)
  for (const [name, sql] of await steps()) await db.exec(sql.replace(/^create extension .*$/gm, '')).catch(e => { throw Error(name + ': ' + e.message) })
  for (const t of ['auth.users', 'private.admins', 'private.user_roles', 'public.messages', 'private.enquiry_sources', 'private.ai_connections', 'private.publication_requests', 'private.lead_alerts']) assert.equal(await n(t), 0, t)
  assert.equal(await n(`public.content_items where kind in ('project', 'client', 'testimonial', 'member')`), 0); assert.equal(await n('public.published_content'), rows.length)
  const {rows: [c]} = await db.query(`select json_object_agg(key, value) j from private.platform_config where key <> 'ip_salt'`); assert.equal(c.j.media_delivery, 'private'); assert.ok(!JSON.stringify(c.j).includes('odneufpnalmvaboyisrd'))
  assert.equal(await n(`pg_tables where schemaname in ('public', 'private') and not rowsecurity`), 0, 'every table has row security')
  const {rows: [{form}]} = await db.query('select form from site_settings'); assert.equal(form.goals.length, rows.find(r => r.key === 'home').data.blocks.find(b => b.type === 'finder').props.items.length, 'goals in the form and in the finder match')
  await db.close()
})
describe('the website', () => {
  let w; before(async () => { w = await platform({db: {seed: 'real'}, folder: 'test-output/server-production'}) }); after(() => w?.close())
  test('every page answers in both languages, every link inside leads somewhere, and no demo word is left', async () => {
    const seen = new Set(), wait = ['/', '/en/']; let pages = 0
    while (wait.length) {
      const path = wait.shift(); if (seen.has(path)) continue; seen.add(path)
      const r = await w.get(path.slice(1)); assert.equal(r.status, 200, path); const text = await r.text(); pages++
      assert.ok(!demo.test(text), path + ' ' + text.match(demo)?.[0]); assert.match(text, /<title>[^<]{5,70}<\/title>/, path); assert.match(text, /<meta name="description"/, path); assert.equal(text.match(/rel="canonical"/g).length, 1); assert.equal(text.match(/hreflang="(ar|en|x-default)" href="http/g).length, 3, path); assert.equal(text.match(/<h1/g).length, 1, path)
      for (const [, href] of text.matchAll(/<a [^>]*href="([^"]+)"/g)) { const to = new URL(href.replaceAll('&amp;', '&'), w.site + path.slice(1)); if (to.origin !== new URL(w.site).origin) continue; if (to.hash && to.pathname === '/' + path.slice(1)) assert.ok(to.hash === '#home' || text.includes(`id="${to.hash.slice(1)}"`), path + ' ' + to.hash); if (!to.pathname.startsWith('/admin')) wait.push(to.pathname) }
    }
    const expected = rows.filter(r => ['page', 'service', 'article'].includes(r.kind)).length * 2
    assert.equal(pages, expected)
    const map = await (await w.get('sitemap.xml')).text(); assert.equal(map.match(/<loc>/g).length, pages + 2, 'and the list of articles in both languages')
  })
  test('the portfolio is honest while it is empty, and old list addresses lead to the new pages', async () => {
    const work = await (await w.get('en/work/')).text(); assert.match(work, /Work worth telling as it happened/); const home = await (await w.get('en/')).text(); assert.ok(!home.includes('id="work"'), 'no empty section on the homepage'); assert.equal(home.match(/class="case"/g).length, 3)
    for (const [a, b] of [['en/services/', '/en/our-services/'], ['en/projects/', '/en/work/']]) { const r = await w.get(a); assert.equal(r.status, 301); assert.equal(r.headers.get('location'), b) }
    assert.equal((await w.get('en/privacy/')).status, 404); assert.equal((await w.get('en/projects/a-scent-told-in-light/')).status, 404)
  })
  test('search data states only what is known', async () => { for (const p of ['en/', 'en/services/seo/', 'en/insights/when-to-redesign-your-store/']) { const data = [...(await (await w.get(p)).text()).matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m => JSON.parse(m[1])); assert.equal(data.length, 2); assert.ok(!/"(aggregateRating|review|address|telephone|foundingDate|award)"/.test(JSON.stringify(data))) } })
})
describe('the protected preview', () => {
  let w; const pass = 'correct horse', basic = p => ({headers: {authorization: 'Basic ' + Buffer.from('x:' + p).toString('base64')}})
  before(async () => { w = await platform({db: {seed: 'real'}, env: 'preview', vars: {ENVIRONMENT: 'preview', PREVIEW_PASSWORD: pass}, folder: 'test-output/server-preview'}) }); after(() => w?.close())
  test('nothing without the password, not even a file or the studio', async () => { for (const p of ['', 'en/', 'admin/', 'admin/admin.js', 'app.js', 'wing.webp', 'sitemap.xml', 'wing.glb']) { const r = await w.get(p); assert.equal(r.status, 401, p); assert.match(r.headers.get('www-authenticate'), /^Basic/); assert.equal((await w.get(p, basic('wrong'))).status, 401, p) } })
  test('everything with it, and never for search engines', async () => { for (const p of ['', 'en/', 'admin/', 'admin/admin.js', 'app.js', 'wing.webp', 'wing.glb']) assert.equal((await w.get(p, basic(pass))).status, 200, p); const r = await w.get('en/', basic(pass)); assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.match(await (await w.get('robots.txt', basic(pass))).text(), /Disallow: \/\n/); assert.equal((await w.get('healthz')).status, 200); assert.equal((await w.get('mcp', {method: 'POST', body: '{}'})).status, 401) })
})
test('the opening stays off when the settings cannot be read', async () => {
  const {pages, shells} = await import('../src/studio/page.js'), {siteFrom} = await import('../src/studio/render.js'), {readFileSync} = await import('node:fs'), shell = shells(readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')), cms = siteFrom(rows)
  const html = settings => pages(cms, {shell, site: 'https://x.test/', settings}).page('page', cms.items.page.find(p => p.key === 'home'), 'ar')[1]
  assert.ok(!html(null).includes('class="curtain"')); assert.ok(html({motion: null}).includes('class="curtain"')); assert.ok(!html({motion: {opening: false}}).includes('class="curtain"'))
})
