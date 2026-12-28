// Browser, static server with the GitHub Pages rules (base path and 404.html), and sign-in.
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {PASSWORD, URL_, supabase} from './supabase.mjs'

// Playwright is used from wherever it is installed; it is not a dependency of the site.
const {chromium} = createRequire(import.meta.url)('playwright')
export const BASE = '/miqnaas-portfolio/', folder = new URL('../../test-output/site/', import.meta.url).pathname
const types = {html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', glb: 'model/gltf-binary', xml: 'application/xml'}
export async function serve() {
  const server = createServer(async (q, r) => {
    let path = decodeURIComponent(new URL(q.url, 'http://x').pathname)
    const send = (status, file, data) => { r.writeHead(status, {'content-type': types[file.split('.').pop()] || 'application/octet-stream'}); r.end(data) }
    if (path.startsWith(BASE) && !path.includes('..')) {
      path = path.slice(BASE.length); if (!path || path.endsWith('/')) path += 'index.html'
      try { return send(200, path, await readFile(folder + path)) } catch {}
    }
    send(404, 'x.html', await readFile(folder + '404.html'))
  })
  await new Promise(r => server.listen(0, r))
  return {url: `http://localhost:${server.address().port}${BASE}`, close: () => server.close()}
}
export async function world(options) {
  const [api, site, browser] = await Promise.all([supabase(options), serve(), chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']})])
  const errors = [], visitors = []
  async function open(path = '', {width = 1440, height = 900, lang = 'ar', ...more} = {}) {
    const context = await browser.newContext({viewport: {width, height}, ...(width < 800 ? {isMobile: true, hasTouch: true} : {}), acceptDownloads: true, ...more})
    await context.route(URL_ + '/**', api.route)
    await context.addInitScript(() => { try { sessionStorage.setItem('opening', '1') } catch {} })      // the opening has its own tests
    await context.addInitScript(l => { try { if (!localStorage.getItem('studio-lang')) localStorage.setItem('studio-lang', l) } catch {} }, lang)
    context.on('page', p => watch(p)); if (!path.startsWith('admin/')) { while (visitors.length > 1) await visitors.shift().close().catch(() => {}); visitors.push(context) }      // pages with 3D keep the processor busy
    context.setDefaultTimeout(9000)
    const page = await context.newPage()
    await page.goto(site.url + path)
    return page
  }
  function watch(p) {
    p.on('pageerror', e => errors.push(p.url() + ' ' + e.message))
    p.on('console', m => { if (/Content Security|Refused to/.test(m.text())) errors.push(m.text()) })
  }
  /** Signs in through the form and waits for the first screen. */
  async function login(role, {hash = '', ...more} = {}) {
    const page = await open('admin/' + hash, {lang: 'en', ...more})
    await page.locator('[name=email]').fill(role + '@miqnaas.test'); await page.locator('[name=password]').fill(PASSWORD)
    await page.getByRole('button', {name: 'Log in'}).click()
    await page.locator('.sidebar').waitFor({state: 'attached'})
    return page
  }
  const go = async (page, hash) => { await page.evaluate(h => { location.hash = h }, hash); await page.waitForTimeout(50); await page.locator('main .skeleton').waitFor({state: 'detached', timeout: 15000}).catch(() => {}) }
  return {api, site, browser, open, login, go, errors, close: async () => { await browser.close(); site.close(); await api.db.close() }}
}
/** Waits until fn() is truthy. */
export async function until(fn, what = 'condition', ms = 8000) { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw Error('Timed out: ' + what); await new Promise(r => setTimeout(r, 60)) } }
export const shots = new URL('../../test-output/', import.meta.url).pathname
