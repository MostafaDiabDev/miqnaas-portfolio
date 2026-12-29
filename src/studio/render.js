// The only place that turns content into HTML: for the build, the live site and the builder.
// Every value goes through html`` and is escaped; nothing from the CMS is ever used as markup.
import {en as dictionary} from '../en.js'
import {feathers} from './feathers.js'
import {blocks as registry, devices, fixedLayout, safeLink, styles} from './schema.js'

class Safe { constructor(s) { this.s = s } toString() { return this.s } }
const escape = v => String(v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])
const put = v => v === null || v === undefined || v === false ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(put).join('') : escape(v)
export const html = (parts, ...values) => new Safe(parts.reduce((out, part, i) => out + part + (i < values.length ? put(values[i]) : ''), ''))
const no = i => String(i + 1).padStart(2, '0')

/** Small, safe text format: blank line = paragraph, "## " heading, "- " list, **bold**, [text](link). */
export function rich(text, c, title = html`h3`) {
  const inline = line => {
    const out = [], rule = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
    let at = 0
    for (const m of line.matchAll(rule)) {
      out.push(line.slice(at, m.index)); at = m.index + m[0].length
      out.push(m[1] ? html`<strong>${m[1]}</strong>` : safeLink(m[3]) && m[3] ? html`<a href="${c.href(m[3])}">${m[2]}</a>` : m[2])
    }
    return [...out, line.slice(at)]
  }
  return String(text || '').split(/\n\s*\n/).filter(x => x.trim()).map(part => {
    const lines = part.trim().split('\n')
    const list = l => html`<ul>${l.map(x => html`<li>${inline(x.slice(2))}</li>`)}</ul>`, bullets = l => l.length && l.every(x => x.startsWith('- ')), rest = lines.slice(1)
    if (bullets(lines)) return list(lines)
    if (lines[0].startsWith('## ')) return html`<${title}>${inline(lines[0].slice(3))}</${title}>${bullets(rest) ? list(rest) : rest.length ? html`<p>${inline(rest.join(' '))}</p>` : ''}`
    return html`<p>${lines.map((l, i) => i ? [html`<br>`, ...inline(l)] : inline(l))}</p>`
  })
}

/**
 * site: {items: {project: [...], ...}, media: {id: file}, theme, header, footer}; every item is {id, key, slug, rank, ...document}
 * root: path from the page to the site root ("", "../", "../../")
 */
export function context(site, {locale = 'ar', root = '', home = false, edit = false, storage = '', delivery = '', blobs = {}} = {}) {
  const c = {site, locale, root, home, edit, rtl: locale === 'ar', base: root + (locale === 'en' ? 'en/' : '')}
  c.t = v => typeof v === 'string' ? v : v?.[locale]?.trim?.() ? v[locale] : v?.ar || v?.en || ''
  c.ui = text => locale === 'en' ? dictionary[text] ?? text : text
  c.arrow = locale === 'en' ? '→' : '←'
  c.list = kind => site.items?.[kind] || []
  c.find = (kind, id) => c.list(kind).find(x => x.id === id)
  c.pick = (kind, ids) => ids?.length ? ids.map(id => c.find(kind, id)).filter(Boolean) : c.list(kind)
  c.url = (kind, item) => { const slug = item.slug?.[locale] || item.slug?.ar || item.key; return kind === 'page' ? item.key === 'home' ? c.base || './' : `${c.base}${slug}/` : `${c.base}${{project: 'projects', service: 'services', article: 'insights'}[kind]}/${slug}/` }
  c.href = v => {
    if (!safeLink(v) || !v || v === 'brief') return '#'
    if (v[0] === '#') return home ? v : (c.base || './') + v
    if (v.startsWith('page:')) { const page = c.list('page').find(x => x.key === v.slice(5)); return page ? c.url('page', page) : '#' }
    return v
  }
  c.file = (id, small) => {
    const m = site.media?.[id]
    if (!m) return ''
    if (blobs[id]) return blobs[id]
    return m.source === 'static' ? root + (small && m.small || m.path) : delivery ? `${delivery}${id}.${String(m.path).split('.').pop()}` : `${storage}/storage/v1/object/public/media-public/${encodeURIComponent(m.path)}`
  }
  c.media = id => site.media?.[id]
  c.img = (id, {cls = '', sizes = '100vw', style = '', eager = false} = {}) => {
    const m = site.media?.[id]
    if (!m || m.kind && m.kind !== 'image') return ''
    return html`<img${cls && html` class="${cls}"`}${eager ? '' : html` loading="lazy" decoding="async"`} src="${c.file(id)}"${m.source === 'static' && m.small ? html` srcset="${root + m.small} 900w, ${root + m.path} ${m.w || 1536}w" sizes="${sizes}"` : ''}${m.w && html` width="${m.w}"`}${m.h && html` height="${m.h}"`} alt="${c.t(m.alt)}"${style && html` style="${style}"`}>`
  }
  c.button = (label, link, cls = 'pill', arrow = true) => {
    const text = c.t(label)
    if (!text || !link && !edit) return ''
    const inner = html`${text}${arrow ? html` <i aria-hidden="true">${c.arrow}</i>` : ''}`
    return link === 'brief' ? html`<button type="button" class="${cls}" data-brief>${inner}</button>` : html`<a class="${cls}" href="${c.href(link)}">${inner}</a>`
  }
  return c
}

// ---------------------------------------------------------------- blocks
const focus = p => /^\d{1,3}% \d{1,3}%$/.test(p.focus || '') ? p.focus : '50% 50%'
const head = (p, c, e, plain) => {
  const cls = plain ? '' : html` class="reveal"`
  return html`${(c.t(p.eyebrow) || c.edit) && html`<small${cls}${e('eyebrow')}>${c.t(p.eyebrow)}</small>
`}${(c.t(p.title) || c.edit) && html`<h2${cls}${e('title')}>${c.t(p.title)}</h2>`}`
}
const scene = (p, i, total, c) => html`<article class="case" data-track="pin" data-key="${p.key}"><div class="stick">
<div class="frame">${c.img(p.cover, {style: `object-position:${focus(p)}`})}</div>
<div class="caption"><small>${no(i)} / ${no(total - 1)}&emsp;${p.tag}</small><h3>${c.t(p.title)}</h3><p>${c.t(p.summary)}</p><button type="button" class="pill" data-project="${p.key}">${c.ui('شاهد المشروع')} <i aria-hidden="true">${c.arrow}</i></button></div>
</div></article>`
/** The same scene for a service. It leads to the service's own page. */
const serviceScene = (s, i, total, c) => html`<article class="case" data-track="pin" data-service="${s.key}" data-href="${c.url('service', s)}"><div class="stick">
<div class="frame">${c.img(s.image, {style: `object-position:${focus(s)}`})}</div>
<div class="caption"><small>${no(i)} / ${no(total - 1)}${s.tag && html`&emsp;${s.tag}`}</small><h3>${c.t(s.title)}</h3><p>${c.t(s.summary)}</p><a class="pill" href="${c.url('service', s)}">${c.ui('اكتشف الخدمة')} <i aria-hidden="true">${c.arrow}</i></a></div>
</div></article>`
const serviceCard = (s, c) => html`<a class="card reveal${s.image ? '' : ' words'}" href="${c.url('service', s)}">${s.image && html`<div>${c.img(s.image, {sizes: '(max-width:900px) 90vw, 30vw'})}</div>`}<h3>${c.t(s.title)}</h3><p>${c.t(s.summary)}</p></a>`
const card = (p, c) => html`<a class="card" href="${c.url('project', p)}" data-project="${p.key}"><div>${c.img(p.cover, {sizes: '(max-width:900px) 90vw, 45vw', style: `object-position:${focus(p)}`})}</div><small>${p.tag}</small><h3>${c.t(p.title)}</h3><p>${c.t(p.summary)}</p></a>`
export const featured = site => { const all = site.items?.project || [], top = all.filter(p => p.rank).sort((a, b) => a.rank - b.rank); return top.length ? top : all }
const projectsFor = (b, c) => (b.bindings?.only === 'all' ? c.list('project') : featured(c.site)).slice(0, b.bindings?.limit || 12)

const draw = {
  hero: (b, c, e) => {
    const p = b.props, words = [html`<small${e('eyebrow')}>${c.t(p.eyebrow).split(' / ').flatMap((x, i) => i ? [html`&emsp;/&emsp;`, x] : [x])}</small>`, html`
<h1><span${e('line1')}>${c.t(p.line1)}</span> <em><span${e('line2')}>${c.t(p.line2)}</span></em></h1>`, (c.t(p.text) || c.edit) && html`
<p${e('text')}>${c.t(p.text)}</p>`, html`
${c.button(p.label, p.link)}`]
    if (b.variant === 'wing') return html`<div class="sequence"><div class="screen">
<div class="hero">
<div class="copy">
${words}
</div>
<div id="stage" role="img" aria-label="${c.ui('جناح من التيتانيوم')}"><img class="wing-poster" src="${c.root}wing.webp" alt="" width="1024" height="1024" fetchpriority="high"></div>
</div>
<div class="montage" inert></div>
</div></div>`
    return html`<div class="opening ${b.variant === 'media' ? 'with-media' : ''}"><div class="copy">${words}</div>${b.variant === 'media' && html`<div class="picture">${c.img(p.image, {eager: true, sizes: '(max-width:900px) 100vw, 50vw'})}</div>`}</div>`
  },
  strip: (b, c, e) => html`<div class="strip"><span${e('title')}>${c.t(b.props.title)}</span><ul>${b.props.items.map(x => html`<li>${c.t(x.text)}</li>`)}</ul></div>`,
  brandStatement: (b, c, e) => html`<div class="idea" data-track="pin"><div class="stick">
<img class="feather" src="${c.root}feather.webp" alt="" width="1200" height="222" loading="lazy" decoding="async">
<p data-words${e('text')}>${c.t(b.props.text)}</p>
</div></div>`,
  projectGrid: (b, c, e) => {
    const list = projectsFor(b, c)
    if (!list.length) return c.t(b.props.emptyTitle) || c.t(b.props.emptyText) || c.edit ? html`<div class="empty-state"><h2 class="reveal"${e('emptyTitle')}>${c.t(b.props.emptyTitle) || c.ui('لا توجد مشاريع منشورة بعد.')}</h2><p class="reveal"${e('emptyText')}>${c.t(b.props.emptyText)}</p>${c.button({ar: 'ابدأ مشروعك', en: 'Start a project'}, 'brief')}</div>` : ''
    const intro = html`${head(b.props, c, e)}${(c.t(b.props.text) || c.edit) && html`
<p class="reveal"${e('text')}>${c.t(b.props.text)}</p>`}`
    return b.variant === 'film' ? html`<div class="intro">
${intro}
</div>
${list.map((p, i) => html`${i ? '\n' : ''}${scene(p, i, list.length, c)}`)}` : html`${intro}<div class="cards">${list.map(p => card(p, c))}</div>`
  },
  featuredProject: (b, c) => { const p = c.find('project', b.props.project); return p ? scene(p, 0, 1, c) : '' },
  beforeAfter: (b, c, e) => html`${head(b.props, c, e)}<div class="compare" style="--at:50%">${c.img(b.props.before)}<div>${c.img(b.props.after)}</div><input type="range" min="0" max="100" value="50" aria-label="${c.t(b.props.title) || c.ui('قبل وبعد')}"></div>`,
  gallery: (b, c, e) => html`${head(b.props, c, e)}<div class="gallery">${b.props.items.map(x => html`<figure class="reveal">${c.img(x.image, {sizes: '(max-width:900px) 90vw, 45vw'})}${c.t(x.caption) && html`<figcaption>${c.t(x.caption)}</figcaption>`}</figure>`)}</div>`,
  serviceList: (b, c, e) => {
    const list = c.pick('service', b.props.items), intro = html`${head(b.props, c, e)}${c.t(b.props.text) && html`
<p class="reveal"${e('text')}>${c.t(b.props.text)}</p>`}`
    if (b.variant === 'film') { const shown = list.filter(s => c.media(s.image)); return html`<div class="intro">
${intro}
</div>
${shown.map((s, i) => html`${i ? '\n' : ''}${serviceScene(s, i, shown.length, c)}`)}` }
    // Everything published: under its category, in the order of the categories. Hand-picked services stay in one row.
    const groups = b.props.items?.length ? [] : c.list('term').map(x => [x, list.filter(s => s.category === x.id)]).filter(([, l]) => l.length), rest = list.filter(s => !groups.some(([, l]) => l.includes(s)))
    return html`${intro}${groups.map(([x, l]) => html`<h2 class="group reveal">${c.t(x.title)}</h2><div class="cards three">${l.map(s => serviceCard(s, c))}</div>`)}${rest.length ? html`<div class="cards three">${rest.map(s => serviceCard(s, c))}</div>` : ''}`
  },
  serviceAccordion: (b, c, e) => html`${head(b.props, c, e)}
${c.pick('service', b.props.items).map((s, i) => html`${i ? '\n' : ''}<details name="${b.props.anchor || b.id}" class="reveal"${s.image && html` data-peek="${c.file(s.image, true)}"`}><summary><span class="no">${no(i)}</span><span class="name">${c.t(s.title)}</span></summary><div class="more"><p>${c.t(s.summary)}${c.t(s.body) && html` <a href="${c.url('service', s)}">${c.ui('تفاصيل الخدمة')}</a>`}</p><ul class="chips">${(s.points || []).map(x => html`<li>${c.t(x.text)}</li>`)}</ul></div></details>`)}`,
  finder: (b, c, e) => {
    const [first] = b.props.items
    return html`${head(b.props, c, e)}
<div class="grid reveal">
<div class="options" role="group" aria-label="${c.ui('هدفك')}">${b.props.items.map((x, i) => html`<button type="button" aria-pressed="${i ? 'false' : 'true'}" data-image="${c.file(x.image)}" data-plan="${c.t(x.plan)}">${c.t(x.text)}</button>`)}</div>
<div id="match"><img loading="lazy" decoding="async" src="${c.file(first?.image)}" width="1536" height="1024" alt=""><p aria-live="polite">${c.t(b.props.hint)}&ensp;/&ensp;<span class="plan">${c.t(first?.plan)}</span></p><button type="button" class="pill" data-brief>${c.t(b.props.label)}</button></div>
</div>`
  },
  journey: (b, c, e) => html`<div class="stick"><div class="flood">
${head(b.props, c, e, true)}
<p${e('text')}>${c.t(b.props.text)}</p>
<ol class="journey">${b.props.items.map(x => html`<li>${c.t(x.text)}</li>`)}</ol>
</div></div>`,
  processTimeline: (b, c, e) => html`<div class="stick"${b.props.items.length !== 4 && html` style="--steps:${b.props.items.length}"`}>
<div class="head">${head(b.props, c, e, true)}</div>
<img class="feather" src="${c.root}feather.webp" alt="" width="1200" height="222" loading="lazy" decoding="async">
<ol class="steps">
${b.props.items.map((x, i) => html`<li><span>${no(i)}</span><h3>${c.t(x.title)}</h3><p>${c.t(x.text)}</p></li>
`)}</ol>
</div>`,
  logoMarquee: (b, c, e) => { const list = c.pick('client', b.props.items); return html`<p class="label"${e('title')}>${c.t(b.props.title)}</p><div class="marquee"><ul>${list.map(x => html`<li>${x.logo ? c.img(x.logo, {sizes: '200px'}) : c.t(x.title)}</li>`)}</ul></div>` },
  statistics: (b, c, e) => html`${head(b.props, c, e)}<dl class="figures">${b.props.items.map(x => html`<div class="reveal"><dt>${c.t(x.label)}</dt><dd>${x.value}</dd></div>`)}</dl>`,
  testimonials: (b, c, e) => html`${head(b.props, c, e)}<div class="quotes">${c.pick('testimonial', b.props.items).map(x => html`<figure class="reveal"><blockquote>${c.t(x.quote)}</blockquote><figcaption>${x.photo && c.img(x.photo, {sizes: '80px'})}<span><b>${c.t(x.title)}</b>${c.t(x.role)}</span></figcaption></figure>`)}</div>`,
  team: (b, c, e) => html`${head(b.props, c, e)}<div class="people">${c.pick('member', b.props.items).map(x => html`<figure class="reveal">${x.photo && c.img(x.photo, {sizes: '(max-width:900px) 45vw, 25vw'})}<figcaption><b>${c.t(x.title)}</b><span>${c.t(x.role)}</span><p>${c.t(x.bio)}</p></figcaption></figure>`)}</div>`,
  richText: (b, c, e) => html`${(c.t(b.props.title) || c.edit) && html`<h2 class="reveal"${e('title')}>${c.t(b.props.title)}</h2>`}<div class="prose">${rich(c.t(b.props.text), c)}</div>`,
  faq: (b, c, e) => html`${head(b.props, c, e)}
${b.props.items.map((x, i) => html`${i ? '\n' : ''}<details name="${b.props.anchor || b.id}" class="reveal"><summary>${c.t(x.q)}</summary><p>${c.t(x.a)}</p></details>`)}`,
  articleList: (b, c, e) => html`${head(b.props, c, e)}
${c.pick('article', b.props.items).map((x, i) => html`${i ? '\n' : ''}<details name="${b.props.anchor || b.id}" class="reveal"><summary>${c.t(x.title)}</summary><p>${c.t(x.summary)}${c.t(x.body) && html` <a href="${c.url('article', x)}">${c.ui('اقرأ المقال')}</a>`}</p></details>`)}`,
  video: (b, c, e) => html`${(c.t(b.props.title) || c.edit) && html`<h2 class="reveal"${e('title')}>${c.t(b.props.title)}</h2>`}${b.props.video && html`<video controls playsinline preload="none" src="${c.file(b.props.video)}"${b.props.poster && html` poster="${c.file(b.props.poster)}"`}></video>`}`,
  contact: (b, c, e) => html`${head(b.props, c, e)}<p${e('text')}>${c.t(b.props.text)}</p>${c.button(b.props.label, 'brief', 'pill big')}`,
  cta: (b, c, e) => html`<h2 class="reveal"${e('title')}>${c.t(b.props.title)}</h2>${(c.t(b.props.text) || c.edit) && html`<p${e('text')}>${c.t(b.props.text)}</p>`}${c.button(b.props.label, b.props.link, 'pill big')}`,
}
const bare = new Set(['strip', 'brandStatement', 'hero', 'featuredProject'])        // draw their own outer element
const pinned = new Set(['journey', 'processTimeline'])
const role = {projectGrid: 'work', serviceFilm: 'work', serviceAccordion: 'services', finder: 'finder', journey: 'impact', processTimeline: 'process'}
const names = b => {
  const out = [], given = b.responsive || {}
  if (!fixedLayout(b)) for (const device of Object.keys(devices)) for (const [k, v] of Object.entries(given[device] || {})) if (v && styles[k]) out.push(`${device === 'base' ? '' : device + '-'}${k}${v === true ? '' : '-' + v}`)
  if (fixedLayout(b)) for (const device of Object.keys(devices)) if (given[device]?.hide) out.push(`${device === 'base' ? '' : device + '-'}hide`)
  if (b.motion?.preset === 'none') out.push('still')
  return out
}
/** One block. In edit mode it also carries the marks the builder needs. */
export function renderBlock(b, c) {
  if (!registry[b.type] || !draw[b.type]) return c.edit ? html`<section class="unknown" data-block="${b.id}">${b.type}</section>` : ''
  if (b.responsive?.base?.hide && !c.edit) return ''
  const e = field => c.edit ? html` data-edit="${field}"` : ''
  const inner = draw[b.type](b, c, e), cls = names(b), film = b.variant === 'film', known = role[b.type === 'serviceList' && film ? 'serviceFilm' : b.type], anchor = b.props?.anchor
  if (inner === '') return ''
  if (bare.has(b.type)) return cls.length || c.edit ? html`<div class="block ${cls.join(' ')}"${c.edit && html` data-block="${b.id}"`}>${inner}</div>` : inner
  if (known && known !== anchor && !(b.type === 'projectGrid' && b.variant !== 'film')) cls.unshift('b-' + known)
  if (!known || (b.type === 'projectGrid' && b.variant !== 'film')) { if (!['faq', 'articleList'].includes(b.type)) cls.unshift('b-' + b.type.toLowerCase()) }
  return html`<section${anchor && html` id="${anchor}"`}${cls.length ? html` class="${cls.join(' ')}"` : ''}${pinned.has(b.type) && html` data-track="pin"`}${c.edit && html` data-block="${b.id}"`}>
${inner}
</section>`
}
export const renderBlocks = (blocks, c) => html`${(blocks || []).map((b, i) => html`${i ? '\n\n' : ''}${renderBlock(b, c)}`)}`

// ---------------------------------------------------------------- header, footer, theme
export function renderHeader(h, theme, c, other = {}) {
  const logo = theme?.logo || 'miqnaas.'
  return html`<a class="logo" href="${c.home ? '#home' : c.base || './'}" aria-label="${logo} ${c.ui('الرئيسية')}">${theme?.logoDark && c.media(theme.logoDark) ? html`<img src="${c.file(theme.logoDark)}" alt="">` : logo}</a>
<button id="toggle" type="button" aria-expanded="false" aria-controls="menu">${c.ui('القائمة')}</button>
<nav id="menu" aria-label="${c.ui('الرئيسية')}">${(h.links || []).map(x => x.link === 'brief' ? html`<button type="button" data-brief>${c.t(x.label)}</button>` : html`<a href="${c.href(x.link)}">${c.t(x.label)}</a>`)}${h.language !== false && other.href && html`<a class="lang" href="${other.href}" hreflang="${c.rtl ? 'en' : 'ar'}" lang="${c.rtl ? 'en' : 'ar'}">${c.rtl ? 'English' : 'العربية'}</a>`}</nav>
<button id="sound" type="button" aria-pressed="false" aria-label="${c.ui('تشغيل الصوت')}"><i></i><i></i><i></i><i></i></button>
${c.button(h.label, h.link, 'pill', false)}`
}
/** The opening animation. Decoration only: hidden from screen readers, shown by CSS when the page asks for it. */
export const renderOpening = theme => html`<div class="curtain" aria-hidden="true"><i class="back"></i><svg viewBox="-500 -500 1000 1000">${feathers.map((d, i) => html`<path pathLength="1" style="--i:${23 - i}" d="${d}"/>`)}</svg><p>${[...(theme?.logo || 'miqnaas.')].map((x, i) => html`<span style="--i:${i}">${x}</span>`)}</p><b></b></div>`
export function renderFooter(f, theme, c) {
  const logo = theme?.logo || 'miqnaas.', extra = (f.columns?.length || f.social?.length || c.t(f.copyright))
  return html`${f.wing !== false && html`<img class="finale" src="${c.root}wing-cut.webp" alt="" width="1024" height="1024" loading="lazy" decoding="async">
`}<h2 class="reveal">${c.t(f.title)}</h2>
${c.button(f.label, f.link, 'pill big reveal')}
<a href="${c.home ? '#home' : c.base || './'}" class="logo" aria-label="${logo} ${c.ui('العودة للأعلى')}">${[...logo].map(x => html`<span aria-hidden="true">${x}</span>`)}</a>
<div class="links">${(f.links || []).map(x => html`<a href="${c.href(x.link)}">${c.t(x.label)}</a>`)}</div>${extra && html`<div class="foot">${(f.columns || []).map(x => html`<div><b>${c.t(x.title)}</b><p>${c.t(x.text)}</p>${(x.links || []).map(y => html`<a href="${c.href(y.link)}">${c.t(y.label)}</a>`)}</div>`)}${f.social?.length ? html`<div>${f.social.map(x => html`<a href="${c.href(x.link)}" rel="noopener">${x.label}</a>`)}</div>` : ''}${c.t(f.copyright) && html`<p>${c.t(f.copyright)}</p>`}</div>`}`
}
const original = {ember: '#ff582b', rust: '#923516', night: '#090909', paper: '#f8f6f1', stone: '#e9e6df', ink: '#181817', font: 'Alexandria', scale: 100, text: 17, gutter: 5, space: 7, radius: 8, pill: 40}
/** Only checked values become CSS, and only when they differ from the approved design. */
export function themeCss(theme = {}, header = {}) {
  const out = [], loose = header.sticky === false ? 'body>header{position:relative}' : ''
  for (const k of ['ember', 'rust', 'night', 'paper', 'stone', 'ink']) if (/^#[0-9a-f]{6}$/i.test(theme[k] || '') && theme[k].toLowerCase() !== original[k]) out.push(`--${k}:${theme[k]}`)
  const number = (k, css) => { const v = Number(theme[k]); if (theme[k] !== undefined && Number.isFinite(v) && v !== original[k]) out.push(css(v)) }
  number('scale', v => `--scale:${v / 100}`); number('text', v => `--text:${v}px`); number('gutter', v => `--gutter:max(${v}vw,env(safe-area-inset-left),env(safe-area-inset-right))`)
  number('space', v => `--space:${v}vw`); number('radius', v => `--radius:${v}px`); number('pill', v => `--pill:${v}px`)
  if (theme.font === 'Inter') out.push('--font:Inter,Alexandria,Arial,sans-serif')
  return (out.length ? `:root{${out.join(';')}}` : '') + loose
}

// ---------------------------------------------------------------- detail pages
/** Case page, used in the full-screen dialog and as its own page. */
export function renderCase(p, c, next, alone = false) {
  const cover = c.file(p.cover), index = c.list('project').findIndex(x => x.key === p.key)
  const story = [['التحدي', p.challenge], ['الاستراتيجية', p.strategy], ['الحل', p.solution]].filter(([, v]) => c.t(v)), client = p.client && c.find('client', p.client)
  return html`<div class="case-hero">${c.img(p.cover, {eager: true, style: `object-position:${focus(p)}`})}<div><small>${no(Math.max(0, index))} / ${p.concept !== false ? 'CONCEPT' : 'PROJECT'}</small>${alone ? html`<h1>${c.t(p.title)}</h1>` : html`<h2>${c.t(p.title)}</h2>`}</div></div>
<div class="case-body">
${p.scope?.length ? html`<ul class="chips rise">${p.scope.map(x => html`<li>${c.t(x.text)}</li>`)}</ul>` : ''}
<p class="lead rise">${c.t(p.lead)}</p>
<div class="case-text rise"><p>${c.t(p.summary)}</p><p>${c.t(p.body)}</p></div>
${story.length ? html`<div class="story">${story.map(([name, v]) => html`<div class="rise"><h3>${c.ui(name)}</h3><p>${c.t(v)}</p></div>`)}</div>` : ''}
${p.results?.length ? html`<dl class="figures">${p.results.map(x => html`<div class="rise"><dt>${c.t(x.label)}</dt><dd>${x.value}</dd></div>`)}</dl>` : ''}
${p.crops?.length ? html`<div class="crops">${p.crops.map(x => html`<figure class="rise"><div role="img" aria-label="${c.t(x.label)}" style="background-image:url(&quot;${cover}&quot;);background-position:${Number(x.x) || 0}% ${Number(x.y) || 0}%"></div><figcaption>${c.t(x.label)}</figcaption></figure>`)}</div>` : ''}
${p.gallery?.length ? html`<div class="gallery">${p.gallery.map(x => html`<figure class="rise">${c.img(x.image)}${c.t(x.caption) && html`<figcaption>${c.t(x.caption)}</figcaption>`}</figure>`)}</div>` : ''}
${p.video ? html`<video controls playsinline preload="none" src="${c.file(p.video)}"></video>` : ''}
${p.colours?.length ? html`<ul class="swatches rise" aria-label="${c.ui('ألوان المشروع')}">${p.colours.filter(x => /^#[0-9a-f]{6}$/i.test(x.hex)).map(x => html`<li style="background:${x.hex}"><span>${x.hex}</span></li>`)}</ul>` : ''}
${p.concept !== false ? html`<p class="fine rise">${c.ui('نموذج تصوّري من تصميم مقناص.')}</p>` : client ? html`<p class="fine rise">${c.t(client.title)}</p>` : ''}
<div class="case-end rise"><button type="button" class="pill" data-similar="${Number(p.goal) || 0}">${c.ui('ابدأ مشروعًا مشابهًا')} <i aria-hidden="true">${c.arrow}</i></button>${next && next.key !== p.key ? html`<a class="next" href="${c.url('project', next)}" data-next="${next.key}"><span>${c.ui('المشروع التالي')}</span>${c.t(next.title)}</a>` : ''}</div>
</div>`
}
/** The <main> of any public page. */
export function renderMain(kind, item, c) {
  if (kind === 'page') return renderBlocks(item.blocks, c)
  if (kind === 'project') { const all = c.list('project'), i = all.findIndex(x => x.key === item.key); return html`<div class="case-page">${renderCase(item, c, all[(i + 1) % (all.length || 1)], true)}</div>` }
  const near = kind === 'service' && item.category ? c.list('service').filter(s => s.category === item.category && s.key !== item.key).slice(0, 3) : []
  return html`<article class="reading"><h1>${c.t(item.title)}</h1><p class="lead">${c.t(item.summary)}</p>${item.image && c.img(item.image, {eager: true})}<div class="prose">${rich(c.t(item.body), c, html`h2`)}</div>${item.points?.length ? html`<ul class="chips">${item.points.map(x => html`<li>${c.t(x.text)}</li>`)}</ul>` : ''}${c.button({ar: 'ابدأ مشروعك', en: 'Start a project'}, 'brief', 'pill big')}</article>${kind === 'service' && near.length ? html`<section class="b-servicelist"><h2 class="group reveal">${c.ui('خدمات مرتبطة')}</h2><div class="cards three">${near.map(s => serviceCard(s, c))}</div></section>` : ''}`
}
/** Title, description and sharing data of a page. */
export function meta(kind, item, c) {
  const s = item.seo || {}, title = c.t(s.title) || c.t(item.title), description = c.t(s.description) || c.t(item.summary)
  return {title, description, ogTitle: c.t(s.ogTitle) || title, ogDescription: c.t(s.ogDescription) || description, image: s.image || item.cover || item.image || null, canonical: /^https:\/\//.test(s.canonical || '') ? s.canonical : '', noindex: Boolean(s.noindex) || ['service', 'article'].includes(kind) && !c.t(item.body)}      // no page of its own worth indexing yet
}
/** Rows of published_content (or the bundled seed) as the site the renderer expects. */
export function siteFrom(rows) {
  const site = {items: {}, media: {}, theme: {}, header: {links: []}, footer: {links: []}, times: {}, stamp: ''}
  for (const r of [...rows].sort((a, b) => a.sort - b.sort)) {
    const {media, ...doc} = r.data
    Object.assign(site.media, media)
    if (r.kind === 'global') site[r.key] = doc
    else (site.items[r.kind] ||= []).push({...doc, id: r.item_id, key: r.key, rank: r.featured_rank})
    site.times[r.item_id] = r.published_at
    if (r.published_at > site.stamp) site.stamp = r.published_at
  }
  site.stamp += '/' + rows.length
  return site
}
