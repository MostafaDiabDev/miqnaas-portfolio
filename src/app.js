import {casePage, cases} from './case.js'
import {t} from './i18n.js'
import {motion} from './motion.js'

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches

const projects = $$('.case').map(c => ({title: c.querySelector('h3').textContent, text: c.querySelector('p').textContent, image: c.querySelector('img').getAttribute('src')}))
const goals = $$('.options button').map(b => ({name: b.textContent, plan: b.dataset.plan, image: b.dataset.image}))

// --- menu ---
const toggle = $('#toggle'), nav = $('#menu')
function menu(open) { nav.classList.toggle('open', open); toggle.setAttribute('aria-expanded', open) }
toggle.onclick = () => menu(!nav.classList.contains('open'))
nav.onclick = e => { if (e.target.closest('a')) menu(false) }
addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { menu(false); toggle.focus() } })
addEventListener('pointerdown', e => { if (!e.target.closest('header')) menu(false) }, {passive: true})

// --- dialog ---
const modal = $('dialog'), article = modal.querySelector('article')
function show(html, wide = false) {
  modal.classList.toggle('wide', wide)
  article.innerHTML = html
  article.querySelector('h2').id = 'dialog-title'
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
modal.querySelector('.close').onclick = () => modal.close()
modal.onclick = e => { if (e.target === modal) modal.close() }

let enliven = null, settle = null           // the live canvas of the open case page
modal.addEventListener('close', () => { settle?.(); settle = null })
function openProject(i) {
  settle?.()
  const next = (i + 1) % projects.length
  show(casePage(projects[i], i, projects[next]), true)
  settle = enliven?.(article.querySelector('.case-hero img'), i, article.querySelector('.case-hero')) ?? null
  article.querySelector('[data-next]').onclick = () => { openProject(next); modal.querySelector('.close').focus() }
  article.querySelector('[data-similar]').onclick = () => {
    modal.close(); choose(cases[i].goal)
    $('#finder').scrollIntoView({behavior: reduced ? 'auto' : 'smooth'})
  }
}
$$('[data-project]').forEach((b, i) => { b.onclick = () => openProject(i) })

// --- project finder ---
let selected = 0
const options = $$('.options button'), match = $('#match')
function choose(i) {
  selected = i
  options.forEach((x, j) => x.setAttribute('aria-pressed', i === j))
  match.querySelector('img').src = goals[i].image
  match.querySelector('.plan').textContent = goals[i].plan
  if (!reduced) match.animate([{opacity: .2, transform: 'translateY(12px)'}, {opacity: 1, transform: 'none'}], {duration: 500, easing: 'cubic-bezier(.2,.7,.2,1)'})
}
options.forEach((b, i) => { b.onclick = () => choose(i) })

let sound = null                            // the running soundtrack, once someone turns it on
const cue = name => sound?.cue(name)
async function openBrief() {
  const {brief} = await import('./brief.js')
  show('<h2></h2>', true)
  brief(article, {goals, chosen: selected, cue, close: () => modal.close()})
}

$$('[data-brief]').forEach(b => { b.onclick = openBrief })

// --- sound: off until asked for, one tap to mute, remembered on this device ---
const speaker = $('#sound')
const remember = on => { try { localStorage.setItem('miqnaas-sound', on ? 'on' : 'off') } catch {} }
const wanted = () => { try { return localStorage.getItem('miqnaas-sound') === 'on' } catch { return false } }
let playing = false
const hush = () => { speaker.hidden = true; playing = false; sound?.stop() }     // switched off in the dashboard
async function setSound(on) {
  playing = on
  speaker.setAttribute('aria-pressed', on); speaker.setAttribute('aria-label', t(on ? 'إيقاف الصوت' : 'تشغيل الصوت'))
  if (!on) return sound?.stop()
  if (!sound) {
    const [{studio}, {settings, trackUrl}] = await Promise.all([import('./sound.js'), import('./settings.js')])
    const s = await settings()
    if (!s.sound_enabled) return hush()
    sound ||= studio({theme: s.sound_theme, volume: s.sound_volume, track: trackUrl(s.sound_track)})
  }
  if (playing) sound.start()
}
if (!window.AudioContext) speaker.hidden = true
speaker.onclick = () => { const on = !playing; remember(on); setSound(on) }
document.addEventListener('scene', e => cue(e.detail))
document.addEventListener('visibilitychange', () => { if (sound && playing) document.hidden ? sound.stop() : sound.start() })
// Browsers only allow sound after a tap or key, so a returning listener hears it from the first one.
if (wanted()) {
  const resume = e => {
    removeEventListener('pointerup', resume, true); removeEventListener('keydown', resume, true)
    if (!e.target.closest?.('#sound')) setSound(true)
  }
  addEventListener('pointerup', resume, true); addEventListener('keydown', resume, true)
}
(window.requestIdleCallback || setTimeout)(async () => {
  const s = await (await import('./settings.js')).settings()
  if (!s.sound_enabled) hush()
}, {timeout: 2000})


// --- reveals: one easing, one distance, a short stagger between siblings ---
if (!reduced) {
  const seen = new IntersectionObserver(entries => {
    entries.filter(e => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--d', i * 70 + 'ms'); e.target.classList.add('in'); seen.unobserve(e.target)
    })
  }, {rootMargin: '0px 0px -8% 0px'})
  $$('.reveal').forEach(n => seen.observe(n))
  motion({openProject})
  if (window.WebGL2RenderingContext) import('./depth.js').then(m => {
    enliven = m.enliven
    $$('.case').forEach((c, i) => enliven(c.querySelector('img'), i, c.querySelector('.stick')))
  }).catch(() => {})
  import('./cinema.js').then(m => m.cinema({projects, openProject})).catch(e => {
    document.documentElement.classList.add('static')   // plain hero, no scroll track
    console.warn('Miqnaas: static hero', e)
  })
}
