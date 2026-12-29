// Scroll-driven sequence: wing -> flight -> the three project tiles.
import {start} from './titan.js'

const {min, max, abs, exp} = Math
const ease = (a, b, t) => { const f = max(0, min(1, (t - a) / (b - a))); return f * f * (3 - 2 * f) }
const near = (value, goal, speed, snap) => { const next = value + speed * (goal - value); return abs(next - goal) < snap ? goal : next }

/** tiles: exactly three {key, title, image} or {title, image, open}. Projects are found by key, so order and content can change freely. */
export function cinema({tiles: landing, openProject, quality: wanted = 'auto'}) {
  const hero = document.querySelector('.hero'), stage = hero.querySelector('#stage'), copy = hero.querySelector('.copy')
  const poster = stage.querySelector('.wing-poster')
  const small = matchMedia('(max-width:900px)').matches
  const wrap = document.querySelector('.sequence'), screen = wrap.firstElementChild, gallery = screen.querySelector('.montage')
  const order = [2, 0, 1]
  for (const i of order) {
    const button = document.createElement('button')
    button.type = 'button'
    const image = Object.assign(new Image(), {alt: '', decoding: 'async', src: landing[i].image}), title = document.createElement('span')
    title.dir = 'auto'; title.textContent = landing[i].title
    button.append(image, title)
    button.onclick = () => landing[i].open ? landing[i].open() : openProject(landing[i].key)
    gallery.append(button)
  }

  let W, H, S, cx, cy, range, topY, tiles = [], measured = ''
  let frame = 0, previous = 0, visible = true, gpu = null, gpuError = ''
  let px = 0, py = 0, yaw = 0, pitch = 0, progress = 0, goal = 0, time = 0, breath = 0
  const marks = [.06, .13, .2, .27, .34, .42, .5, .58, .66, .95]
  let rung = -1, arrived = 0, flourish = 0, sweep = 0
  let quality = wanted === 'light' ? .6 : 1, slow = 0, counted = 0, still = false
  let lastExit = -1, lastShow = -1, resting = false

  const schedule = () => { if (!frame && !document.hidden && visible) frame = requestAnimationFrame(render) }
  const stop = () => { cancelAnimationFrame(frame); frame = 0; previous = 0 }
  function scroll() {
    // The last tenth of the track is a rest, so the finished tiles can be read and tapped.
    const next = range > 0 ? max(0, min(1, (scrollY - topY) / (range * .9))) : 0
    if (next !== goal) { goal = next; resting = false; schedule() }
  }
  function resize() {
    const header = document.querySelector('header'), bar = getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0
    wrap.style.setProperty('--bar', bar + 'px')
    W = screen.clientWidth; H = screen.clientHeight; S = min(stage.offsetWidth, stage.offsetHeight, H)
    cx = stage.offsetLeft + stage.offsetWidth / 2; cy = stage.offsetTop + stage.offsetHeight / 2
    range = wrap.offsetHeight - H; topY = wrap.getBoundingClientRect().top + scrollY - bar
    const next = Array.from(gallery.children, b => ({x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight}))
    const key = [W, H, S, cx, cy, range, ...next.flatMap(t => [t.x, t.y, t.w, t.h])].join()
    if (key !== measured) { measured = key; tiles = next; lastExit = lastShow = -1 }
    scroll(); schedule()
  }

  // "auto": sharpness steps down only when frames are measurably late, then stays put.
  // "high" and "light" are the owner's explicit choice and never change by themselves.
  function watch(dt) {
    if (dt > 1000 || still || wanted !== 'auto') return
    counted++; if (dt > 21) slow++
    if (counted < 90) return
    if (slow > 45) { if (quality > .6) quality -= .2; else still = true }
    counted = slow = 0
  }

  function render(now) {
    frame = 0
    const elapsed = previous ? now - previous : 16, dt = min(100, elapsed)
    // Only breathing: 60 pictures a second are enough, also on a 120 Hz screen. Anything that answers to a hand or a scroll runs at full rate.
    if (elapsed < 12 && resting) return schedule()
    if (previous && gpu) watch(elapsed)
    previous = now
    progress = near(progress, goal, 1 - exp(-dt / 85), .0004)
    const drift = 1 - exp(-dt / 170)
    yaw = near(yaw, px, drift, .001); pitch = near(pitch, py, drift, .001)
    const p = progress, idle = gpu && !still && p < .6
    breath = near(breath, idle ? 1 : 0, 1 - exp(-dt / 700), .002)
    time += dt / 1000

    // The greeting sweep of light waits until the opening has handed over to this wing.
    if (gpu && arrived >= 0 && !document.documentElement.classList.contains('curtain-on')) {
      arrived += dt / 2600
      const s = min(1, arrived)
      flourish = Math.sin(Math.PI * ease(0, 1, s)) * (1 - ease(0, .12, p)); sweep = (2.4 * s - 1.2) * flourish
      if (s === 1) { arrived = -1; flourish = sweep = 0 }
    }

    // Sound cues: a feather rings each time the flight passes one of these points.
    const passed = marks.filter(m => p >= m).length
    if (passed !== rung) { if (rung >= 0) document.dispatchEvent(new CustomEvent('scene', {detail: passed === marks.length ? 'scene' : 'feather'})); rung = passed }

    let show = gpu ? ease(.93, .985, p) : ease(.3, .88, p)
    if (gpu) {
      try { if (!gpu({W, H, S, cx, cy, tiles, p, yaw, pitch, show, time, breath, quality, flourish, sweep})) { gpu = null; gpuError = 'context lost' } }
      catch (e) { screen.querySelector('canvas')?.remove(); gpu = null; gpuError = String(e.message || e) }
      if (!gpu) show = ease(.3, .88, p)
    }
    const veil = String(gpu ? 0 : 1 - show)
    if (poster.style.opacity !== veil) poster.style.opacity = veil
    if (!gpu) poster.style.transform = `translate3d(${-yaw * 8}px,${-pitch * 8}px,0) scale(${1 + .035 * show})`

    const exit = ease(.01, .3, p)
    if (exit !== lastExit) { copy.style.opacity = 1 - exit; copy.style.transform = `translate3d(0,${-exit * H * .13}px,0)`; lastExit = exit }
    if (copy.inert !== p > .3) copy.inert = p > .3
    if (show !== lastShow) { gallery.style.opacity = show; gallery.style.setProperty('--show', show); lastShow = show }
    const closed = show < .9
    if (gallery.inert !== closed) gallery.inert = closed

    const moving = progress !== goal || yaw !== px || pitch !== py || (gpu && arrived >= 0)
    resting = !moving && breath === 1
    if (moving || idle || breath > 0) schedule(); else previous = 0
  }

  screen.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return
    const b = stage.getBoundingClientRect()
    px = max(-.8, min(.8, (e.clientX - b.left) / b.width - .5)); py = max(-.6, min(.6, (e.clientY - b.top) / b.height - .5)); resting = false; schedule()
  }, {passive: true})
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return
    const b = stage.getBoundingClientRect()
    px = (e.clientX - b.left) / b.width - .5; py = (e.clientY - b.top) / b.height - .5; resting = false; schedule()
  }, {passive: true})
  const rest = () => { px = py = 0; resting = false; schedule() }
  screen.addEventListener('pointerleave', rest); stage.addEventListener('pointercancel', rest)
  stage.addEventListener('pointerup', e => { if (e.pointerType === 'touch') rest() })

  let resizing = 0
  const queue = () => { resizing ||= requestAnimationFrame(() => { resizing = 0; resize() }) }
  resize(); progress = goal
  document.fonts.ready.then(queue)
  addEventListener('resize', queue, {passive: true})
  new ResizeObserver(queue).observe(screen)
  addEventListener('scroll', scroll, {passive: true})
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { scroll(); schedule() } else stop() }).observe(screen)
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else { queue(); schedule() } })

  start({screen, metal: poster, art: order.map(i => landing[i].image), small, refresh: schedule})
    .then(draw => { gpu = draw }, e => { gpuError = String(e.message || e) })
    .finally(() => { screen.dataset.renderer = gpu ? 'webgl2' : 'poster: ' + gpuError; schedule() })

  if (new URLSearchParams(location.search).has('performance')) benchmark()

  // Opt-in, local only (?performance): scrolls the sequence and reports real frame times.
  function benchmark() {
    const panel = document.createElement('aside')
    panel.className = 'bench'
    panel.innerHTML = '<button type="button">Run 4s motion benchmark</button><pre>Waiting for test</pre>'
    document.body.append(panel)
    const [button, report] = panel.children
    button.onclick = () => {
      if (!gpu && !gpuError) { report.textContent = 'Renderer loading, try again shortly'; return }
      button.disabled = true; report.textContent = 'Measuring active scroll...'
      let first = 0, last = 0, triangles = 0
      const times = []
      const step = now => {
        if (!first) first = last = now; else { times.push(now - last); last = now }
        const phase = min(1, (now - first) / 4000), canvas = screen.querySelector('canvas')
        scrollTo({top: topY + range * (phase < .5 ? phase * 2 : (1 - phase) * 2), behavior: 'instant'})
        triangles = max(triangles, Number(canvas?.dataset.triangles) || 0)
        if (phase < 1) return requestAnimationFrame(step)
        const sorted = times.toSorted((a, b) => a - b), mean = times.reduce((a, b) => a + b, 0) / times.length
        report.textContent = `${gpu ? 'WebGL2' : 'Poster fallback: ' + gpuError}\nMean ${(1000 / mean).toFixed(1)} FPS | p95 ${sorted[Math.floor(sorted.length * .95)].toFixed(1)} ms\nFrames > 20ms: ${times.filter(t => t > 20).length}/${times.length}\nTriangles: ${triangles} | Draw calls: ${canvas?.dataset.drawCalls || 'n/a'} | Quality: ${quality.toFixed(1)}\n${W} x ${H} CSS px`
        button.disabled = false
      }
      requestAnimationFrame(step)
    }
  }
}
