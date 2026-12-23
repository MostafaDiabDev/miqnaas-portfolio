// Real visitors' speed, sent once when the page is left: three numbers and the path, nothing about the person.
export function vitals() {
  if (!navigator.sendBeacon || !window.PerformanceObserver) return
  let lcp = 0, cls = 0, inp = 0
  const watch = (type, take, more) => { try { new PerformanceObserver(l => l.getEntries().forEach(take)).observe({type, buffered: true, ...more}) } catch {} }
  watch('largest-contentful-paint', e => { lcp = e.startTime }); watch('layout-shift', e => { if (!e.hadRecentInput) cls += e.value }); watch('event', e => { if (e.interactionId) inp = Math.max(inp, e.duration) }, {durationThreshold: 40})
  let sent = false
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden' || sent || !lcp) return; sent = true; navigator.sendBeacon('/api/vitals', JSON.stringify({path: decodeURI(location.pathname), lcp, cls, inp, narrow: innerWidth < 800})) })
}
