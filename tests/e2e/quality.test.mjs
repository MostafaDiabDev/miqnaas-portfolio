// The public site after the move to the CMS, plus reduced motion, WebGL failure, outage and accessibility.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {after, before, test} from 'node:test'
import {until, world} from '../helpers/browser.mjs'
let w, Axe
before(async () => { w = await world(); try { Axe = createRequire(process.env.AXE_FROM || import.meta.url)('@axe-core/playwright').default } catch {} }); after(() => w.close())
const landed = page => page.waitForFunction(() => document.querySelector('.screen')?.dataset.renderer || document.documentElement.classList.contains('static'), null, {timeout: 20000})

test('desktop, tablet and phone: 3D, no overflow, menu, case pages, accordion, finder', async () => {
  for (const [path, width, height] of [['', 1440, 900], ['en/', 768, 1024], ['', 390, 844], ['en/', 390, 844]]) {
    const page = await w.open(path, {width, height}); await landed(page)
    assert.equal(await page.locator('.screen').getAttribute('data-renderer'), 'webgl2'); assert.ok(await page.evaluate(() => Math.max(innerWidth, document.documentElement.scrollWidth)) <= width, `${path} ${width}`)
    if (width < 900) { await page.locator('#toggle').tap(); await page.locator('#menu a').first().waitFor(); await page.keyboard.press('Escape') }
    await page.locator('[data-project="paper"]').evaluate(b => b.click()); await page.locator('dialog[open] .crops').waitFor(); await page.locator('[data-next]').click(); assert.ok((await page.locator('dialog h2').textContent()).length > 3); await page.keyboard.press('Escape'); assert.equal(await page.locator('dialog[open]').count(), 0)
    await page.locator('#services summary').first().click(); assert.ok(await page.locator('#services details').first().evaluate(d => d.open))
    await page.locator('.options button').nth(1).click(); assert.equal(await page.locator('.options [aria-pressed=true]').count(), 1); await page.context().close()
  }
})
test('static pages under the base path', async () => {
  for (const [path, title] of [['projects/رائحة-تحكى-بالصورة/', 'رائحة تُحكى بالصورة'], ['en/services/brand-strategy/', 'Brand strategy'], ['en/projects/identity-starts-on-paper/', 'Identity starts on paper']]) {
    const page = await w.open(path); assert.equal(await page.title(), title); assert.equal(await page.locator('link[hreflang]').count(), 3); assert.equal((await page.locator('script[type="application/ld+json"]').allTextContents()).map(JSON.parse).length, 2)
    assert.equal(await page.evaluate(() => [...document.images].filter(i => i.loading !== 'lazy' && i.complete && !i.naturalWidth).length), 0); await page.context().close()
  }
  const lost = await w.open('nothing-here/'); await lost.getByText('الصفحة غير موجودة').waitFor()
})
test('reduced motion and missing WebGL show the complete still page', async () => {
  const calm = await w.open('', {reducedMotion: 'reduce'}); await calm.waitForTimeout(700); assert.equal(await calm.locator('canvas').count(), 0); assert.ok(await calm.locator('.wing-poster').isVisible()); assert.ok(!await calm.locator('html').evaluate(h => h.classList.contains('js')))
  const context = await w.browser.newContext(); await context.addInitScript(() => sessionStorage.setItem('opening', '1')); await context.route('https://test.supabase.co/**', w.api.route); await context.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? null : get.call(this, type, ...a) } })
  const old = await context.newPage(); await old.goto(w.site.url); await landed(old); assert.ok(await old.locator('.wing-poster').isVisible()); assert.equal(await old.locator('.montage button').count(), 3)
})
test('the site stands when the CMS is down', async () => {
  w.api.down = true
  const page = await w.open(); await landed(page); assert.equal(await page.locator('.case').count(), 3); assert.equal(await page.locator('#services details').count(), 4)
  w.api.down = false
})
test('accessibility: site and studio, light and dark', async t => {
  if (!Axe) return t.skip('axe is not installed here')
  const found = [], scan = async (page, name) => found.push(...(await new Axe({page}).exclude('iframe').analyze()).violations.map(v => `${name}: ${v.id} ${v.nodes.length} ${v.nodes[0].html.slice(0, 140)}`))
  for (const path of ['', 'en/', 'en/projects/identity-starts-on-paper/', 'en/services/brand-strategy/']) { const page = await w.open(path, {reducedMotion: 'reduce'}); await page.waitForTimeout(500); await scan(page, 'site ' + path) }
  const login = await w.open('admin/'); await login.locator('[name=email]').waitFor(); await scan(login, 'login')
  const studio = await w.login('owner', {reducedMotion: 'reduce'})
  for (const dark of ['light', 'dark']) { await studio.evaluate(d => { document.documentElement.dataset.theme = d }, dark); for (const x of ['', 'project', 'edit/c0000000-0000-4000-8000-000000000001', 'builder', 'theme', 'media', 'leads', 'form', 'alerts', 'users', 'approvals', 'redirects', 'health', 'integrations', 'account']) { await w.go(studio, '#/' + x); await until(() => studio.locator('main h1, main .builder').count(), x); await studio.waitForTimeout(250); await scan(studio, dark + ' ' + x) } }
  assert.deepEqual(found, [])
})
test('no script errors', () => assert.deepEqual(w.errors, []))
