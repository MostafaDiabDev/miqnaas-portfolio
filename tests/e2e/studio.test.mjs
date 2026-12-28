import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {after, before, test} from 'node:test'
import {people} from '../helpers/database.mjs'
import {folder, until, world} from '../helpers/browser.mjs'
let w, owner
before(async () => { w = await world(); owner = await w.login('owner') }); after(() => w.close())
const q = async (sql, args) => (await w.api.db.query(sql, args)).rows, publish = async () => { await owner.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await owner.getByRole('button', {name: 'Publish', exact: true}).click(); await owner.locator('dialog').getByRole('button', {name: 'Publish'}).click(); await owner.locator('.toast', {hasText: 'Published.'}).last().waitFor() }
const send = async (page, {name, email, text}) => { await page.locator('header [data-brief]').click(); await page.locator('.brief').waitFor(); const next = () => page.locator('.moves .pill').click(), choose = i => page.locator('fieldset.current .picks label').nth(i).click(); await choose(0); await next(); await choose(1); await next(); await choose(0); await next(); await choose(0); await next(); await page.locator('[name=name]').fill(name); await page.locator('[name=email]').fill(email); await page.locator('[name=message]').fill(text); await next() }

test('theme: preview first, public only after publishing', async () => {
  await w.go(owner, '#/theme'); const view = owner.frameLocator('.stage iframe'); await view.locator('.strip').waitFor()
  await owner.getByRole('button', {name: 'Colours'}).click(); await owner.locator('[data-path=night] input').last().fill('#102030')
  await until(async () => (await view.locator('#theme').textContent()).includes('--night:#102030'), 'previewed')
  await owner.locator('[data-path=ink] input').last().fill('#c0c0c0'); await owner.getByText('Low contrast').first().waitFor(); await owner.locator('[data-path=ink] input').last().fill('#181817')
  const before = await w.open(); await before.waitForTimeout(500); assert.ok(!(await before.locator('#theme').textContent()).includes('#102030'))
  await publish()
  const page = await w.open(); await until(async () => (await page.locator('#theme').textContent()).includes('--night:#102030'), 'applied everywhere')
  assert.equal(await page.locator('header').evaluate(h => getComputedStyle(h).backgroundColor.includes('0.06') || getComputedStyle(h).backgroundColor.includes('16, 32, 48')), true)
})
test('header: links, order and a link to a page', async () => {
  await w.go(owner, '#/header'); await owner.locator('.list > li').first().getByRole('button', {name: 'Down', exact: true}).click(); await owner.getByRole('button', {name: 'Add'}).click()
  await owner.locator('[data-path="links.4.label.ar"] input').fill('<b>جديد</b>'); await owner.locator('[data-path="links.4.link"] select').first().selectOption('url'); await owner.locator('[data-path="links.4.link"] input').fill('javascript:alert(1)')
  await owner.locator('small.error:visible', {hasText: 'Use https://'}).waitFor(); await owner.getByRole('button', {name: 'Publish', exact: true}).click(); await owner.getByText('Fix these before publishing').waitFor(); await owner.keyboard.press('Escape')
  await owner.locator('[data-path="links.4.link"] input').fill('https://example.com/x'); await owner.waitForTimeout(100); await publish()
  const page = await w.open(); await until(async () => (await page.locator('#menu a').first().textContent()) === 'الخدمات', 'new order'); assert.equal(await page.locator('#menu a', {hasText: '<b>جديد</b>'}).getAttribute('href'), 'https://example.com/x')
})
test('media: real files only, private until used and published, no deletion while in use', async () => {
  await w.go(owner, '#/media'); const pick = owner.locator('input[type=file]')
  await pick.setInputFiles({name: 'evil.webp', mimeType: 'image/webp', buffer: Buffer.from('<script>alert(1)</script>')}); await owner.locator('.toast', {hasText: 'not supported'}).waitFor()
  await pick.setInputFiles({name: 'evil.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>')}); await owner.locator('.toast', {hasText: 'not supported'}).last().waitFor(); assert.equal(w.api.files.size, 0)
  await pick.setInputFiles({name: 'Team photo.webp', mimeType: 'image/webp', buffer: await readFile(folder + '1-sm.webp')}); await owner.locator('.media-card', {hasText: 'Team photo'}).waitFor()
  const [m] = await q(`select * from media_assets where source = 'storage'`); assert.equal(m.width, 900); assert.equal(m.public_path, null)
  assert.equal(await owner.locator('.media-card', {hasText: 'Team photo'}).locator('img').evaluate(async i => { await i.decode(); return i.naturalWidth }), 900, 'signed preview works')
  const visitor = await w.open('admin/'); assert.equal(await visitor.evaluate(async p => (await fetch('https://test.supabase.co/storage/v1/object/public/media-private/' + p)).status, m.path), 400)
  await owner.locator('.media-card', {hasText: 'Team photo'}).click(); await owner.getByLabel('Arabic alt text').fill('صورة الفريق'); await owner.getByLabel('English alt text').fill('The team'); await owner.locator('dialog').getByRole('button', {name: 'Save'}).click(); await owner.locator('.toast', {hasText: 'Saved.'}).waitFor()
  await w.go(owner, '#/service'); await owner.getByRole('button', {name: 'Brand strategy'}).click(); await owner.locator('[data-path=image]').getByRole('button', {name: 'Change'}).click(); await owner.locator('dialog .media-card', {hasText: 'Team photo'}).click(); await owner.getByText('Saved', {exact: true}).waitFor(); await owner.waitForTimeout(1400); await publish()
  assert.equal((await q('select public_path from media_assets where id = $1', [m.id]))[0].public_path, m.path); assert.ok(w.api.files.has('media-public/' + m.path))
  await w.go(owner, '#/media'); await owner.locator('.media-card', {hasText: 'Team photo'}).click(); assert.ok(await owner.locator('dialog').getByRole('button', {name: 'Archive'}).isDisabled()); await owner.locator('dialog').getByText('Brand strategy').waitFor(); await owner.keyboard.press('Escape')
  const viewer = await w.login('viewer', {hash: '#/media'}); await viewer.locator('.media-card').first().waitFor(); assert.equal(await viewer.getByRole('button', {name: 'Upload'}).count(), 0)
})
test('brief: stored once, shown only after the database confirms', async () => {
  const page = await w.open('en/'); w.api.down = false
  await send(page, {name: 'Sara', email: 'sara@x.co', text: '=HYPERLINK("http://x")'}); await page.getByText('We have your brief').waitFor()
  const [m] = await q(`select * from messages where email = 'sara@x.co'`); assert.deepEqual([m.goal, m.details.scope, m.details.language, m.status, m.stage], ['Build a store or website', 'Full visual identity', 'en', 'new', 'new']); assert.ok(m.request_id)
  const lost = await w.open(); await lost.waitForTimeout(600); w.api.down = true; await send(lost, {name: 'عمر', email: 'omar@x.co', text: 'نص'}); await lost.locator('.status:visible').waitFor(); assert.equal(await lost.getByText('وصلنا طلبك').count(), 0); assert.equal(await lost.locator('[name=name]').inputValue(), 'عمر')
  w.api.down = false; await lost.locator('.moves .pill').click(); await lost.getByText('وصلنا طلبك').waitFor(); assert.equal((await q(`select * from messages where email = 'omar@x.co'`)).length, 1)
})
test('requests: read, search, filter, stage, owner, notes, archive, export', async () => {
  const sales = await w.login('sales', {hash: '#/leads'}); const rows = () => sales.locator('tbody tr').count()
  await sales.locator('tbody tr').first().waitFor(); assert.equal(await rows(), 2)
  await sales.getByLabel('Search name').fill('sara'); await until(async () => await rows() === 1, 'search'); await sales.getByLabel('Search name').fill(''); await until(async () => await rows() === 2, 'search cleared')
  await sales.locator('.toolbar').getByLabel('Language').selectOption('en'); await until(async () => await rows() === 1, 'language'); await sales.getByRole('button', {name: 'Sara'}).click()
  const d = sales.locator('dialog'); await d.getByText('Full visual identity').waitFor(); assert.ok((await d.getByText('Reply by email').getAttribute('href')).startsWith('mailto:sara%40x.co?subject=Miqnaas'))
  await d.getByLabel('Stage').last().selectOption('proposal_sent'); await d.getByLabel('Owner').last().selectOption(people.sales); await d.getByLabel('New note').fill('Called, wants a quote'); await d.getByRole('button', {name: 'Add note'}).click(); await d.locator('.notes li').waitFor()
  const [m] = await q(`select * from messages where email = 'sara@x.co'`); assert.deepEqual([m.status, m.stage, m.assigned_to], ['read', 'proposal_sent', people.sales])
  assert.equal(await d.getByRole('button', {name: 'Delete for good'}).count(), 0); await d.getByRole('button', {name: 'Archive'}).click(); await until(async () => (await q(`select status from messages where email = 'sara@x.co'`))[0].status === 'archived', 'archived')
  const [file] = await Promise.all([sales.waitForEvent('download'), sales.getByRole('button', {name: 'Export CSV'}).click()]), text = await readFile(await file.path(), 'utf8')
  assert.ok(text.includes(`"'=HYPERLINK(""http://x"")"`), 'formulas are disarmed'); assert.equal((await q(`select count(*)::int n from audit_events where action = 'export'`))[0].n, 1)
})
test('email alerts: set up, test, a failure is visible and can be sent again', async () => {
  await w.go(owner, '#/alerts'); await owner.getByLabel('Send an email for each new request').check()
  const to = owner.locator('[data-path="recipients.0.email"] input'); assert.equal(await to.inputValue(), 'owner@miqnaas.test'); await to.fill('not an email'); const save = owner.getByRole('button', {name: 'Save', exact: true})
  await save.click(); await owner.locator('.toast', {hasText: 'not valid'}).waitFor(); assert.ok(await owner.getByRole('button', {name: 'Send a test email'}).isDisabled(), 'save first')
  await to.fill('team@miqnaas.test'); await save.click(); await owner.locator('.toast', {hasText: 'Alerts saved'}).waitFor()
  await owner.getByRole('button', {name: 'Send a test email'}).click(); await owner.locator('tbody tr', {hasText: 'Test email'}).waitFor(); assert.equal((await q('select count(*)::int n from net.calls'))[0].n, 1)
  const page = await w.open('en/'); await send(page, {name: 'Noor', email: 'noor@x.co', text: 'Hi'}); await page.getByText('We have your brief').waitFor(); await page.context().close()
  await q(`update private.lead_alerts set state = 'failed', error = 'no_key' where message_id is not null`)
  await w.go(owner, '#/'); await owner.getByText('Email alerts not delivered').waitFor(); await owner.getByRole('link', {name: 'See why'}).click(); await owner.getByText('The Resend key is missing').waitFor()
  await owner.getByRole('button', {name: 'Send again'}).click(); await until(async () => (await q(`select state from private.lead_alerts where message_id is not null`))[0].state === 'pending', 'queued again')
  const editor = await w.login('editor', {hash: '#/alerts'}); await editor.getByText('You do not have access').waitFor()
})
test('form and motion settings reach the site; an older screen cannot overwrite', async () => {
  await w.go(owner, '#/form'); await owner.locator('[data-path="budgets.0.text.ar"] input').fill('أقل من 10 آلاف'); await owner.locator('[data-path="budgets.0.text.en"] input').fill('Under 10k'); await owner.locator('[data-path=company] select').selectOption('required')
  const second = await w.login('administrator', {hash: '#/motion'}); await second.getByLabel('Render quality').waitFor()
  await owner.getByRole('button', {name: 'Save', exact: true}).click(); await owner.locator('.toast', {hasText: 'Saved.'}).last().waitFor()
  await second.getByLabel('3D wing').uncheck(); await second.getByRole('button', {name: 'Save', exact: true}).click(); await second.getByText('Someone else changed the settings').waitFor(); await second.getByRole('button', {name: 'Load latest'}).click(); await until(() => second.getByLabel('3D wing').isChecked(), 'latest shown'); await second.getByLabel('3D wing').uncheck(); await second.getByRole('button', {name: 'Save', exact: true}).click(); await second.locator('.toast', {hasText: 'Saved.'}).waitFor(); assert.equal((await q('select motion from site_settings'))[0].motion.wing, false, 'saved without the wing')
  const page = await w.open('en/')
  await until(async () => page.locator('html.static').count(), 'still wing'); assert.equal(await page.locator('.screen canvas').count(), 0); assert.ok(await page.locator('.wing-poster').isVisible())
  await page.locator('header [data-brief]').click(); await page.locator('.brief').waitFor(); const next = () => page.locator('.moves .pill').click(); await page.locator('fieldset.current label').first().click(); await next(); await page.locator('fieldset.current label').first().click(); await next(); await page.locator('fieldset.current label').first().click(); await next(); await page.getByText('Under 10k').waitFor(); await page.locator('fieldset.current label').first().click(); await next(); assert.ok(await page.locator('[name=company]').evaluate(i => i.required))
  assert.equal((await q('select sound_volume from site_settings'))[0].sound_volume, 45)
})
test('sound still works and can be hidden', async () => {
  const page = await w.open(); await page.waitForTimeout(500); await page.locator('#sound').click(); await until(async () => await page.locator('#sound').getAttribute('aria-pressed') === 'true', 'on'); await page.locator('#sound').click(); assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false')
  await w.go(owner, '#/motion'); await owner.getByRole('button', {name: 'Listen'}).click(); await owner.waitForTimeout(300); await owner.getByRole('button', {name: 'Listen'}).click(); await owner.getByLabel('Show the sound button').uncheck(); await owner.getByRole('button', {name: 'Save', exact: true}).click(); await owner.locator('.toast', {hasText: 'Saved.'}).last().waitFor()
  const quiet = await w.open(); await until(async () => !await quiet.locator('#sound').isVisible(), 'hidden')
})
test('every screen opens, in both languages, light and dark, desktop and phone', async () => {
  const all = ['', 'page', 'project', 'service', 'article', 'client', 'testimonial', 'member', 'term', 'section', 'template', 'theme', 'header', 'footer', 'motion', 'media', 'leads', 'form', 'alerts', 'seo', 'users', 'log', 'versions', 'settings', 'integrations', 'approvals', 'redirects', 'health', 'account'], phone = await w.login('owner', {width: 390, height: 844})
  await phone.evaluate(() => localStorage.setItem('studio-lang', 'ar')); await phone.reload(); await phone.locator('.sidebar').waitFor({state: 'attached'}); assert.equal(await phone.evaluate(() => document.documentElement.dir), 'rtl')
  for (const page of [owner, phone]) for (const [i, x] of all.entries()) {
    await w.go(page, '#/' + x); await page.locator('main h1').waitFor(); assert.equal(await page.locator('main .state.bad').count(), 0, x)
    const width = page === phone ? 390 : 1440, real = await page.evaluate(() => Math.max(innerWidth, document.documentElement.scrollWidth)); assert.ok(real <= width, `${x} is ${real} wide on ${width}`)      // a phone widens its viewport instead of scrolling
    assert.ok(!/\b(null|undefined|false|NaN)\b|\[object/.test(await page.locator('main').innerText()), x + ' shows a raw value')
    if (i === 12) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  }
})
test('no script errors', () => assert.deepEqual(w.errors, []))
