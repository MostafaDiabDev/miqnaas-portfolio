// Turns a project photo into a small lit scene, using the maps from tools/build_depth.py.
// At rest it is the photo itself; the pointer (or a slow drift on touch) moves the
// viewpoint and the light. The <img> stays underneath and is the fallback.
const {min, max, abs, exp, sin, cos} = Math

const vertex = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = vec2(p.x, -p.y) * .5 + .5; gl_Position = vec4(p, 0., 1.); }`
const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo, maps; uniform vec2 m; uniform float t; uniform int kind;
in vec2 uv; out vec4 colour;
float tile(vec2 p, float x, float y) { return texture(maps, (clamp(p, .003, .997) + vec2(x, y)) / vec2(3., 2.)).r; }
float band(float x, float at, float w) { x = (x - at) / w; return exp(-x * x); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main() {
  // Look around the scene: near things shift against far ones. The slight zoom hides the borders.
  vec2 q = (uv - .5) * .97 + .5, view = m * vec2(.013, .015), p = q;
  for (int i = 0; i < 7; i++) p = mix(p, q - view * (tile(p, 0., 0.) - .45), .75);
  vec3 s = vec3(0., tile(p, 1., 0.), tile(p, 2., 0.)), k = vec3(tile(p, 0., 1.), tile(p, 1., 1.), tile(p, 2., 1.));
  if (kind == 0) p -= view * .45 * k.b;                          // light bends through the bottle
  vec3 col = pow(texture(photo, p).rgb, vec3(2.2));
  vec3 n = vec3(s.gb * 2. - 1., 0.); n.z = sqrt(max(.05, 1. - dot(n.xy, n.xy)));
  vec3 rest = normalize(vec3(.35, -.45, .9)), light = normalize(vec3(.35 + m.x * 1.1, -.45 + m.y * .9, .9));
  float shade = (.35 + max(dot(n, light), 0.)) / (.35 + max(dot(n, rest), 0.));
  col *= mix(1., clamp(shade, .45, 2.1), kind == 1 ? .8 : kind == 0 ? .55 - .4 * k.b : .6);
  vec3 h = normalize(light + vec3(0., 0., 1.)), h0 = normalize(rest + vec3(0., 0., 1.));
  float move = min(1., length(m) * 1.6), spec = pow(max(dot(n, h), 0.), 60.) - pow(max(dot(n, h0), 0.), 60.);
  if (kind == 0) {
    float beam = band(dot(uv, normalize(vec2(.45, .9))), .60 + m.x * .22 - m.y * .08, .13);
    col *= 1. + k.g * move * (beam * .75 - .18);
    col += k.r * (1. - k.b) * max(spec, 0.) * vec3(1., .80, .62) * .30;
    col += k.b * band(p.x, .365 + m.x * .05, .012) * move * vec3(1., .55, .18) * .35;
    for (float i = 0.; i < 12.; i++) {                           // dust, only where the beam passes
      vec2 a = vec2(hash(vec2(i, 1.)), hash(vec2(i, 7.))), g = fract(a + vec2(t * .006 * (.5 + a.y), -t * .010 * (.4 + a.x))) - uv - view * (1. + a.x);
      col += k.g * (.25 + beam) * vec3(1., .62, .42) * .10 * smoothstep(.0032, .0004, length(g * vec2(1.5, 1.)));
    }
  } else if (kind == 1) {
    float sweep = band(dot(uv, normalize(vec2(.8, .6))), .72 + m.x * .42, .16);
    col *= 1. + (1. - k.g) * move * (sweep * .55 - .14);
    float foil = smoothstep(.35, .8, k.r);
    col += foil * band(dot(uv, normalize(vec2(1., .5))), .80 + m.x * .30 + m.y * .10, .07) * move * vec3(1., .46, .16) * 1.5;
  } else {
    float line = dot(uv, normalize(vec2(1., .42)));
    float glare = band(line, .62 + m.x * .34, .050) + .5 * band(line, .74 + m.x * .34, .014);
    col += k.b * glare * move * vec3(.80, .88, 1.) * .13;
    col += (1. - k.b) * k.r * max(spec, 0.) * vec3(.9, .95, 1.) * .35;
    col *= 1. + k.g * move * (band(dot(uv, normalize(vec2(-.5, 1.))), .42 - m.x * .30, .22) * .55 - .12);
  }
  colour = vec4(pow(max(col, 0.), vec3(1. / 2.2)), 1.);
}`

async function build(gl) {
  const program = gl.createProgram(), parallel = gl.getExtension('KHR_parallel_shader_compile')
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(program, shader)
  }
  gl.bindAttribLocation(program, 0, 'p')
  gl.linkProgram(program)
  // Let the driver compile in the background instead of freezing the scroll.
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 16))
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || 'shader')
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  return name => gl.getUniformLocation(program, name)
}
function texture(gl, unit, image) {
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
}
const load = async src => {
  const response = await fetch(src)
  if (!response.ok) throw Error(src)
  return createImageBitmap(await response.blob())             // decoded off the main thread
}
const idle = () => new Promise(r => (window.requestIdleCallback || setTimeout)(r, {timeout: 600}))
let weak = false                                              // this device could not keep up: photos only from now on

/** Adds a live canvas over `img`. `area` is where the pointer counts. Returns a stop function. */
const kinds = {object: 0, paper: 1, glass: 2}
export function enliven(img, {map, scene, area, quality = 'auto'}) {
  const index = kinds[scene]
  if (index === undefined || !map) return () => {}
  let gl, at, canvas, frame = 0, last = 0, t = 0, on = false, started = false, dead = false
  let x = 0, y = 0, gx = 0, gy = 0, held = 0, slow = 0, count = 0
  const early = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || started || weak) return
    started = true; early.disconnect()
    begin().catch(() => { dead = true; canvas?.remove() })
  }, {rootMargin: '120%'})
  const observer = new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) wake() })
  early.observe(area); observer.observe(area)

  async function begin() {
    const [photo, maps] = await Promise.all([load(img.currentSrc || img.src), load(map)])
    if (dead) return
    canvas = document.createElement('canvas')
    const scale = min(1, max(.5, area.clientHeight * min(devicePixelRatio, 1.5) / photo.height))
    canvas.width = photo.width * scale; canvas.height = photo.height * scale
    canvas.className = 'live'; canvas.setAttribute('aria-hidden', 'true'); canvas.style.objectPosition = img.style.objectPosition
    gl = canvas.getContext('webgl2', {alpha: false, antialias: false, powerPreference: 'high-performance'})
    if (!gl) throw Error('WebGL2 unavailable')
    at = await build(gl)
    await idle(); if (dead) return
    texture(gl, 0, photo); await idle(); if (dead) return
    texture(gl, 1, maps); photo.close(); maps.close()
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform1i(at('photo'), 0); gl.uniform1i(at('maps'), 1); gl.uniform1i(at('kind'), index)
    const m = at('m'), time = at('t')
    at = {m, time}
    canvas.addEventListener('webglcontextlost', () => { dead = true; canvas.remove() })
    draw()
    img.after(canvas)
    requestAnimationFrame(() => canvas.classList.add('on'))
    wake()
  }
  function draw() { gl.uniform2f(at.m, x, y); gl.uniform1f(at.time, t); gl.drawArrays(gl.TRIANGLES, 0, 3) }
  function wake() { if (canvas && on && !dead && !frame && !document.hidden) { last = 0; frame = requestAnimationFrame(step) } }
  function step(now) {
    frame = 0
    if (!on || dead || document.hidden) return
    if (weak) { dead = true; canvas.classList.remove('on'); return }
    const gap = last ? now - last : 16, dt = min(100, gap)
    last = now; t += dt / 1000
    // Untouched, the light wanders slowly; the hand always wins.
    held = max(0, held - dt)
    const tx = held ? gx : sin(t * .55) * .55, ty = held ? gy : cos(t * .41) * .35, k = 1 - exp(-dt / (held ? 130 : 900))
    x += (tx - x) * k; y += (ty - y) * k
    draw()
    // If this device cannot keep up, halve the pixels once, then keep the photo.
    if (gap < 1000 && quality !== 'high') { count++; slow += gap > 60 ? 3 : gap > 26 ? 1 : 0 }
    if (slow > 24) {
      if (canvas.width < 800 || gap > 60) { weak = dead = true; canvas.classList.remove('on'); return }
      canvas.width *= .55; canvas.height *= .55; gl.viewport(0, 0, canvas.width, canvas.height); count = slow = 0
    } else if (count > 60) count = slow = 0
    frame = requestAnimationFrame(step)
  }
  const aim = (cx, cy) => {
    const b = area.getBoundingClientRect()
    gx = max(-1, min(1, (cx - b.left) / b.width * 2 - 1)); gy = max(-1, min(1, (cy - b.top) / b.height * 2 - 1)); held = 2200
  }
  const stop = new AbortController(), o = {passive: true, signal: stop.signal}
  area.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') aim(e.clientX, e.clientY) }, o)
  area.addEventListener('touchmove', e => aim(e.touches[0].clientX, e.touches[0].clientY), o)
  document.addEventListener('visibilitychange', wake, {signal: stop.signal})
  return () => {
    dead = true; stop.abort(); observer.disconnect(); early.disconnect(); cancelAnimationFrame(frame)
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); canvas?.remove()
  }
}
