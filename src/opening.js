// The opening: the wing draws itself feather by feather while the page loads, then glides to its place and becomes
// the real one. Once per visit. It never holds anyone up: the first tap, key or scroll ends it. That tap does not
// reach the page, so nobody presses a link they could not see.
const wait = ms => new Promise(r => setTimeout(r, ms)), root = document.documentElement

export function opening(wanted) {
  const curtain = document.querySelector('.curtain'), end = () => { curtain?.remove(); root.classList.remove('curtain-on') }
  if (!curtain || !wanted || !root.classList.contains('curtain-on')) return end()
  const screen = document.querySelector('.screen'), lines = curtain.querySelector('svg')
  // Ready when the 3D wing is on the page, or when it will not come.
  const ready = !screen || root.classList.contains('static') ? wait(0) : new Promise(done => { const look = () => screen.dataset.renderer && done(); new MutationObserver(look).observe(screen, {attributes: true}); look() })
  let hurry; const skipped = new Promise(r => { hurry = r }), touches = ['pointerdown', 'keydown', 'wheel', 'touchmove']
  touches.forEach(t => addEventListener(t, hurry, {passive: true, once: true}))
  Promise.race([skipped.then(() => true), Promise.all([wait(1750), Promise.race([ready, wait(3200)])]).then(() => false)]).then(async fast => {
    touches.forEach(t => removeEventListener(t, hurry))
    const stage = document.querySelector('.hero #stage'), time = fast ? 320 : 950
    curtain.classList.add('leaving'); curtain.style.setProperty('--leave', time + 'ms')
    if (stage && scrollY < 40) {
      const from = lines.getBoundingClientRect(), to = stage.getBoundingClientRect(), size = Math.min(to.width, to.height, screen?.clientHeight || Infinity)
      const x = to.left + to.width / 2 - from.left - from.width / 2, y = to.top + to.height / 2 - from.top - from.height / 2
      lines.animate([{transform: 'none', opacity: 1}, {transform: `translate(${x}px,${y}px) scale(${size / from.width})`, opacity: 1, offset: .8}, {transform: `translate(${x}px,${y}px) scale(${size / from.width})`, opacity: 0}], {duration: time, easing: 'cubic-bezier(.6,0,.15,1)', fill: 'forwards'})
    } else lines.animate([{opacity: 1}, {opacity: 0}], {duration: time * .6, fill: 'forwards'})
    await wait(time); end()
  })
}
