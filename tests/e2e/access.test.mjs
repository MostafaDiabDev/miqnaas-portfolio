import assert from 'node:assert/strict'
import {after, before, test} from 'node:test'
import {people} from '../helpers/database.mjs'
import {PASSWORD, URL_, signed} from '../helpers/supabase.mjs'
import {until, world} from '../helpers/browser.mjs'
let w
before(async () => { w = await world() }); after(() => w.close())
const nav = page => page.locator('.sidebar a[data-to]').evaluateAll(a => a.map(x => x.dataset.to))

test('wrong password, login, reload, logout', async () => {
  const page = await w.open('admin/', {lang: 'en'})
  await page.locator('[name=email]').fill('owner@miqnaas.test'); await page.locator('[name=password]').fill('wrong')
  await page.getByRole('button', {name: 'Log in'}).click()
  await page.getByText('not correct').waitFor()
  assert.equal(await page.locator('.sidebar').count(), 0)
  const owner = await w.login('owner')
  await owner.locator('.stats').waitFor()
  assert.equal(await owner.locator('.stat b').first().textContent(), '3')
  await owner.reload(); await owner.locator('.sidebar').waitFor()
  await owner.getByRole('button', {name: 'Log out'}).click()
  await owner.locator('[name=password]').waitFor()
  assert.equal(await owner.locator('.sidebar').count(), 0)
})
test('logging out while a screen is still loading leaves nothing behind', async () => {
  const page = await w.login('owner'); await page.locator('.stats').waitFor(); let release; const held = new Promise(r => { release = r }), asked = new Promise(r => page.route(/admin\/studio-[^/]+\.js/, async route => { r(); await held; await route.fallback() }))
  await page.evaluate(() => { location.hash = '#/redirects' }); await asked; await page.getByRole('button', {name: 'Log out'}).click(); await page.locator('[name=password]').waitFor(); release(); await page.waitForTimeout(400)
  assert.ok(await page.locator('[name=password]').isVisible()); assert.equal(await page.locator('.sidebar').count(), 0); assert.deepEqual(w.errors, []); await page.context().close()
})
test('signing out elsewhere while the role is being checked never opens the studio', async () => {
  const page = await w.login('owner'), other = await page.context().newPage(); await page.locator('.stats').waitFor(); await other.goto(page.url()); await other.locator('.stats').waitFor()
  let release; const held = new Promise(r => { release = r }), asked = new Promise(r => page.route(/rpc\/my_access/, async route => { r(); await held; await route.fallback() }))
  await page.reload(); await asked; await other.getByRole('button', {name: 'Log out'}).click(); await other.locator('[name=password]').waitFor(); await page.locator('[name=password]').waitFor(); release(); await page.waitForTimeout(500)
  assert.equal(await page.locator('.sidebar').count(), 0); assert.ok(await page.locator('[name=password]').isVisible()); assert.deepEqual(w.errors, []); await page.context().close()
})
test('an account without a role is refused', async () => {
  const page = await w.open('admin/', {lang: 'en'})
  await page.locator('[name=email]').fill('stranger@miqnaas.test'); await page.locator('[name=password]').fill('correct-horse-battery'); await page.getByRole('button', {name: 'Log in'}).click()
  await page.getByText('You do not have access').waitFor()
  assert.equal(await page.locator('.sidebar').count(), 0)
})
test('navigation and pages follow the role', async () => {
  const [sales, editor, viewer] = await Promise.all(['sales', 'editor', 'viewer'].map(r => w.login(r)))
  assert.deepEqual(await nav(sales), ['', 'leads'])
  assert.ok(!(await nav(editor)).some(x => ['leads', 'theme', 'users', 'motion', 'form', 'log'].includes(x)))
  assert.ok(!(await nav(viewer)).some(x => ['leads', 'builder', 'theme', 'users'].includes(x)))
  await w.go(sales, '#/project'); await sales.getByText('You do not have access').waitFor()
  await w.go(editor, '#/leads'); await editor.getByText('You do not have access').waitFor()
  await w.go(viewer, '#/project')
  assert.equal(await viewer.getByRole('button', {name: 'Add project'}).count(), 0)
})
test('direct calls with a real session are refused too', async () => {
  const page = await w.login('sales'), call = (path, body, method = 'POST') => page.evaluate(async ([path, body, method]) => {
    const key = Object.keys(localStorage).find(k => k.startsWith('sb-')), {access_token} = JSON.parse(localStorage.getItem(key))
    const r = await fetch('https://test.supabase.co/rest/v1/' + path, {method, headers: {authorization: 'Bearer ' + access_token, 'content-type': 'application/json'}, body: JSON.stringify(body)}); return [r.status, (await r.text()).slice(0, 80)]
  }, [path, body, method])
  assert.equal((await call('rpc/content_create', {p_kind: 'page', p_key: 'x', p_doc: {title: {ar: 'x'}}}))[0], 403)
  assert.equal((await call('rpc/user_set_role', {p_user: people.sales, p_role: 'owner'}))[0], 403)
  assert.deepEqual(await call('site_settings?id=eq.true', {sound_volume: 1}, 'PATCH'), [200, '[]'])
  const anon = await page.evaluate(async () => Promise.all(['messages', 'content_items', 'audit_events', 'media_assets'].map(async t => (await fetch(`https://test.supabase.co/rest/v1/${t}?select=*`)).status)))
  assert.deepEqual(anon, [401, 401, 401, 401])
})
test('owner changes a role; the last owner is protected', async () => {
  const page = await w.login('owner', {hash: '#/users'})
  await page.getByLabel('Role of stranger@miqnaas.test').selectOption('viewer'); await page.getByRole('button', {name: 'Confirm'}).click()
  await until(async () => (await w.api.db.query('select role from private.user_roles where user_id = $1', [people.stranger])).rows[0]?.role === 'viewer', 'role saved')
  await page.getByLabel('Role of owner@miqnaas.test').selectOption('viewer'); await page.getByRole('button', {name: 'Confirm'}).click()
  await page.getByText('at least one owner').waitFor()
})
test('two-step login and password recovery', async () => {
  await w.api.db.query(`insert into auth.mfa_factors values ($1, 'verified')`, [people.publisher])
  const page = await w.open('admin/', {lang: 'en'})
  await page.locator('[name=email]').fill('publisher@miqnaas.test'); await page.locator('[name=password]').fill('correct-horse-battery'); await page.getByRole('button', {name: 'Log in'}).click()
  await page.locator('[name=code]').fill('000000'); await page.getByRole('button', {name: 'Continue'}).click(); await page.getByText('code is not correct').waitFor()
  assert.equal(await page.locator('.sidebar').count(), 0)
  await page.locator('[name=code]').fill('123456'); await page.getByRole('button', {name: 'Continue'}).click(); await page.locator('.sidebar').waitFor()
  await w.api.db.query('delete from auth.mfa_factors')
  const lost = await w.open('admin/', {lang: 'en'})
  await lost.getByRole('button', {name: 'Forgot'}).click(); await lost.locator('[name=email]').fill('owner@miqnaas.test'); await lost.getByRole('button', {name: 'Send link'}).click(); await lost.getByText('on its way').waitFor()
  assert.deepEqual(w.api.log.find(x => x[0] === 'recover').slice(1), ['owner@miqnaas.test', w.site.url + 'admin/'])
})
// Simulate the callback from a valid link using the test service's signed token.
const authLink = (role, type) => {
  const id = people[role], params = new URLSearchParams({access_token: signed({iss: URL_ + '/auth/v1', sub: id}), refresh_token: id + '|aal1', expires_in: '3600', expires_at: String(Math.floor(Date.now() / 1000) + 3600), token_type: 'bearer', type})
  return 'admin/#' + params
}
test('recovery confirms password, saves it and accepts the new password at login', async () => {
  const page = await w.open(authLink('viewer', 'recovery'), {lang: 'en'}), changed = 'new-test-password-42'
  await page.getByRole('heading', {name: 'New password'}).waitFor()
  assert.equal(await page.locator('.sidebar').count(), 0)
  await page.locator('[name=password]').fill(changed)
  await page.locator('[name=confirmation]').fill('not-the-same-password')
  await page.getByRole('button', {name: 'Save'}).click()
  await page.getByText('Passwords do not match.').waitFor()
  assert.equal(w.api.log.filter(x => x[0] === 'password_updated' && x[1] === 'viewer').length, 0)
  await page.locator('[name=confirmation]').fill(changed)
  await page.getByRole('button', {name: 'Save'}).click()
  await page.locator('.sidebar').waitFor()
  assert.equal(w.api.log.filter(x => x[0] === 'password_updated' && x[1] === 'viewer').length, 1)
  await page.getByRole('button', {name: 'Log out'}).click()
  await page.locator('[name=email]').fill('viewer@miqnaas.test')
  await page.locator('[name=password]').fill(PASSWORD)
  await page.getByRole('button', {name: 'Log in'}).click()
  await page.getByText('not correct').waitFor()
  await page.locator('[name=password]').fill(changed)
  await page.getByRole('button', {name: 'Log in'}).click()
  await page.locator('.sidebar').waitFor()
  await page.context().close()
})
test('invite callback lets a user choose a password and sign out before saving', async () => {
  const page = await w.open(authLink('editor', 'invite'), {lang: 'en'})
  await page.getByRole('heading', {name: 'Welcome, choose your password'}).waitFor()
  assert.equal(await page.locator('.sidebar').count(), 0)
  await page.getByRole('button', {name: 'Log out'}).click()
  await page.getByRole('heading', {name: 'Log in'}).waitFor()
  assert.equal(await page.locator('.sidebar').count(), 0)
  await page.context().close()
  const invited = await w.open(authLink('editor', 'invite'), {lang: 'en'}), chosen = 'invited-test-password'
  await invited.getByRole('heading', {name: 'Welcome, choose your password'}).waitFor()
  await invited.locator('[name=password]').fill(chosen)
  await invited.locator('[name=confirmation]').fill(chosen)
  await invited.getByRole('button', {name: 'Save'}).click()
  await invited.locator('.sidebar').waitFor()
  await invited.context().close()
})
test('no script errors', () => assert.deepEqual(w.errors, []))
