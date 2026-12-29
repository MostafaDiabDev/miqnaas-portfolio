// Static site: published content (or the bundled seed) -> HTML in both languages, plus the dashboard.
//   node tools/build.mjs [folder]     CMS=off uses only content/seed.mjs, for repeatable builds
//   SUPABASE_URL, SUPABASE_KEY and SITE_URL point a build at another project, such as a staging copy
//   TARGET=server writes only scripts, styles, files and the studio, for the server in worker/. Pages are made per visit.
//   ENVIRONMENT=staging|production takes the addresses from wrangler.jsonc, so the two can never disagree.
import {build} from 'esbuild'
import {cp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import * as config from '../src/config.js'
import {en} from '../src/en.js'
import {pages, shells} from '../src/studio/page.js'
import {context, renderFooter, renderHeader, siteFrom} from '../src/studio/render.js'

// SEED: another content file, used by the tests that compare the design with its approved demo content.
const {rows: seed} = await import(process.env.SEED ? pathToFileURL(resolve(process.env.SEED)) : '../content/seed.mjs')
const server = process.env.TARGET === 'server'
if (process.env.ENVIRONMENT) {
  const all = JSON.parse((await readFile('wrangler.jsonc', 'utf8')).replace(/^\s*\/\/.*$/gm, '')), vars = (all.env[process.env.ENVIRONMENT] || all).vars
  if (vars.ENVIRONMENT !== process.env.ENVIRONMENT) throw Error('Unknown environment ' + process.env.ENVIRONMENT)
  if (/REPLACE/.test(JSON.stringify(vars))) throw Error(`Build stopped: ${process.env.ENVIRONMENT} still has REPLACE values in wrangler.jsonc.`)
  Object.assign(process.env, {SUPABASE_URL: vars.SUPABASE_URL, SUPABASE_KEY: vars.SUPABASE_KEY, SITE_URL: vars.SITE_URL})
}
const supabaseUrl = process.env.SUPABASE_URL || config.supabaseUrl, supabaseKey = process.env.SUPABASE_KEY || config.supabaseKey
const out = process.argv[2] || (server ? 'dist-server' : 'dist'), site = process.env.SITE_URL || 'https://mostafadiabdev.github.io/miqnaas-portfolio/'
const connection = {name: 'connection', setup(b) { b.onLoad({filter: /src[\\/]config\.js$/}, () => ({contents: `export const supabaseUrl = ${JSON.stringify(supabaseUrl)}, supabaseKey = ${JSON.stringify(supabaseKey)}, onServer = ${server}`})) }}
const shared = {bundle: true, format: 'esm', minify: true, target: ['es2022', 'safari16'], external: ['*.woff2'], legalComments: 'none', plugins: [connection]}
const arabic = /[\u0600-\u06ff]/

/* A temporary outage must never replace the live site with the bundled content. So: the bundled content is
   used only when it is asked for by name (CMS=off), and anything else that goes wrong stops the build.
   The last published site then simply stays where it is. */
async function read(path, what) {
  let why = ''
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise(r => setTimeout(r, 2000 * i))
    try { const r = await fetch(supabaseUrl.replace(/\/$/, '') + '/rest/v1/' + path, {headers: {apikey: supabaseKey}, signal: AbortSignal.timeout(15000)}); if (r.ok) return await r.json(); why = 'HTTP ' + r.status } catch (e) { why = e.message }
  }
  throw Error(`Build stopped: ${what} could not be read (${why}). Nothing was published. For a build with the bundled content, set CMS=off.`)
}
async function content() {
  if (process.env.CMS === 'off') return ['bundled content', seed, null]
  if (!supabaseUrl) throw Error('Build stopped: no database address. Set SUPABASE_URL, or CMS=off for the bundled content.')
  const [rows, [settings]] = await Promise.all([read('published_content?select=item_id,kind,key,sort,featured_rank,data,published_at&order=sort', 'the published content'), read('site_settings?select=*', 'the site settings')])
  if (!rows.some(r => r.kind === 'page' && r.key === 'home') || !['theme', 'header', 'footer'].every(k => rows.some(r => r.kind === 'global' && r.key === k)) || !settings) throw Error('Build stopped: the published content is incomplete (home page, theme, header, footer or settings missing). Nothing was published.')
  return ['published content', rows, settings]
}
// ---------------------------------------------------------------- checks
for (const file of (await readdir('src')).filter(f => f.endsWith('.js') && f !== 'en.js')) {
  const code = (await readFile('src/' + file, 'utf8')).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [, text] of code.matchAll(/'([^'\n]*[\u0600-\u06ff][^'\n]*)'/g)) if (text !== '، ' && !(text in en)) throw Error(`No English for "${text}" (${file})`)
}

// ---------------------------------------------------------------- write
await mkdir(out + '/admin', {recursive: true})
await cp('public', out, {recursive: true})
// GitHub Pages cannot send headers, so the pages carry their own policy. The server sends a stricter one that names the exact project.
for (const file of (await readdir('src/admin')).filter(f => f.endsWith('.html'))) { const text = await readFile('src/admin/' + file, 'utf8'); await writeFile(`${out}/admin/${file}`, server ? text.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '') : text) }
await build({...shared, entryPoints: ['src/app.js', 'src/styles.css', 'src/sections.css', 'src/blocks.css'], outdir: out, splitting: true, chunkNames: 'cinema-[hash]'})
await build({...shared, entryPoints: ['src/admin/admin.js', 'src/admin/preview.js', 'src/admin/admin.css', 'src/admin/preview.css'].filter(f => !process.env.SITE_ONLY || /admin\.css$/.test(f)), outdir: out + '/admin', splitting: true, chunkNames: 'studio-[hash]'})
if (server) {
  // Cloudflare does not compress 3D files by itself. The server sends this one compressed, a third of the size.
  await writeFile(out + '/wing.glb.gz', gzipSync(await readFile('public/wing.glb'), {level: 9})); await rm(out + '/wing.glb')
  // Files are served before the server code runs, so their headers are written here.
  const db = supabaseUrl.replace(/\/$/, ''), base = "default-src 'none'; script-src 'self'; font-src 'self'; form-action 'none'; base-uri 'none'", files = `img-src 'self' data: blob: ${db}; media-src 'self' ${db}; connect-src 'self' ${db}`
  await writeFile(out + '/_headers', `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=31536000
/cinema-*
  Cache-Control: public, max-age=31536000, immutable
/*.woff2
  Cache-Control: public, max-age=31536000, immutable
/*.webp
  Cache-Control: public, max-age=86400
/*.png
  Cache-Control: public, max-age=86400
/admin/*
  Referrer-Policy: no-referrer
  X-Robots-Tag: noindex, nofollow
/admin/studio-*
  Cache-Control: public, max-age=31536000, immutable
/admin/index.html
  Cache-Control: no-cache
  Content-Security-Policy: ${base}; style-src 'self'; ${files}; frame-src 'self'; frame-ancestors 'none'
/admin/preview.html
  Cache-Control: no-cache
  Content-Security-Policy: ${base}; style-src 'self' 'unsafe-inline'; ${files}; frame-ancestors 'self'
`)
  console.log('server files for ' + site)
}
if (!server) {
const slash = path => path === '' ? '' : path + '/'
const [from, rows, settings] = await content(), cms = siteFrom(rows), storage = supabaseUrl.replace(/\/$/, '')
const {all, page, sitemap, fill} = pages(cms, {shell: shells(await readFile('src/index.html', 'utf8')), site, storage, settings})
let count = 0
for (const [kind, item] of all) for (const locale of ['ar', 'en']) {
  const [path, text, hidden] = page(kind, item, locale)
  await mkdir(`${out}/${path}`, {recursive: true})
  await writeFile(`${out}/${slash(path)}index.html`, text)
  if (!hidden) count++
}
await writeFile(out + '/sitemap.xml', sitemap())
// GitHub Pages serves 404.html for unknown addresses. It shows pages published after this build.
const base = new URL(site).pathname, blank = context(cms, {root: base, storage})
await writeFile(out + '/404.html', fill(await readFile('src/index.html', 'utf8'), {root: base, attributes: ` data-root="${base}"`, tags: `<title>Miqnaas</title>\n<meta name="robots" content="noindex">\n<script>if(location.pathname.startsWith(${JSON.stringify(base + 'en/')})){document.documentElement.lang='en';document.documentElement.dir='ltr'}</script>`, plain: true, header: renderHeader(cms.header, cms.theme, blank, {href: base + 'en/'}), main: '', footer: renderFooter(cms.footer, cms.theme, blank)}))
console.log(`${count} pages from ${from}`)
}
