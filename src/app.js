import {published, storageRoot} from './cms.js'
import {lang, t} from './i18n.js'
import {motion} from './motion.js'
import {opening} from './opening.js'
import {settings, trackUrl} from './settings.js'
import {readForm, readMotion} from './studio/config.js'
import {context, featured, meta, renderCase, renderFooter, renderHeader, renderMain, themeCss} from './studio/render.js'

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const page = document.documentElement, reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
const root = page.dataset.root || '', baked = JSON.parse($('#site-data').textContent)
// An invitation or password link from Supabase may lead to the homepage. It belongs to the studio, on this same site.
if (/[#&]access_token=/.test(location.hash) && /[#&]type=(invite|recovery)/.test(location.hash)) location.replace((root || './') + 'admin/' + location.hash)
let site = baked, route = page.dataset.kind ? {kind: page.dataset.kind, key: page.dataset.key} : null
// The server has just read them; a static copy has to ask.
const choices = () => baked.server && baked.settings ? Promise.resolve(baked.settings) : settings()
const view = () => context(site, {locale: lang, root, home: route?.key === 'home' && route.kind === 'page', storage: storageRoot, delivery: baked.delivery, blobs: site.blobs})

// ---------------------------------------------------------------- newer content
const sections = {projects: 'project', services: 'service', insights: 'article'}
/** 404.html: a page published after the last build is found by its address. */
function find(from) {
  const here = decodeURIComponent(location.pathname).slice(new URL(root || './', location.href).pathname.length).split('/').filter(x => x && x !== 'en' && x !== 'index.html')
  const kind = here.length === 2 ? sections[here[0]] : 'page', slug = here.at(-1)
  const item = slug && from.items[kind]?.find(x => x.slug?.[lang] === slug || x.slug?.ar === slug || x.slug?.en === slug)
  return item ? {kind, key: item.key} : null
}
function show404() { $('main').innerHTML = `<article class="reading"><h1>${t('الصفحة غير موجودة')}</h1><a class="pill" href="${root || './'}">${t('العودة للموقع')}</a></article>` }
function swap(newer) {
  const before = site, was = route
  site = newer; route ||= find(newer)
  const item = route && site.items[route.kind]?.find(x => x.key === route.key)
  if (!item) { site = before; route = was; show404(); return }                      // never published, or taken off the site since this copy was made
  const c = view(), m = meta(route.kind, item, c), css = themeCss(site.theme, site.header)
  const other = context(site, {locale: lang === 'en' ? 'ar' : 'en', root}).url(route.kind, item)
  $('header').innerHTML = renderHeader(site.header, site.theme, c, {href: other}); $('footer').innerHTML = renderFooter(site.footer, site.theme, c)
  $('main').innerHTML = renderMain(route.kind, item, c)
  $('#theme').textContent = css
  if (m.title) document.title = m.title
  $('.skip').textContent = t('تخطَّ إلى المحتوى'); $('.close').firstChild.data = t('إغلاق') + ' '; $('.disc').textContent = t('شاهد')     // 404.html starts in Arabic
}

// ---------------------------------------------------------------- dialog
const modal = $('dialog'), article = modal.querySelector('article')
let settle = null, enliven = null, sound = null, quality = 'auto', form = readForm()           // settle: stops the live canvas of the open case page
const cue = name => sound?.cue(name)
function show(content, wide = false) {
  modal.classList.toggle('wide', wide)
  article.innerHTML = content
  const title = article.querySelector('h2'); if (title) title.id = 'dialog-title'
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
modal.querySelector('.close').onclick = () => modal.close()
modal.onclick = e => { if (e.target === modal) modal.close() }
modal.addEventListener('close', () => { settle?.(); settle = null })

const scene = (p, img, area) => p.depth?.map && enliven && img ? enliven(img, {map: view().file(p.depth.map), scene: p.depth.scene, area, quality}) : null
function openProject(key) {
  const c = view(), all = c.list('project'), i = all.findIndex(p => p.key === key)
  if (i < 0) return
  settle?.()
  show(renderCase(all[i], c, all[(i + 1) % all.length]), true)
  settle = scene(all[i], article.querySelector('.case-hero img'), article.querySelector('.case-hero'))
}

// ---------------------------------------------------------------- brief and finder
let selected = 0
function choose(i) {
  selected = i
  const options = $$('.options button'), match = $('#match'), button = options[i]
  if (!button || !match) return
  options.forEach((x, j) => x.setAttribute('aria-pressed', i === j))
  match.querySelector('img').src = button.dataset.image
  match.querySelector('.plan').textContent = button.dataset.plan
  if (!reduced) match.animate([{opacity: .2, transform: 'translateY(12px)'}, {opacity: 1, transform: 'none'}], {duration: 500, easing: 'cubic-bezier(.2,.7,.2,1)'})
}
async function openBrief() {
  const {brief} = await import('./brief.js')
  show('<h2></h2>', true)
  brief(article, {form, preview: Boolean(page.dataset.preview), chosen: selected, cue, close: () => modal.close()})
}
// One listener for everything the renderer may draw, now or later.
document.addEventListener('click', e => {
  const on = s => e.target.closest(s)
  if (on('[data-brief]')) return openBrief()
  const option = on('.options button'); if (option) return choose($$('.options button').indexOf(option))
  const similar = on('[data-similar]')
  if (similar) {
    choose(Number(similar.dataset.similar)); selected = Number(similar.dataset.similar)
    if (!$('.options')) return openBrief()
    modal.close(); $('.options').closest('section').scrollIntoView({behavior: reduced ? 'auto' : 'smooth'}); return
  }
  const link = on('[data-project],[data-next]')
  if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    if (link.dataset.next && !modal.open) return                                    // on its own page the link is a normal link
    e.preventDefault(); openProject(link.dataset.next || link.dataset.project)
    if (link.dataset.next) modal.querySelector('.close').focus()
  }
})
document.addEventListener('input', e => { if (e.target.matches('.compare input')) e.target.parentElement.style.setProperty('--at', e.target.value + '%') })

// ---------------------------------------------------------------- start
function menu() {
  const toggle = $('#toggle'), nav = $('#menu'), open = on => { nav.classList.toggle('open', on); toggle.setAttribute('aria-expanded', on) }
  toggle.onclick = () => open(!nav.classList.contains('open'))
  nav.onclick = e => { if (e.target.closest('a')) open(false) }
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { open(false); toggle.focus() } })
  addEventListener('pointerdown', e => { if (!e.target.closest('header')) open(false) }, {passive: true})
}
function speaker(s) {
  // Off until asked for, one tap to mute, remembered on this device.
  const button = $('#sound'), key = 'miqnaas-sound'
  const remember = on => { try { localStorage.setItem(key, on ? 'on' : 'off') } catch {} }
  const wanted = () => { try { return localStorage.getItem(key) === 'on' } catch { return false } }
  let playing = false
  const hush = () => { button.hidden = true; playing = false; sound?.stop() }                     // switched off in the dashboard
  async function set(on) {
    playing = on
    button.setAttribute('aria-pressed', on); button.setAttribute('aria-label', t(on ? 'إيقاف الصوت' : 'تشغيل الصوت'))
    if (!on) return sound?.stop()
    if (!sound) {
      const [{studio}, now] = await Promise.all([import('./sound.js'), choices()])
      if (!now.sound_enabled) return hush()
      sound ||= studio({theme: now.sound_theme, volume: now.sound_volume, track: trackUrl(now.sound_track)})
    }
    if (playing) sound.start()
  }
  if (!window.AudioContext || s && !s.sound_enabled) return hush()
  choices().then(now => { if (!now.sound_enabled) hush() })
  button.onclick = () => { const on = !playing; remember(on); set(on) }
  document.addEventListener('scene', e => cue(e.detail))
  document.addEventListener('visibilitychange', () => { if (sound && playing) document.hidden ? sound.stop() : sound.start() })
  // Browsers only allow sound after a tap or key, so a returning listener hears it from the first one.
  if (wanted()) {
    const resume = e => {
      removeEventListener('pointerup', resume, true); removeEventListener('keydown', resume, true)
      if (!e.target.closest?.('#sound')) set(true)
    }
    addEventListener('pointerup', resume, true); addEventListener('keydown', resume, true)
  }
}
/** The wing lands on three tiles: the featured projects, topped up from the rest when there are fewer. Until there are any: the services. */
function tiles() {
  const c = view(), small = matchMedia('(max-width:900px)').matches, all = c.list('project')
  const list = [...new Set([...featured(site), ...all])].filter(p => c.media(p.cover))
  if (!list.length) {
    const film = (site.items.page?.find(p => p.key === 'home')?.blocks || []).find(b => b.type === 'serviceList' && b.variant === 'film'), offers = c.pick('service', film?.props?.items).filter(s => c.media(s.image))
    if (!offers.length) throw Error('Nothing to land on')
    return [0, 1, 2].map(i => offers[i % offers.length]).map(s => ({title: c.t(s.title), image: c.file(s.image, small), open: () => { location.href = c.url('service', s) }}))
  }
  return [0, 1, 2].map(i => list[i % list.length]).map(p => ({key: p.key, title: c.t(p.title), image: c.file(p.cover, small)}))
}
function start(s) {
  const m = readMotion(s?.motion)
  form = readForm(s?.form, s?.budgets); quality = m.quality
  if (!m.enabled) page.classList.remove('motion')
  if (!m.hover) page.classList.add('no-hover')
  if (m.intensity === 'calm') page.classList.add('calm')
  if (m.reveal !== 800) page.style.setProperty('--slow', m.reveal + 'ms')
  menu(); speaker(s)
  const moving = !reduced && m.enabled
  setTimeout(() => opening(moving && m.opening && Boolean(s)))                      // after the choice of a still page just below
  if (!moving || !$('.sequence') || !m.wing) page.classList.add('static')
  if (!moving) { page.classList.remove('js'); return }
  // Reveals: one easing, one distance, a short stagger between siblings.
  const seen = new IntersectionObserver(entries => {
    entries.filter(e => e.isIntersecting).forEach((e, i) => { e.target.style.setProperty('--d', i * 70 + 'ms'); e.target.classList.add('in'); seen.unobserve(e.target) })
  }, {rootMargin: '0px 0px -8% 0px'})
  $$('.reveal').forEach(n => seen.observe(n))
  motion({openProject, hover: m.hover})
  if (window.WebGL2RenderingContext && m.scenes) import('./depth.js').then(x => {
    enliven = x.enliven
    for (const el of $$('.case')) { const p = el.dataset.service ? site.items.service?.find(y => y.key === el.dataset.service) : site.items.project?.find(y => y.key === el.dataset.key); if (p) scene(p, el.querySelector('img'), el.querySelector('.stick')) }
    if (route?.kind === 'project') { const p = site.items.project.find(y => y.key === route.key); if (p) scene(p, $('.case-hero img'), $('.case-hero')) }
  }).catch(() => {})
  if ($('.sequence') && m.wing) Promise.resolve().then(async () => (await import('./cinema.js')).cinema({tiles: tiles(), openProject, quality})).catch(e => {
    page.classList.add('static')                                                    // plain hero, no scroll track
    console.warn('Miqnaas: static hero', e)
  })
}
if (baked.server && !page.dataset.preview) import('./vitals.js').then(x => x.vitals(), () => {})
// Give newer content a short head start before anything moves; after that the baked page stands.
if (!reduced && $('.sequence') && baked.settings?.motion?.wing !== false) import('./cinema.js').catch(() => {})      // fetched while we ask
const late = ms => new Promise(r => setTimeout(r, ms, null))
// The studio's preview page brings its own content and must not be replaced by the public one.
Promise.all([page.dataset.preview || baked.server ? null : Promise.race([published({stamp: route ? baked.stamp : ''}), late(route ? 1500 : 6000)]), Promise.race([choices(), late(1500)])]).then(([newer, s]) => {
  try { if (newer && newer.stamp !== baked.stamp) swap(newer); else if (!route && !page.dataset.missing) { route = find(baked); if (route) swap(baked); else show404() } } catch (e) { console.warn('Miqnaas: kept the built page', e) }
  start(s || baked.settings)
})
