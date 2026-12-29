// Does the site still look the same? Compares the site of another commit with the new server, picture by picture.
//   node tests/visual.mjs [--from origin/main] [--lang ar|en] [--part 1/2]     exit code 1 when something moved
// Both use the bundled content.
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import sharp from 'sharp'
import {platform} from './helpers/server.mjs'

const {chromium} = createRequire(import.meta.url)('playwright'), root = new URL('../', import.meta.url).pathname, arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d }
const from = arg('from', 'origin/main'), langs = arg('lang') ? [arg('lang')] : ['ar', 'en'], widths = (arg('widths') || '390,768,1440,1920').split(',').map(Number), out = root + 'test-output/visual/'; mkdirSync(out, {recursive: true})
const sha = execFileSync('git', ['rev-parse', '--short', from], {cwd: root, encoding: 'utf8'}).trim(), old = root + 'test-output/before-' + sha
if (!existsSync(old + '/index.html')) { const copy = old + '-src'; execFileSync('git', ['worktree', 'add', '--detach', '--force', copy, sha], {cwd: root, stdio: 'ignore'}); try { symlinkSync(root + 'node_modules', copy + '/node_modules'); execFileSync('node', ['tools/build.mjs', old], {cwd: copy, env: {...process.env, CMS: 'off'}}) } finally { rmSync(copy + '/node_modules'); execFileSync('git', ['worktree', 'remove', '--force', copy], {cwd: root}) } }
const types = {html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', glb: 'model/gltf-binary', woff2: 'font/woff2', png: 'image/png'}
const files = createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const ok = existsSync(old + p); r.writeHead(ok ? 200 : 404, {'content-type': types[p.split('.').pop()] || 'application/octet-stream'}); r.end(ok ? readFileSync(old + p) : '') }); await new Promise(r => files.listen(0, r))
const now = await platform({folder: 'test-output/server-visual-' + process.pid}), browser = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}), sites = [`http://localhost:${files.address().port}/`, now.site], results = []
async function differ(a, b, name) {
  const [x, y] = await Promise.all([a, b].map(i => sharp(i).removeAlpha().raw().toBuffer({resolveWithObject: true}))); if (x.info.width !== y.info.width || x.info.height !== y.info.height) return 100
  let n = 0; const mark = Buffer.alloc(x.data.length / 3); for (let i = 0, j = 0; i < x.data.length; i += 3, j++) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 60) { n++; mark[j] = 255 }
  const part = n / mark.length * 100; if (part > .5) { writeFileSync(out + name + '-before.png', a); writeFileSync(out + name + '-after.png', b); await sharp(mark, {raw: {width: x.info.width, height: x.info.height, channels: 1}}).png().toFile(out + name + '-difference.png') } return part
}
// Every page runs on this clock. Time stands still while files load, then moves the same number of equal steps on both.
const clock = () => { const real = window.requestAnimationFrame.bind(window); window.__drawn = () => new Promise(r => real(() => real(() => setTimeout(r)))); let t = 1000, id = 0, queue = []; performance.now = () => t; window.requestAnimationFrame = f => { queue.push([++id, f]); return id }; window.cancelAnimationFrame = n => { queue = queue.filter(([i]) => i !== n) }; window.__run = async (frames, ms) => { for (let i = 0; i < frames; i++) { t += ms; const now = queue; queue = []; for (const [, f] of now) f(t); if (i % 6 === 5) await new Promise(r => setTimeout(r)) } } }
const run = (p, frames, ms = 1000 / 60) => p.evaluate(([n, ms]) => window.__run(n, ms), [frames, ms])
/** Lets files arrive and scripts settle without any time passing for the animations. */
/** The browser reports scrolling and visibility only when it really draws, however slow the machine is. */
const drawn = p => p.evaluate(() => window.__drawn())
const lit = async p => { for (let i = 0; i < 80; i++) { if (await p.evaluate(() => [...document.querySelectorAll('.case, .case-hero')].filter(n => { const r = n.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight }).every(n => n.querySelector('canvas')))) return; await run(p, 2, 0); await p.waitForTimeout(50) } }
const settle = async (p, real) => { const end = Date.now() + real; while (Date.now() < end) { await run(p, 2, 0); await p.waitForTimeout(40) } }
for (const lang of langs) for (const width of widths) {
  const phone = width < 800, open = async (site, path) => { const c = await browser.newContext({viewport: {width, height: phone ? 844 : width === 1920 ? 1080 : 900}, ...(phone ? {isMobile: width < 500, hasTouch: true} : {})}); await c.route(/supabase\.co/, r => r.abort()); await c.addInitScript(clock); await c.addInitScript(() => { try { sessionStorage.setItem('opening', '1') } catch {} }); const p = await c.newPage(); await p.goto(site + path); return p }
  const both = async (path, name, prepare, allow = .5) => {
    const shots = []                                     // one after the other: machines without a graphics card draw the 3D slowly
    for (const site of sites) { const p = await open(site, path); p.setDefaultTimeout(120000); await p.evaluate(() => document.fonts.ready); await prepare?.(p); shots.push(await p.screenshot({animations: 'disabled', timeout: 120000})); await p.context().close() }
    const part = await differ(...shots, `${lang}-${width}-${name}`)
    if (process.env.TRACE) console.log(name, Math.round(performance.now() / 1000), part)
    results.push({picture: `${lang} ${width} ${name}`, percent: Math.round(part * 1000) / 1000, ok: part <= allow})
  }
  const base = lang === 'en' ? 'en/' : '', wing = async p => { for (let i = 0; i < 400 && !await p.evaluate(() => /webgl/.test(document.querySelector('.screen')?.dataset.renderer || '')); i++) { await run(p, 2, 0); await p.waitForTimeout(40) } await settle(p, 500); await run(p, 24, 20) }
  const heights = async (p, part) => { await wing(p); for (let i = 1; i <= 5; i++) { await p.evaluate(([part, i]) => scrollTo({top: (document.documentElement.scrollHeight - innerHeight) * part * i / 5, behavior: 'instant'}), [part, i]); await drawn(p); await run(p, 3, 20) } await drawn(p); await lit(p); await settle(p, 500); await run(p, 60, 20); await drawn(p) }
  // The live light in project photos starts when its files are there; both sides must have started before the picture is taken.
  await both(base, 'hero', wing); for (const part of [.06, .12, .3, .5, .75, 1]) await both(base, 'scroll-' + part, p => heights(p, part))
  await both(base + (lang === 'en' ? 'projects/a-scent-told-in-light/' : encodeURIComponent('projects') + '/' + encodeURIComponent('رائحة-تحكى-بالصورة') + '/'), 'project', async p => { await lit(p); await settle(p, 700); await run(p, 24, 20) })
  await both(base, 'brief', async p => { await wing(p); await p.evaluate(() => document.querySelector('header [data-brief], #menu [data-brief], [data-brief]').click()); await p.locator('.brief').waitFor(); await settle(p, 300); await run(p, 12, 20) })
}
const bad = results.filter(r => !r.ok); console.table(results.map(r => ({...r, ok: r.ok ? 'same' : 'DIFFERENT'}))); console.log(`${results.length} pictures, ${bad.length} different, largest difference ${Math.max(...results.map(r => r.percent))}%`)
writeFileSync(out + `result-${langs.join('-')}-${widths.join('-')}.json`, JSON.stringify(results, null, 1)); await browser.close(); files.close(); await now.close(); process.exit(bad.length ? 1 : 0)
