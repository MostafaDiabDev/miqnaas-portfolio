import assert from 'node:assert/strict'
import {after, before, test} from 'node:test'
import {until, world} from '../helpers/browser.mjs'
let w, owner, id
before(async () => { w = await world(); owner = await w.login('owner', {hash: '#/page'}) }); after(() => w.close())
const canvas = p => p.frameLocator('.stage iframe'), blocks = p => canvas(p).locator('[data-block]'), item = async () => (await w.api.db.query('select * from content_items where id = $1', [id])).rows[0]
const types = async () => (await item()).draft.blocks.map(b => b.type), saved = () => until(async () => await owner.locator('.save-state').textContent() === 'Saved', 'saved')
const add = async (page, name) => { await page.locator('.side.left').getByRole('button', {name: 'Add', exact: true}).click(); await page.locator('.library').getByRole('button', {name, exact: true}).click() }

test('create a page from a template and add blocks', async () => {
  await owner.getByRole('button', {name: 'Add page'}).click()
  await owner.getByLabel('Arabic title').fill('صفحة الاختبار'); await owner.getByLabel('English title').fill('Test page'); await owner.getByLabel('Template').selectOption(''); await owner.getByRole('button', {name: 'Create'}).click()
  await owner.locator('.builder').waitFor(); id = (await owner.evaluate(() => location.hash)).split('/').pop()
  await blocks(owner).first().waitFor()
  for (const b of ['Rich text', 'FAQ', 'Call to action']) await add(owner, b)
  await saved(); assert.deepEqual(await types(), ['hero', 'richText', 'faq', 'cta'])
  assert.equal(await blocks(owner).count(), 4)
})
test('edit in the inspector and directly on the page', async () => {
  await owner.locator('.layers li').nth(3).locator('.layer').click()
  await owner.locator('.side.right [data-path="title.ar"] input').fill('عنوان من اللوحة')
  await canvas(owner).locator('h2', {hasText: 'عنوان من اللوحة'}).waitFor()
  const h1 = canvas(owner).locator('[data-edit=line1]'); await h1.click(); await h1.press('End'); await owner.keyboard.type(' ا ب ج', {delay: 25})
  await until(async () => (await h1.textContent()).endsWith('ا ب ج'), 'typed in order'); await saved()
  const d = (await item()).draft; assert.equal(d.blocks[3].props.title.ar, 'عنوان من اللوحة'); assert.ok(d.blocks[0].props.line1.ar.endsWith('ا ب ج'))
})
test('reorder with buttons and by dragging, duplicate, hide, remove, undo, redo', async () => {
  const layer = n => owner.locator('.layers li').nth(n)
  await layer(3).locator('.layer').click(); await layer(3).getByRole('button', {name: 'Move up'}).click(); await saved(); assert.deepEqual(await types(), ['hero', 'richText', 'cta', 'faq'])
  await layer(3).dragTo(layer(1)); await saved(); assert.deepEqual(await types(), ['hero', 'faq', 'richText', 'cta'])
  await layer(3).locator('.layer').click(); await layer(3).getByRole('button', {name: 'Duplicate'}).click(); await saved(); assert.equal((await types()).length, 5)
  await layer(4).locator('.layer').click(); await layer(4).getByRole('button', {name: 'Remove'}).click(); await saved(); assert.equal((await types()).length, 4)
  await owner.getByRole('button', {name: 'Undo'}).click(); await saved(); assert.equal((await types()).length, 5)
  await owner.getByRole('button', {name: 'Redo'}).click(); await saved(); assert.equal((await types()).length, 4)
  await layer(2).locator('.layer').click(); await layer(2).getByRole('button', {name: 'Hide'}).click(); await saved(); assert.equal((await item()).draft.blocks[2].responsive.base.hide, true)
})
test('three screen sizes, per-device style and English', async () => {
  for (const [name, width] of [['Desktop 1440', 1440], ['Tablet 768', 768], ['Phone 390', 390]]) { await owner.getByRole('button', {name}).click(); await until(async () => await canvas(owner).locator('html').evaluate(() => innerWidth) === width, name); assert.ok(await canvas(owner).locator('html').evaluate(h => h.scrollWidth <= innerWidth), name + ' overflows') }
  await owner.locator('.layers li').nth(3).locator('.layer').click(); await owner.getByRole('button', {name: 'Style', exact: true}).click(); await owner.locator('.seg').getByRole('button', {name: 'Mobile'}).click(); await owner.getByLabel('Alignment').selectOption('center')
  await saved(); assert.equal((await item()).draft.blocks[3].responsive.mobile.align, 'center'); await canvas(owner).locator('.mobile-align-center').waitFor()
  await owner.locator('.builder-bar').getByRole('button', {name: 'EN'}).click(); await until(async () => await canvas(owner).locator('html').getAttribute('dir') === 'ltr', 'ltr')
  await owner.locator('.builder-bar').getByRole('button', {name: 'ع'}).click()
})
test('a failed save keeps the work and recovers', async () => {
  w.api.down = true
  await owner.getByRole('button', {name: 'Content', exact: true}).last().click(); await owner.locator('.side.right [data-path="title.ar"] input').fill('كُتب دون اتصال')
  await until(async () => (await owner.locator('.save-state').textContent()).startsWith('Offline'), 'offline shown')
  assert.notEqual((await item()).draft.blocks[3].props.title.ar, 'كُتب دون اتصال')
  assert.ok(await owner.evaluate(id => localStorage.getItem('studio-unsaved-' + id).includes('كُتب دون اتصال'), id))
  w.api.down = false; await until(async () => await owner.locator('.save-state').textContent() === 'Saved', 'saved again', 12000)
  assert.equal((await item()).draft.blocks[3].props.title.ar, 'كُتب دون اتصال')
})
test('two editors: the second is told, nothing is silently lost', async () => {
  const other = await w.login('editor', {hash: '#/builder/' + id}); await other.locator('.layers li').nth(3).locator('.layer').click()
  await other.locator('.side.right [data-path="title.ar"] input').fill('من المحرر'); await until(async () => await other.locator('.save-state').textContent() === 'Saved', 'other saved')
  await owner.locator('.side.right [data-path="title.ar"] input').fill('من المالك')
  await owner.getByText('Someone else saved a newer version').waitFor(); assert.equal((await item()).draft.blocks[3].props.title.ar, 'من المحرر')
  await owner.getByRole('button', {name: 'Keep mine'}).click(); await saved()
  assert.equal((await item()).draft.blocks[3].props.title.ar, 'من المالك')
  assert.ok((await w.api.db.query('select data from content_revisions where item_id = $1', [id])).rows.some(r => r.data.blocks[3].props.title.ar === 'من المحرر'), 'their version is in the history')
})
test('preview, publish, public page, restore', async () => {
  const [preview] = await Promise.all([owner.waitForEvent('popup').catch(() => null), owner.context().waitForEvent('page'), owner.getByRole('button', {name: 'Preview'}).click()]).then(x => [x[1]])
  await preview.locator('main h2', {hasText: 'من المالك'}).waitFor(); assert.equal(await preview.locator('meta[name=robots]').getAttribute('content'), 'noindex,nofollow')
  await preview.locator('main [data-brief], header [data-brief]').first().click(); await preview.locator('.brief').waitFor()
  const stranger = await w.open('admin/preview.html?id=' + id); await stranger.getByText('سجّل الدخول').waitFor(); assert.ok(!(await stranger.content()).includes('من المالك'))
  await owner.getByRole('button', {name: 'Publish', exact: true}).click(); await owner.locator('dialog').getByRole('button', {name: 'Publish'}).click(); await owner.locator('.toast', {hasText: 'Published.'}).waitFor()
  const live = await w.open('en/test-page/'); await live.locator('.opening h1').waitFor(); assert.equal(await live.title(), 'Test page')
  const home = await w.open(); await home.waitForTimeout(400); assert.equal(await home.locator('.sequence').count(), 1, 'the homepage is untouched')
  await owner.locator('.side.right [data-path="title.ar"] input').fill('بعد النشر'); await saved()
  await owner.getByRole('button', {name: 'History'}).click(); await owner.locator('.history li', {hasText: 'Published'}).first().getByRole('button', {name: 'Restore as draft'}).click(); await owner.locator('dialog').last().getByRole('button', {name: 'Restore', exact: true}).click(); await owner.getByText('Restored as a draft.').waitFor()
  assert.equal((await item()).draft.blocks[3].props.title.ar, 'من المالك'); assert.notEqual((await item()).published_version, (await item()).version)
})
test('choosing a section moves the canvas, never the studio', async () => {
  await w.go(owner, '#/builder'); await owner.locator('.layers li').nth(7).locator('.layer').click(); await until(async () => await canvas(owner).locator('html').evaluate(() => scrollY) > 1000, 'canvas moved')
  assert.equal(await owner.evaluate(() => scrollY), 0); assert.ok(await owner.evaluate(() => document.documentElement.scrollHeight <= innerHeight)); assert.ok(await owner.getByRole('button', {name: 'Publish', exact: true}).isVisible())
})
test('a section chosen while the canvas is still loading is shown once it is ready', async () => {
  await w.go(owner, '#/page'); await owner.route('**/admin/preview.js', async r => { await new Promise(x => setTimeout(x, 900)); await r.continue() })
  await w.go(owner, '#/builder'); await owner.locator('.layers li').nth(7).locator('.layer').click(); assert.equal(await blocks(owner).count(), 0)
  await until(async () => await canvas(owner).locator('html').evaluate(() => scrollY) > 1000, 'shown late'); await owner.unroute('**/admin/preview.js')
})
test('the wing is protected and legal pages wait for approval', async () => {
  await w.go(owner, '#/builder'); await owner.locator('.layers li').first().locator('.layer').click(); await owner.getByText('The wing engine is protected').waitFor()
  assert.equal(await blocks(owner).count(), 10)
  await w.go(owner, '#/page'); await owner.getByRole('button', {name: 'Privacy policy'}).click(); await owner.locator('.builder').waitFor(); await owner.getByRole('button', {name: 'Publish', exact: true}).click(); await owner.locator('dialog').getByRole('button', {name: 'Publish'}).click(); await owner.getByText('legal page needs its text approved').waitFor()
})
test('no script errors', () => assert.deepEqual(w.errors, []))
