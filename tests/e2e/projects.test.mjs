import assert from 'node:assert/strict'
import {after, before, test} from 'node:test'
import {until, world} from '../helpers/browser.mjs'
let w, owner
before(async () => { w = await world(); owner = await w.login('owner', {hash: '#/project'}) }); after(() => w.close())
const tiles = page => page.locator('.montage span').allTextContents(), keys = page => page.locator('.case').evaluateAll(a => a.map(x => x.dataset.key))
const landed = async page => { await page.waitForFunction(() => document.querySelector('.screen canvas') || document.documentElement.classList.contains('static'), null, {timeout: 20000}); return page.locator('.screen').getAttribute('data-renderer') }
const row = title => owner.locator('tr', {hasText: title})
const published = async key => (await w.api.db.query('select * from published_content where key = $1', [key])).rows[0]

test('create and edit a project in both languages; a draft stays private', async () => {
  await owner.getByRole('button', {name: 'Add project'}).first().click()
  await owner.getByLabel('Arabic title').fill('مشروع الاختبار'); await owner.getByLabel('English title').fill('Test project'); await owner.getByRole('button', {name: 'Create'}).click()
  await owner.locator('[data-path="summary.ar"] textarea').fill('وصف <script>alert(1)</script> قصير'); await owner.locator('[data-path="summary.en"] textarea').fill('Short <img src=x onerror=alert(1)> text')
  await owner.getByText('Saved', {exact: true}).waitFor()
  await owner.getByRole('button', {name: 'Media and scene'}).click()
  await owner.locator('[data-path="cover"]').getByRole('button', {name: 'Choose'}).click(); await owner.locator('dialog .media-card', {hasText: 'Phone'}).first().click()
  await until(async () => (await w.api.db.query(`select draft from content_items where draft #>> '{title,en}' = 'Test project'`)).rows[0]?.draft.cover, 'cover saved')
  const visitor = await w.open(); await landed(visitor)
  assert.ok(!(await visitor.content()).includes('مشروع الاختبار'))
})
test('publish needs valid content, then the project has a public page at once', async () => {
  await owner.getByRole('button', {name: 'Story and results'}).click()
  await owner.locator('fieldset', {hasText: 'Results'}).last().getByRole('button', {name: 'Add'}).click()
  await owner.locator('[data-path="results.0.value"] input').fill('40%')
  await owner.getByRole('button', {name: 'Publish'}).click(); await owner.locator('dialog').getByRole('button', {name: 'Publish'}).click()
  await owner.locator('.toast', {hasText: 'Add evidence'}).waitFor()
  await owner.locator('[data-path="results.0.evidence"] input').fill('Signed report'); await owner.locator('[data-path="results.0.label.ar"] input').fill('نمو الطلبات')
  await owner.getByRole('button', {name: 'Publish'}).click(); await owner.locator('dialog').getByRole('button', {name: 'Publish'}).click()
  await owner.locator('.toast', {hasText: 'Published.'}).waitFor()
  const {key} = (await w.api.db.query(`select key from content_items where draft #>> '{title,en}' = 'Test project'`)).rows[0]
  assert.ok(await published(key))
  // Not part of the last build: 404.html finds it by its address.
  const page = await w.open('en/projects/test-project/')
  await page.locator('.case-hero h1', {hasText: 'Test project'}).waitFor()
  assert.equal(await page.locator('main img[src=x], main script').count(), 0); assert.ok((await page.locator('.case-text').textContent()).includes('<img src=x'))
  assert.ok(!(await page.content()).includes('Signed report') || await page.locator('main', {hasText: 'Signed report'}).count() === 0)
})
test('featured order drives the wing; nothing breaks with fewer, other or archived projects', async () => {
  await w.go(owner, '#/project')
  const first = await w.open(); assert.equal(await landed(first), 'webgl2')
  assert.deepEqual(await keys(first), ['scent', 'paper', 'commerce'])
  const before = await tiles(first)
  // feature the new one, drop two of the originals
  for (const [title, on] of [['مشروع الاختبار', true], ['رائحة', false], ['هوية تبدأ', false]].map(([a, b]) => [a === 'مشروع الاختبار' ? 'Test project' : a === 'رائحة' ? 'A scent told' : 'Identity starts', b])) {
    await row(title).getByRole('button', {name: 'Featured'}).click()
    await until(async () => Boolean((await w.api.db.query(`select featured_rank from content_items where draft #>> '{title,en}' like $1`, [title + '%'])).rows[0].featured_rank) === on, title)
    await owner.locator('main .skeleton').waitFor({state: 'detached'})
  }
  const second = await w.open(); assert.equal(await landed(second), 'webgl2')
  assert.equal((await keys(second)).length, 2)
  const now = await tiles(second); assert.equal(now.length, 3); assert.notDeepEqual(now, before); assert.ok(now.includes('مشروع الاختبار'))
  // fly the whole sequence, then open the tile that was landed on
  await second.evaluate(() => { const s = document.querySelector('.sequence'); scrollTo({top: s.offsetHeight, behavior: 'instant'}); scrollTo({top: s.offsetTop + s.offsetHeight - innerHeight + 60, behavior: 'instant'}) }); await second.waitForTimeout(1800)
  await second.locator('.montage button', {hasText: 'مشروع الاختبار'}).evaluate(b => b.click())
  await second.locator('dialog[open] h2', {hasText: 'مشروع الاختبار'}).waitFor()
  assert.equal(await second.locator('dialog .live').count(), 0, 'no depth map: the photo is shown'); assert.ok(await second.locator('dialog .case-hero img').evaluate(i => i.complete && i.naturalWidth > 0))
  // archive a featured project
  await row('Architecture').getByRole('button', {name: 'Actions'}).click(); await owner.getByRole('menuitem', {name: 'Archive'}).click(); await owner.locator('dialog').getByRole('button', {name: 'Archive'}).click()
  await owner.getByText('Archived.').waitFor()
  assert.equal(await published('commerce'), undefined)
  const third = await w.open(); assert.equal(await landed(third), 'webgl2'); assert.equal((await tiles(third)).length, 3); assert.ok(!(await keys(third)).includes('commerce'))
})
test('order, duplicate, search and filters', async () => {
  await row('Identity starts').getByRole('button', {name: 'Move up'}).click()
  await until(async () => (await w.api.db.query(`select key from content_items where kind = 'project' and archived_at is null order by sort`)).rows[0].key === 'paper', 'order saved')
  await owner.locator('main .skeleton').waitFor({state: 'detached'})
  await row('A scent told').getByRole('button', {name: 'Actions'}).click(); await owner.getByRole('menuitem', {name: 'Duplicate'}).click()
  await owner.getByText('Copied as a draft.').waitFor(); await w.go(owner, '#/project')
  assert.equal(await owner.locator('tbody tr', {hasText: '(copy)'}).count(), 1)
  await owner.getByRole('button', {name: 'Drafts'}).click(); await until(async () => await owner.locator('tbody tr').count() === 1, 'one draft')
  await owner.getByRole('button', {name: 'All', exact: true}).click(); await owner.getByLabel('Search titles').fill('identity'); await until(async () => await owner.locator('tbody tr').count() === 1, 'one result')
})
test('an editor asks, a publisher publishes', async () => {
  const editor = await w.login('editor', {hash: '#/service'})
  await editor.getByRole('button', {name: 'Brand strategy'}).click()
  await editor.locator('[data-path="summary.en"] textarea').fill('New words from the editor'); await editor.getByText('Saved', {exact: true}).waitFor()
  assert.equal(await editor.getByRole('button', {name: 'Publish', exact: true}).count(), 0)
  await editor.getByRole('button', {name: 'Ask to publish'}).click(); await editor.locator('dialog').getByRole('button', {name: 'Send request'}).click(); await editor.getByText('Request sent.').waitFor()
  assert.notEqual((await published('strategy')).data.summary.en, 'New words from the editor')
  const publisher = await w.login('publisher'); await publisher.locator('.card', {hasText: 'Waiting to be published'}).getByRole('button', {name: 'Brand strategy'}).click()
  await publisher.getByRole('button', {name: 'Publish', exact: true}).click(); await publisher.locator('dialog').getByRole('button', {name: 'Publish'}).click(); await publisher.locator('.toast', {hasText: 'Published.'}).waitFor()
  assert.equal((await published('strategy')).data.summary.en, 'New words from the editor')
})
test('no script errors', () => assert.deepEqual(w.errors, []))
