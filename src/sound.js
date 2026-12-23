// Cinematic sound, synthesised in the browser: a quiet bed plus cues for each scene.
// An own soundtrack from the dashboard replaces the bed; the cues stay.
const themes = {
  titanium: {root: 55, chord: [1, 1.5, 2, 3], wave: 'sine', bright: 900, air: .030, scale: [880, 987.8, 1174.7, 1318.5, 1568, 1760], partials: [1, 2.76, 5.4, 8.93]},
  ember: {root: 43.65, chord: [1, 1.2, 1.5, 2], wave: 'triangle', bright: 420, air: .018, scale: [349.2, 415.3, 523.3, 622.3, 698.5, 830.6], partials: [1, 2, 3.01, 4.2]},
  air: {root: 73.42, chord: [1, 1.5, 2.25, 3], wave: 'sine', bright: 1500, air: .075, scale: [1174.7, 1318.5, 1480, 1760, 1975.5, 2349.3], partials: [1, 2.01, 3.02]},
}
export const themeNames = Object.keys(themes)

export function studio(options = {}) {
  const ctx = new AudioContext(), now = () => ctx.currentTime
  const out = ctx.createDynamicsCompressor(), master = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver(), bed = ctx.createGain()
  let settings = {theme: 'titanium', volume: 45, track: ''}, nodes = [], audio = null, on = false, last = 0

  master.gain.value = 0; wet.gain.value = .5; bed.gain.value = 1
  master.connect(out).connect(ctx.destination); bed.connect(master); room.connect(wet).connect(master)
  const seconds = 3.2, impulse = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate)
  for (const c of [0, 1]) { const d = impulse.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) }
  room.buffer = impulse
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }

  const osc = (type, frequency, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.detune.value = detune; return o }
  const gain = value => { const g = ctx.createGain(); g.gain.value = value; return g }
  const hiss = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; return s }

  function clearBed() {
    for (const n of nodes) { try { n.stop?.() } catch {} n.disconnect() }
    nodes = []
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); audio = null }
  }
  function makeBed() {
    clearBed()
    const t = themes[settings.theme] || themes.titanium
    if (settings.track) {
      audio = new Audio()
      audio.crossOrigin = 'anonymous'; audio.loop = true; audio.src = settings.track
      const source = ctx.createMediaElementSource(audio), level = gain(.8)
      source.connect(level).connect(bed); nodes.push(source, level)
      audio.onerror = () => { if (settings.track) { settings.track = ''; if (on) makeBed() } }     // file gone: use the built-in bed
      audio.play().catch(() => {})
      return
    }
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'; filter.frequency.value = t.bright; filter.Q.value = .6
    const drift = osc('sine', .05), reach = gain(t.bright * .45)
    drift.connect(reach).connect(filter.frequency); drift.start()
    filter.connect(bed); filter.connect(room); nodes.push(filter, drift, reach)
    t.chord.forEach((ratio, i) => {
      const level = gain(.075 / (1 + i * .5)), swell = osc('sine', .03 + i * .017), depth = gain(.03 / (1 + i * .5))
      swell.connect(depth).connect(level.gain); swell.start(); level.connect(filter); nodes.push(level, swell, depth)
      for (const cents of [-5, 6]) { const o = osc(t.wave, t.root * ratio, cents); o.connect(level); o.start(); nodes.push(o) }
    })
    const wind = hiss(), shape = ctx.createBiquadFilter(), level = gain(t.air)
    shape.type = 'bandpass'; shape.frequency.value = 700; shape.Q.value = .5
    wind.connect(shape).connect(level).connect(bed); wind.start(); nodes.push(wind, shape, level)
  }

  function ping(pitch, level = .05, at = 0) {
    const t = themes[settings.theme] || themes.titanium, start = now() + at
    t.partials.forEach((ratio, i) => {
      const o = osc('sine', pitch * ratio, Math.random() * 8 - 4), g = gain(0), length = 1.9 / (1 + i * .7)
      g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(level / (1 + i * 1.3), start + .006); g.gain.exponentialRampToValueAtTime(.0001, start + length)
      o.connect(g); g.connect(room); g.connect(master); o.start(start); o.stop(start + length + .05)
    })
  }
  function sweep(from, to, length, level) {
    const s = hiss(), f = ctx.createBiquadFilter(), g = gain(0), t = now()
    f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + length * .45); g.gain.linearRampToValueAtTime(0, t + length)
    s.connect(f).connect(g); g.connect(room); g.connect(master); s.start(t, Math.random() * 3); s.stop(t + length + .05)
  }
  function drop() {
    const o = osc('sine', 120), g = gain(0), t = now()
    o.frequency.exponentialRampToValueAtTime(36, t + 1.1)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.34, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + 1.8)
    o.connect(g).connect(master); o.start(t); o.stop(t + 1.9)
  }
  const note = () => { const s = (themes[settings.theme] || themes.titanium).scale; return s[Math.random() * s.length | 0] }
  const cues = {
    feather: () => ping(note(), .04),
    scene: () => { sweep(260, 1900, 1.3, .10); ping(note() / 2, .035, .25) },
    flood: () => { drop(); sweep(140, 2600, 1.6, .16) },
    step: () => { ping(note(), .035); ping(note(), .025, .12) },
    finale: () => [0, 2, 4].forEach((n, i) => ping((themes[settings.theme] || themes.titanium).scale[n] / 2, .05, i * .16)),
    touch: () => ping(note(), .018),
  }
  const level = () => Math.pow(settings.volume / 100, 1.6) * 1.5
  const api = {
    set(next) {
      const before = settings
      settings = {...settings, ...next}
      if (on) {
        master.gain.setTargetAtTime(level(), now(), .15)
        if (before.theme !== settings.theme || before.track !== settings.track) makeBed()
      }
    },
    async start() {
      on = true
      await ctx.resume()
      if (!on) return
      if (!nodes.length) makeBed(); else audio?.play().catch(() => {})
      master.gain.cancelScheduledValues(now()); master.gain.setTargetAtTime(level(), now(), .5)
    },
    stop() {
      on = false
      master.gain.cancelScheduledValues(now()); master.gain.setTargetAtTime(0, now(), .06)
      setTimeout(() => { if (!on && ctx.state !== 'closed') { audio?.pause(); ctx.suspend() } }, 450)
    },
    cue(name) {
      if (!on || ctx.state !== 'running' || now() - last < .09) return
      last = now(); cues[name]?.()
    },
    close() { on = false; clearBed(); return ctx.close() },
  }
  api.set(options)
  return api
}
