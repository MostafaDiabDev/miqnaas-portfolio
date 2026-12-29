// A whole public page: head, search data and body. Used by the build and by the server, so both
// give exactly the same page. No file or network access here.
import {en} from '../en.js'
import {readMotion} from './config.js'
import {context, html, meta, renderFooter, renderHeader, renderMain, renderOpening, themeCss} from './render.js'

const arabic = /[\u0600-\u06ff]/, sections = {project: 'projects', service: 'services', article: 'insights'}, json = v => JSON.stringify(v).replace(/</g, '\\u003c')
/** The page shell in both languages. Fails when a text has no English. */
export function shells(template) {
  let text = template
  for (const key of Object.keys(en).sort((a, b) => b.length - a.length)) text = text.replaceAll(key, en[key])
  const left = text.split('\n').filter(line => arabic.test(line))
  if (left.length) throw Error('No English for:\n' + left.join('\n').slice(0, 1200))
  return {ar: template, en: text.replace('<html dir="rtl" lang="ar"', '<html dir="ltr" lang="en"')}
}
/** Public folder of an item: "", "about", "projects/scent". English gets "en/" in front. */
export const folder = (kind, item, locale) => {
  const slug = item.slug?.[locale] || item.slug?.ar || item.key, home = kind === 'page' && item.key === 'home'
  return [locale === 'en' && 'en', sections[kind], !home && slug].filter(Boolean).join('/')
}
// Lists at /projects/, /services/ and /insights/, drawn with the sections the design already has.
const listing = (kind, ar, eng, block) => ({key: 'list-' + kind, listing: kind, title: {ar, en: eng}, slug: {ar: sections[kind], en: sections[kind]}, blocks: [
  {id: 'list-head', type: 'hero', variant: 'plain', props: {eyebrow: {ar: 'MIQNAAS', en: 'MIQNAAS'}, line1: {ar, en: eng}, line2: {}, text: {}, label: {}, link: ''}},
  {id: 'list-body', variant: '', props: {eyebrow: {}, title: {}, text: {}, items: []}, ...block}]})
const listings = [listing('project', 'أعمالنا', 'Work', {type: 'projectGrid', variant: 'cards', bindings: {source: 'project', only: 'all', limit: 24}}), listing('service', 'خدماتنا', 'Services', {type: 'serviceList'}), listing('article', 'مقالات', 'Insights', {type: 'articleList'})]

/**
 * cms: from siteFrom(). site: public address, ending in "/". settings: the site_settings row.
 * delivery: "/media/" when a server hands out uploaded files; empty while they come from public storage.
 */
export function pages(cms, {shell, site, storage = '', settings = null, delivery = '', lists = false}) {
  const slash = path => path === '' ? '' : path + '/', absolute = path => site + slash(path).split('/').map(encodeURIComponent).join('/')
  const inside = {project: cms.items.project || [], client: cms.items.client || [], service: (cms.items.service || []).filter(s => s.image).map(({id, key, slug, title, image, depth}) => ({id, key, slug, title, image, depth})), page: (cms.items.page || []).map(({id, key, slug, title, blocks}) => ({id, key, slug, title, ...(key === 'home' ? {blocks: (blocks || []).filter(b => b.type === 'serviceList' && b.variant === 'film').map(({type, variant, props}) => ({type, variant, props: {items: props.items}}))} : {})}))}
  // A page of your own (Our services, Work) takes the place of the automatic list; the old address leads there.
  const own = kind => (cms.items.page || []).find(x => x.key === {project: 'work', service: 'services', article: 'insights'}[kind])
  const text = JSON.stringify(inside), used = Object.fromEntries(Object.entries(cms.media).filter(([id]) => text.includes(id)))
  /** Only what the page's scripts need: projects for the case dialog, and the files they use. */
  const data = json({items: inside, media: used, stamp: cms.stamp, settings, ...(delivery ? {delivery, server: true} : {})})
  const all = [...['page', 'project', 'service', 'article'].flatMap(kind => (cms.items[kind] || []).map(item => [kind, item])), ...(lists ? listings.filter(x => cms.items[x.listing]?.length && !own(x.listing)).map(x => ['page', x]) : [])]
  const view = (locale, root, home = false) => context(cms, {locale, root, home, storage, delivery})

  const {enabled, opening} = settings ? readMotion(settings.motion) : {}        // settings that cannot be read: no opening
  function fill(text, {root, attributes, tags, icon, header, main, footer, plain = false}) {
    const parts = {'@page@': attributes, '<!--meta-->': tags, '<!--theme-->': themeCss(cms.theme, cms.header), '<!--header-->': `\n${header}\n`, '<!--main-->': `\n${main}\n`, '<!--footer-->': `\n${footer}\n`, '<!--data-->': data, '<!--opening-->': enabled && opening && !plain ? renderOpening(cms.theme) : ''}
    // The shell's own files move with the folder; content already has the right paths.
    text = text.replace(/((?:src|href)=")(?!https?:|#|\.)([^"<]+)"/g, `$1${root}$2"`)
    if (icon) text = text.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="${icon}">`)
    for (const [mark, value] of Object.entries(parts)) text = text.replace(mark, () => String(value))
    return text
  }
  /** preview: nothing for search engines, and links to files the visitor may not open directly go through `blobs`. */
  function page(kind, item, locale, {root = '../'.repeat(folder(kind, item, locale).split('/').filter(Boolean).length), preview = false, blobs = {}} = {}) {
    const path = folder(kind, item, locale), home = kind === 'page' && item.key === 'home', c = preview ? context(cms, {locale, root, home, storage, delivery, blobs}) : view(locale, root, home), m = meta(kind, item, c)
    const other = locale === 'ar' ? 'en' : 'ar', there = folder(kind, item, other), eng = locale === 'en'
    const image = m.image && cms.media[m.image], shared = image ? (image.source === 'static' ? site + image.path : delivery ? site + c.file(m.image).slice(1) : c.file(m.image)) : site + 'share.jpg'
    const canonical = m.canonical || absolute(path), company = {'@type': 'Organization', name: 'Miqnaas', url: site, logo: site + 'icon.png'}
    const about = {'@context': 'https://schema.org', '@type': {project: 'CreativeWork', article: 'Article', service: 'Service'}[kind] || 'WebPage', name: m.title, description: m.description || undefined, url: canonical, inLanguage: locale, ...(kind === 'project' || kind === 'article' ? {image: shared, publisher: company} : {}), ...(kind === 'article' ? {headline: m.title, author: company, dateModified: cms.times?.[item.id] || undefined} : {}), ...(kind === 'service' ? {provider: company} : {})}
    const trail = home ? {'@context': 'https://schema.org', ...company} : {'@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Miqnaas', absolute(eng ? 'en' : '')], ...(sections[kind] && (own(kind) || lists) ? [[c.t((own(kind) || listings.find(x => x.listing === kind)).title), absolute(own(kind) ? folder('page', own(kind), locale) : (eng ? 'en/' : '') + sections[kind])]] : []), [m.title, canonical]].map(([name, at], i) => ({'@type': 'ListItem', position: i + 1, name, item: at}))}
    const tags = preview ? html`<title>${m.title}</title>
<meta name="robots" content="noindex,nofollow">` : html`<title>${m.title}</title>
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
<meta name="twitter:title" content="${m.ogTitle}">
<meta name="twitter:description" content="${m.ogDescription}">
<meta name="twitter:image" content="${shared}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="${locale}" href="${absolute(path)}">
<link rel="alternate" hreflang="${other}" href="${absolute(there)}">
<link rel="alternate" hreflang="x-default" href="${absolute(folder(kind, item, 'ar'))}">`
    const icon = cms.theme.favicon && cms.media[cms.theme.favicon] ? c.file(cms.theme.favicon) : ''
    return [path, fill(shell[locale], {root, plain: preview, attributes: ` data-root="${root}" data-kind="${kind}" data-key="${item.key}"${preview ? ' data-preview="1"' : ''}`, tags: `${tags}${preview ? '' : `\n<script type="application/ld+json">${json(about)}</script>\n<script type="application/ld+json">${json(trail)}</script>`}`, icon,
      header: renderHeader(cms.header, cms.theme, c, {href: preview ? '#' : root + slash(there) || './'}), main: renderMain(kind, item, c), footer: renderFooter(cms.footer, cms.theme, c)}), m.noindex]
  }
  /** Same words and layout as the page visitors already know for a missing address. */
  function missing(locale, root) {
    const c = view(locale, root)
    return fill(shell[locale], {root, plain: true, attributes: ` data-root="${root}" data-missing="1"`, tags: `<title>Miqnaas</title>\n<meta name="robots" content="noindex">`, header: renderHeader(cms.header, cms.theme, c, {href: root + (locale === 'ar' ? 'en/' : '') || './'}), main: html`<article class="reading"><h1>${c.ui('الصفحة غير موجودة')}</h1><a class="pill" href="${root || './'}">${c.ui('العودة للموقع')}</a></article>`, footer: renderFooter(cms.footer, cms.theme, c)})
  }
  function sitemap() {
    const out = []
    for (const [kind, item] of all) for (const locale of ['ar', 'en']) if (!meta(kind, item, view(locale, '')).noindex) out.push([absolute(folder(kind, item, locale)), absolute(folder(kind, item, 'ar')), absolute(folder(kind, item, 'en')), cms.times?.[item.id]])
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${out.map(([loc, ar, eng, at]) => `<url><loc>${loc}</loc>${at ? `<lastmod>${new Date(at).toISOString()}</lastmod>` : ''}<xhtml:link rel="alternate" hreflang="ar" href="${ar}"/><xhtml:link rel="alternate" hreflang="en" href="${eng}"/></url>`).join('\n')}\n</urlset>\n`
  }
  /** Decoded path ("/en/projects/x/") to {kind, item, locale}, or {move: path} for another spelling of a published address. */
  function find(path) {
    const parts = path.split('/').filter(Boolean), locale = parts[0] === 'en' ? 'en' : 'ar', want = parts.join('/')
    const exact = all.find(([kind, item]) => folder(kind, item, locale) === want)
    if (exact) return path === '/' + slash(want) ? {kind: exact[0], item: exact[1], locale} : {move: '/' + slash(want)}
    const rest = locale === 'en' ? parts.slice(1) : parts, kind = rest.length === 2 ? Object.keys(sections).find(k => sections[k] === rest[0]) : rest.length === 1 ? 'page' : null, name = rest.at(-1)
    const list = rest.length === 1 && Object.keys(sections).find(k => sections[k] === rest[0]); if (list && own(list)) return {move: '/' + slash(folder('page', own(list), locale))}
    const near = kind && all.find(([k, x]) => k === kind && [x.key, x.slug?.ar, x.slug?.en].includes(name))
    return near ? {move: '/' + slash(folder(near[0], near[1], locale))} : null
  }
  return {all, page, missing, sitemap, find, view, fill, absolute, data}
}
