// One scroll engine for the whole page. Every [data-track] element gets --p, 0 to 1:
//   pin   while its .stick child is held on screen
//   pass  while it crosses the viewport (or until the page ends)
// CSS turns --p into movement, so only transforms, opacity and clip-paths change.
const {min, max, abs, exp} = Math

const cues = [['.case', [[.3, 'scene']]], ['.idea', [[.12, 'scene']]], [':is(#impact,.b-impact)', [[.12, 'flood'], [.55, 'step'], [.86, 'step']]], [':is(#process,.b-process)', [[.05, 'step'], [.36, 'step'], [.66, 'step'], [.94, 'step']]], ['footer', [[.6, 'finale']]]]
const cuesFor = el => cues.find(([s]) => el.matches(s))?.[1] || []

export function motion({openProject, hover = true}) {
  const root = document.documentElement, header = document.querySelector('header')
  const tracks = [...document.querySelectorAll('[data-track]')].map(el => ({el, pin: el.dataset.track === 'pin', p: -1, goal: 0, near: false, cues: cuesFor(el)}))
  let frame = 0, previous = 0, page = 1

  for (const text of document.querySelectorAll('[data-words]')) {
    const words = text.textContent.trim().split(/\s+/)
    text.style.setProperty('--n', words.length)
    text.replaceChildren(...words.flatMap((word, i) => {
      const span = document.createElement('span')
      span.textContent = word
      span.style.setProperty('--i', i)
      return i ? [' ', span] : [span]
    }))
  }

  function measure() {
    const bar = getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0
    root.style.setProperty('--bar', bar + 'px')
    page = max(1, root.scrollHeight - innerHeight)
    for (const t of tracks) {
      const box = t.el.getBoundingClientRect(), top = box.top + scrollY
      if (t.pin) { t.from = top - bar; t.span = max(1, box.height - t.el.querySelector('.stick').offsetHeight) }
      else { t.from = top - innerHeight; t.span = max(1, min(box.height + innerHeight, page - t.from)) }
      t.start = top - innerHeight; t.end = top + box.height
    }
    schedule()
  }
  const schedule = () => { if (!frame && !document.hidden) frame = requestAnimationFrame(render) }
  function render(now) {
    frame = 0
    const dt = previous ? min(100, now - previous) : 16, speed = 1 - exp(-dt / 90), y = scrollY
    previous = now
    let moving = false
    header.style.setProperty('--page', min(1, y / page).toFixed(4))
    for (const t of tracks) {
      const near = y > t.start - 200 && y < t.end + 200
      const goal = max(0, min(1, (y - t.from) / t.span))
      if (near !== t.near) { t.near = near; t.el.classList.toggle('near', near) }
      // Far away there is nothing to see: settle at once instead of animating.
      let p = !near || t.p < 0 ? goal : t.p + (goal - t.p) * speed
      if (abs(goal - p) < .0005) p = goal; else moving = true
      if (p !== t.p) {
        // Tell the soundtrack when a scene begins, in either direction.
        for (const [at, name] of t.cues) if (t.p >= 0 && near && (t.p < at) !== (p < at)) document.dispatchEvent(new CustomEvent('scene', {detail: name}))
         t.p = p; t.el.style.setProperty('--p', p.toFixed(4)) }
    }
    if (moving) schedule(); else previous = 0
  }
  let queued = 0
  const queue = () => { queued ||= requestAnimationFrame(() => { queued = 0; measure() }) }
  measure()
  new ResizeObserver(queue).observe(document.body)
  addEventListener('resize', queue, {passive: true})
  addEventListener('scroll', schedule, {passive: true})
  document.addEventListener('visibilitychange', () => { previous = 0; schedule() })

  if (hover && matchMedia('(hover:hover) and (pointer:fine)').matches) pointer(openProject)
}

// Desktop only: a "view" disc over the projects and an image that follows the services list.
function pointer(openProject) {
  const disc = document.querySelector('.disc'), peek = document.querySelector('.peek')
  const spots = [follow(disc, 70), follow(peek, 130)]
  function follow(el, ease) {
    let x = 0, y = 0, tx = 0, ty = 0, on = false, frame = 0, last = 0
    const step = now => {
      const k = 1 - exp(-min(100, now - last || 16) / ease)
      last = now; x += (tx - x) * k; y += (ty - y) * k
      el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
      frame = on || abs(tx - x) + abs(ty - y) > .5 ? requestAnimationFrame(step) : 0
    }
    return {
      move(e) { tx = e.clientX; ty = e.clientY; if (!on) { x = tx; y = ty; on = true; el.classList.add('on') } if (!frame) { last = 0; frame = requestAnimationFrame(step) } },
      off() { on = false; el.classList.remove('on') },
    }
  }
  document.querySelectorAll('.case').forEach(el => {
    const stage = el.querySelector('.stick')
    stage.addEventListener('pointermove', e => { if (e.target.closest('button, a')) spots[0].off(); else spots[0].move(e) }, {passive: true})
    stage.addEventListener('pointerleave', () => spots[0].off())
    stage.addEventListener('click', e => { if (!e.target.closest('button, a')) { spots[0].off(); if (el.dataset.href) location.href = el.dataset.href; else openProject(el.dataset.key) } })
  })
  const rows = [...document.querySelectorAll('details[data-peek]')], images = rows.map(el => Object.assign(new Image(), {alt: '', src: el.dataset.peek}))
  peek.replaceChildren(...images)
  rows.forEach((el, i) => {
    el.addEventListener('pointermove', e => { images.forEach((x, j) => x.classList.toggle('on', i === j)); spots[1].move(e) }, {passive: true})
    el.addEventListener('pointerleave', () => spots[1].off())
  })
  addEventListener('scroll', () => spots.forEach(s => s.off()), {passive: true})
}
