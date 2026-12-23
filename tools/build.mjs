// Static site: published content (or the bundled seed) -> HTML in both languages, plus the dashboard.
//   node tools/build.mjs [folder]     CMS=off uses only content/seed.mjs, for repeatable builds
//   SUPABASE_URL, SUPABASE_KEY and SITE_URL point a build at another project, such as a staging copy
import {build} from 'esbuild'
import {cp, mkdir, readFile, readdir, writeFile} from 'node:fs/promises'
import {rows as seed} from '../content/seed.mjs'
import * as config from '../src/config.js'
import {en} from '../src/en.js'
import {context, html, meta, renderFooter, renderHeader, renderMain, siteFrom, themeCss} from '../src/studio/render.js'

const supabaseUrl = process.env.SUPABASE_URL || config.supabaseUrl, supabaseKey = process.env.SUPABASE_KEY || config.supabaseKey
const out = process.argv[2] || 'dist', site = process.env.SITE_URL || 'https://mostafadiabdev.github.io/miqnaas-portfolio/'
const connection = {name: 'connection', setup(b) { b.onLoad({filter: /src[\\/]config\.js$/}, () => ({contents: `export const supabaseUrl = ${JSON.stringify(supabaseUrl)}, supabaseKey = ${JSON.stringify(supabaseKey)}`})) }}
const shared = {bundle: true, format: 'esm', minify: true, target: ['es2022', 'safari16'], external: ['*.woff2'], legalComments: 'none', plugins: [connection]}
const arabic = /[\u0600-\u06ff]/

async function content() {
  if (process.env.CMS === 'off' || !supabaseUrl) return ['bundled content', seed]
  try {
    const response = await fetch(supabaseUrl.replace(/\/$/, '') + '/rest/v1/published_content?select=item_id,kind,key,sort,featured_rank,data,published_at&order=sort', {headers: {apikey: supabaseKey}, signal: AbortSignal.timeout(15000)})
    const rows = response.ok ? await response.json() : []
    if (rows.some(r => r.kind === 'page' && r.key === 'home')) return ['published content', rows]
    return [`bundled content (CMS answered ${response.status})`, seed]
  } catch (e) { return [`bundled content (CMS not reached: ${e.message})`, seed] }
}
/** Motion, sound and form choices as they are now, so a page starts right even before it can ask for newer ones. */
async function choices() {
  if (process.env.CMS === 'off' || !supabaseUrl) return null
  try { const r = await fetch(supabaseUrl.replace(/\/$/, '') + '/rest/v1/site_settings?select=*', {headers: {apikey: supabaseKey}, signal: AbortSignal.timeout(15000)}); return r.ok ? (await r.json())[0] || null : null } catch { return null }
}
const [[from, rows], settings] = await Promise.all([content(), choices()]), cms = siteFrom(rows)

// ---------------------------------------------------------------- page shell
const template = await readFile('src/index.html', 'utf8')
const translate = text => {
  for (const key of Object.keys(en).sort((a, b) => b.length - a.length)) text = text.replaceAll(key, en[key])
  const left = text.split('\n').filter(line => arabic.test(line))
  if (left.length) throw Error('No English for:\n' + left.join('\n').slice(0, 1200))
  return text.replace('<html dir="rtl" lang="ar"', '<html dir="ltr" lang="en"')
}
const shell = {ar: template, en: translate(template)}
const slash = path => path === '' ? '' : path + '/'
/** Public folder of an item: "", "about", "projects/scent". English gets "en/" in front. */
const folder = (kind, item, locale) => {
  const slug = item.slug?.[locale] || item.slug?.ar || item.key, home = kind === 'page' && item.key === 'home'
  return [locale === 'en' && 'en', {project: 'projects', service: 'services', article: 'insights'}[kind], !home && slug].filter(Boolean).join('/')
}
const absolute = path => site + slash(path).split('/').map(encodeURIComponent).join('/')
const storage = supabaseUrl.replace(/\/$/, '')

/** Only what the page's scripts need: projects for the case dialog, and the files they use. */
function dataFor() {
  const items = {project: cms.items.project || [], client: cms.items.client || [], page: (cms.items.page || []).map(({id, key, slug, title}) => ({id, key, slug, title}))}
  const text = JSON.stringify(items), used = Object.fromEntries(Object.entries(cms.media).filter(([id]) => text.includes(id)))
  return JSON.stringify({items, media: used, stamp: cms.stamp, settings}).replace(/</g, '\\u003c')
}
const data = dataFor()

function page(kind, item, locale) {
  const path = folder(kind, item, locale), root = '../'.repeat(path.split('/').filter(Boolean).length)
  const c = context(cms, {locale, root, home: kind === 'page' && item.key === 'home', storage}), m = meta(kind, item, c)
  const other = locale === 'ar' ? 'en' : 'ar', there = folder(kind, item, other)
  const image = m.image && cms.media[m.image], shared = image ? (image.source === 'static' ? site + image.path : c.file(m.image)) : site + 'share.jpg'
  const canonical = m.canonical || absolute(path)
  const about = {'@context': 'https://schema.org', '@type': {project: 'CreativeWork', article: 'Article', service: 'Service'}[kind] || 'WebPage', name: m.title, description: m.description || undefined, url: canonical, inLanguage: locale, ...(kind === 'project' || kind === 'article' ? {image: shared, publisher: {'@type': 'Organization', name: 'Miqnaas', url: site}} : {})}
  const tags = html`<title>${m.title}</title>
${m.description && html`<meta name="description" content="${m.description}">
`}${m.noindex && html`<meta name="robots" content="noindex">
`}<meta name="theme-color" content="${cms.theme.night || '#090909'}">
<meta property="og:type" content="${kind === 'article' ? 'article' : 'website'}">
<meta property="og:locale" content="${locale}">
<meta property="og:site_name" content="Miqnaas">
<meta property="og:title" content="${m.ogTitle}">
<meta property="og:description" content="${m.ogDescription}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${shared}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="${locale}" href="${absolute(path)}">
<link rel="alternate" hreflang="${other}" href="${absolute(there)}">`
  const icon = cms.theme.favicon && cms.media[cms.theme.favicon] ? c.file(cms.theme.favicon) : ''
  return [path, fill(shell[locale], {root, attributes: ` data-root="${root}" data-kind="${kind}" data-key="${item.key}"`, tags: `${tags}\n<script type="application/ld+json">${JSON.stringify(about).replace(/</g, '\\u003c')}</script>`, icon,
    header: renderHeader(cms.header, cms.theme, c, {href: root + slash(there) || './'}), main: renderMain(kind, item, c), footer: renderFooter(cms.footer, cms.theme, c)}), m.noindex]
}
function fill(text, {root, attributes, tags, icon, header, main, footer}) {
  const parts = {'@page@': attributes, '<!--meta-->': tags, '<!--theme-->': themeCss(cms.theme, cms.header), '<!--header-->': `\n${header}\n`, '<!--main-->': `\n${main}\n`, '<!--footer-->': `\n${footer}\n`, '<!--data-->': data}
  // The shell's own files move with the folder; content already has the right paths.
  text = text.replace(/((?:src|href)=")(?!https?:|#|\.)([^"<]+)"/g, `$1${root}$2"`)
  if (icon) text = text.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="${icon}">`)
  for (const [mark, value] of Object.entries(parts)) text = text.replace(mark, () => String(value))
  return text
}

// ---------------------------------------------------------------- checks
for (const file of (await readdir('src')).filter(f => f.endsWith('.js') && f !== 'en.js')) {
  const code = (await readFile('src/' + file, 'utf8')).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [, text] of code.matchAll(/'([^'\n]*[\u0600-\u06ff][^'\n]*)'/g)) if (text !== '، ' && !(text in en)) throw Error(`No English for "${text}" (${file})`)
}

// ---------------------------------------------------------------- write
await mkdir(out + '/admin', {recursive: true})
await cp('public', out, {recursive: true})
const index = []
for (const kind of ['page', 'project', 'service', 'article']) for (const item of cms.items[kind] || []) for (const locale of ['ar', 'en']) {
  const [path, text, hidden] = page(kind, item, locale)
  await mkdir(`${out}/${path}`, {recursive: true})
  await writeFile(`${out}/${slash(path)}index.html`, text)
  if (!hidden) index.push([absolute(path), absolute(folder(kind, item, 'ar')), absolute(folder(kind, item, 'en'))])
}
await writeFile(out + '/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${index.map(([loc, ar, eng]) => `<url><loc>${loc}</loc><xhtml:link rel="alternate" hreflang="ar" href="${ar}"/><xhtml:link rel="alternate" hreflang="en" href="${eng}"/></url>`).join('\n')}\n</urlset>\n`)
// GitHub Pages serves 404.html for unknown addresses. It shows pages published after this build.
const base = new URL(site).pathname, blank = context(cms, {root: base, storage})
await writeFile(out + '/404.html', fill(shell.ar, {root: base, attributes: ` data-root="${base}"`, tags: `<title>Miqnaas</title>\n<meta name="robots" content="noindex">\n<script>if(location.pathname.startsWith(${JSON.stringify(base + 'en/')})){document.documentElement.lang='en';document.documentElement.dir='ltr'}</script>`, header: renderHeader(cms.header, cms.theme, blank, {href: base + 'en/'}), main: '', footer: renderFooter(cms.footer, cms.theme, blank)}))
for (const file of (await readdir('src/admin')).filter(f => f.endsWith('.html'))) await cp('src/admin/' + file, `${out}/admin/${file}`)
await build({...shared, entryPoints: ['src/app.js', 'src/styles.css', 'src/sections.css', 'src/blocks.css'], outdir: out, splitting: true, chunkNames: 'cinema-[hash]'})
await build({...shared, entryPoints: ['src/admin/admin.js', 'src/admin/preview.js', 'src/admin/admin.css', 'src/admin/preview.css'].filter(f => !process.env.SITE_ONLY || /admin\.css$/.test(f)), outdir: out + '/admin', splitting: true, chunkNames: 'studio-[hash]'})
console.log(`${index.length} pages from ${from}`)
