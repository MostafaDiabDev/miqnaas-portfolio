import {
  BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Euler, MathUtils, Matrix4, Mesh,
  OrthographicCamera, Quaternion, Scene, ShaderMaterial, SRGBColorSpace, Texture,
  Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three'

const FEATHERS = 24
const TYPES = {5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array}
const SIZES = {SCALAR: 1, VEC2: 2, VEC3: 3}

/** Reads the uncompressed GLB written by tools/build_wing.py (or a plain Blender export). */
async function readFeathers(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error('wing.glb ' + response.status)
  const data = await response.arrayBuffer(), view = new DataView(data)
  const jsonLength = view.getUint32(12, true)
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonLength)))
  const start = 28 + jsonLength
  const read = index => {
    const a = gltf.accessors[index], b = gltf.bufferViews[a.bufferView], Type = TYPES[a.componentType], size = SIZES[a.type]
    const stride = (b.byteStride || size * Type.BYTES_PER_ELEMENT) / Type.BYTES_PER_ELEMENT
    const source = new Type(data, start + (b.byteOffset || 0) + (a.byteOffset || 0), (a.count - 1) * stride + size)
    const max = a.normalized ? {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[a.componentType] : 1
    const out = new Float32Array(a.count * size)
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = source[i * stride + k] / max
    return out
  }
  const feathers = gltf.nodes.filter(n => n.mesh !== undefined).sort((a, b) => a.name.localeCompare(b.name)).map(node => {
    const {attributes: a, indices} = gltf.meshes[node.mesh].primitives[0]
    return {position: read(a.POSITION), normal: read(a.NORMAL), uv: read(a.TEXCOORD_0), blade: read(a.TEXCOORD_1), index: read(indices)}
  })
  if (feathers.length !== FEATHERS) throw Error('Incomplete feather model')
  return feathers
}

/** A texture whose file is decoded in the background, so the page keeps answering while it loads. The same pixels either way. */
async function picture(url, flip) {
  const texture = new Texture()
  try {
    const response = await fetch(url); if (!response.ok) throw Error('image ' + response.status)
    texture.image = await createImageBitmap(await response.blob(), {...(flip ? {imageOrientation: 'flipY'} : {}), premultiplyAlpha: 'none', colorSpaceConversion: 'none'}); texture.flipY = false
  } catch {
    // A detached copy: three.js sizes textures by img.width, which for an element on the page is its layout width.
    const image = new Image(); image.src = url; await image.decode(); texture.image = image; texture.flipY = flip
  }
  texture.needsUpdate = true
  return texture
}
const breathe = () => new Promise(r => (window.requestIdleCallback || setTimeout)(r, {timeout: 120}))

const vertexShader = `
attribute vec2 artUV, blade, plumeUV; attribute vec3 dest, plume, plumeNormal; attribute float feather;
uniform mat4 transforms[${FEATHERS}]; uniform vec4 phases[${FEATHERS}], hinges[${FEATHERS}];
varying vec2 vArt, vMetal, vPlume; varying vec3 vRest, vNormal, vPlumeRest; varying float vFade, vFree, vFeather;
void main() {
  int i = int(feather + .5);
  mat4 tr = transforms[i]; vec4 phase = phases[i], hinge = hinges[i];
  // phase: unfolded, project image, stacking, free of the wing
  vec3 pos = mix(position, plume, phase.w), nor = normalize(mix(normal, plumeNormal * (normal.z < 0. ? -1. : 1.), phase.w));
  // The blade flexes from a fixed root instead of swinging as a rigid part.
  float flex = smoothstep(.05, .8, blade.x); vec2 arm = pos.xy - hinge.xy;
  pos.xy += flex * hinge.z * vec2(-arm.y, arm.x); pos.z += flex * hinge.w * arm.x; nor.x -= flex * hinge.w;
  vRest = normal; vNormal = mat3(tr) * nor;
  vArt = artUV; vMetal = uv; vPlume = plumeUV; vPlumeRest = plumeNormal; vFade = phase.y; vFree = phase.w; vFeather = feather;
  vec3 pt = mix((tr * vec4(pos, 1.)).xyz, dest, phase.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(pt, 1.);
  // While the wing is assembled, keep the painted stacking order exact.
  float rank = feather < 11.5 ? -feather : feather - 24.;
  gl_Position.z -= rank * phase.z;
}`

// The artwork already holds the approved studio light for the resting pose. We
// relight it by the ratio "studio seen by this normal / studio seen at rest":
// exactly the approved image when still, true moving reflections when it turns.
// A feather that leaves the wing shows parts the artwork never painted, so it
// takes the same painted titanium from the clean outer part of a large blade.
const fragmentShader = `
uniform sampler2D source, art0, art1, art2; uniform vec2 light;
varying vec2 vArt, vMetal, vPlume; varying vec3 vRest, vNormal, vPlumeRest; varying float vFade, vFree, vFeather;
float lobe(vec3 r, vec3 d, float s) { return exp(s * (dot(r, normalize(d)) - 1.)); }
float studio(vec3 n) {
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
  return .30 + .22 * r.y + .95 * lobe(r, vec3(.35, .55, 1.), 9.) + .55 * lobe(r, vec3(-.8, .15, .7), 14.) + .30 * lobe(r, vec3(.2, -.9, .5), 12.);
}
void main() {
  vec3 col = vec3(0.);
  if (vFade < .999) {
    // Entirely free of the wing, only the clean outer blade is seen: the resting picture and its light are not needed.
    bool away = vFree > .999;
    vec3 metal = away ? vec3(0.) : texture2D(source, vMetal).rgb;
    vec3 rest = normalize(vRest), n = normalize(vNormal);
    if (rest.z < 0.) rest = -rest;
    if (n.z < 0.) n = -n;
    n = normalize(n + vec3(light, 0.));
    float key = studio(n), gain = away ? 0. : clamp(key / studio(rest), .45, 1.75);
    // The ember is an edge light: it answers to the turn of the edge, not to the key.
    if (vFree > .001) {
      metal = mix(metal, texture2D(source, vPlume).rgb, away ? 1. : vFree);
      gain = mix(gain, clamp(key / studio(normalize(vPlumeRest)), .4, 1.9), vFree);
    }
    float ember = clamp((metal.r - metal.b) * 2.2, 0., 1.);
    float edge = clamp(1. + 1.2 * dot(n.xy - rest.xy, vec2(.6, -.8)), .7, 1.5);
    col = metal * mix(gain, edge, ember);
    col = col / (1. + max(col - .97, 0.) * .8);
    col = max(col, vec3(.002732));
  }
  if (vFade > .001) {
    float project = mod(vFeather + .25, 3.);
    vec3 art = project < 1. ? texture2D(art0, vArt).rgb : project < 2. ? texture2D(art1, vArt).rgb : texture2D(art2, vArt).rgb;
    col = mix(col, art, vFade);
  }
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`

/** The complete blade behind the visible part: same spine line and length, full width. */
function plumeOf(f, donor) {
  const n = f.position.length / 3, half = n / 2, columns = f.blade.findIndex((_, j) => j % 2 === 0 && f.blade[j] > 0) / 2, rows = half / columns
  const mid = [], width = []
  for (let r = 0; r < rows; r++) {
    const a = r * columns * 3, b = (r * columns + columns - 1) * 3, p = f.position
    mid.push([(p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2]); width.push(Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1]))
  }
  for (let k = 0; k < 3; k++) for (let r = 1; r < rows - 1; r++) for (const c of [0, 1]) mid[r][c] = (mid[r - 1][c] + 2 * mid[r][c] + mid[r + 1][c]) / 4
  const full = Math.max(...width) * .5 + .032
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2)
  for (let j = 0; j < n; j++) {
    const u = f.blade[j * 2], v = f.blade[j * 2 + 1], r = Math.floor((j % half) / columns), back = j >= half ? -1 : 1
    const p = mid[Math.max(0, r - 1)], q = mid[Math.min(rows - 1, r + 1)], length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    // across the blade, pointing from the upper edge (v=0) to the ember edge (v=1)
    let ax = (q[1] - p[1]) / length, ay = -(q[0] - p[0]) / length
    const first = r * columns * 3, last = first + (columns - 1) * 3
    if (ax * (f.position[last] - f.position[first]) + ay * (f.position[last + 1] - f.position[first + 1]) < 0) { ax = -ax; ay = -ay }
    const w = full * Math.pow(.04 + .96 * u, 1.1) * Math.pow(1 - u, .8) * 2.62, t = 2 * v - 1
    position[j * 3] = mid[r][0] + ax * w * t * .5; position[j * 3 + 1] = mid[r][1] + ay * w * t * .5
    position[j * 3 + 2] = back * w * .10 * (1 - t * t) + .05 * Math.sin(Math.PI * u) - .02
    // same grid on every feather, so a donor blade is sampled by row and column
    let row = 0
    const reach = .46 + .54 * u, at = (r, c, k) => donor.uv[(r * columns + c) * 2 + k], column = (.06 + .88 * v) * (columns - 1)
    while (row < rows - 2 && donor.blade[(row + 1) * columns * 2] < reach) row++
    const from = donor.blade[row * columns * 2], fr = (reach - from) / (donor.blade[(row + 1) * columns * 2] - from), c0 = Math.min(columns - 2, Math.floor(column)), fc = column - c0
    for (const k of [0, 1]) uv[j * 2 + k] = (at(row, c0, k) * (1 - fc) + at(row, c0 + 1, k) * fc) * (1 - fr) + (at(row + 1, c0, k) * (1 - fc) + at(row + 1, c0 + 1, k) * fc) * fr
    const k = 1 / Math.hypot(1, t * .62)
    normal[j * 3] = ax * t * .62 * k; normal[j * 3 + 1] = ay * t * .62 * k; normal[j * 3 + 2] = k
  }
  return {position, normal, uv}
}

export async function start({screen, metal, art, small, refresh}) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', {alpha: true, antialias: true, powerPreference: 'high-performance'})
  if (!context) throw Error('WebGL2 unavailable')
  const renderer = new WebGLRenderer({canvas, context, alpha: true, antialias: true})
  canvas.className = 'wing-canvas'
  canvas.setAttribute('aria-hidden', 'true')
  const scene = new Scene(), camera = new OrthographicCamera(0, 1, 1, 0, .1, 10000)
  camera.position.z = 3000

  const [feathers, source, ...maps] = await Promise.all([readFeathers(new URL('wing.glb', import.meta.url)), picture(metal.currentSrc || metal.src, false), ...art.map(url => picture(url, true))])
  for (const map of [source, ...maps]) map.colorSpace = SRGBColorSpace
  source.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())

  // One buffer, one draw call; every feather keeps its own transform.
  const vertices = feathers.reduce((n, f) => n + f.position.length / 3, 0)
  const position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), uv = new Float32Array(vertices * 2)
  const blade = new Float32Array(vertices * 2), plume = new Float32Array(vertices * 3), plumeNormal = new Float32Array(vertices * 3), plumeUV = new Float32Array(vertices * 2), id = new Float32Array(vertices)
  const indices = [], ranges = [], roots = [], centres = []
  let at = 0
  feathers.forEach((f, i) => {
    const n = f.position.length / 3
    position.set(f.position, at * 3); normal.set(f.normal, at * 3); uv.set(f.uv, at * 2); blade.set(f.blade, at * 2); id.fill(i, at, at + n)
    const whole = plumeOf(f, feathers[i % 4])
    plume.set(whole.position, at * 3); plumeNormal.set(whole.normal, at * 3); plumeUV.set(whole.uv, at * 2)
    const root = new Vector3(), centre = new Vector3(), corner = [0, 0, 0, 0], best = [9, 9, 9, 9]
    let rootCount = 0
    for (let j = 0; j < n; j++) {
      const p = new Vector3().fromArray(f.position, j * 3), u = f.blade[j * 2], v = f.blade[j * 2 + 1]
      centre.add(p)
      if (u < .06) { root.add(p); rootCount++ }
      for (let k = 0; k < 4; k++) {
        const d = Math.abs(u - (k & 1)) + Math.abs(v - (k >> 1))
        if (d < best[k]) { best[k] = d; corner[k] = at + j }
      }
    }
    roots.push(root.divideScalar(rootCount || 1)); centres.push(centre.divideScalar(n))
    const [a, b, c, d] = corner
    ranges.push({offset: indices.length, length: f.index.length, quad: best.every(x => x < 1e-3) ? [a, b, c, b, d, c] : null})
    for (const x of f.index) indices.push(at + x)
    at += n
  })
  const geometry = new BufferGeometry()
  const set = (name, array, size) => geometry.setAttribute(name, new BufferAttribute(array, size))
  set('position', position, 3); set('normal', normal, 3); set('uv', uv, 2); set('blade', blade, 2); set('plume', plume, 3); set('plumeNormal', plumeNormal, 3); set('plumeUV', plumeUV, 2); set('feather', id, 1)
  const dest = set('dest', new Float32Array(vertices * 3), 3).attributes.dest
  const artUV = set('artUV', new Float32Array(vertices * 2), 2).attributes.artUV
  const allIndices = vertices < 65536 ? new Uint16Array(indices) : new Uint32Array(indices)
  geometry.setIndex(new BufferAttribute(allIndices.slice(), 1).setUsage(DynamicDrawUsage))

  // Nearest feather first (see `rank` above): the card then skips the hidden parts of those behind it.
  const nearest = Array.from({length: FEATHERS}, (_, k) => k < 12 ? k : 35 - k)
  // A feather that has finished unfolding is a flat rectangle: two triangles.
  let settled = -1
  function updateIndices(mask) {
    if (mask === settled) return
    settled = mask
    const index = geometry.index
    let next = 0
    for (const i of nearest) {
      const r = ranges[i], part = (mask & (1 << i)) && r.quad ? r.quad : allIndices.subarray(r.offset, r.offset + r.length)
      index.array.set(part, next); next += part.length
    }
    index.needsUpdate = true
    geometry.setDrawRange(0, next)
  }

  const transforms = feathers.map(() => new Matrix4()), phases = feathers.map(() => new Vector4()), hinges = roots.map(r => new Vector4(r.x, r.y, 0, 0)), light = new Vector2()
  const material = new ShaderMaterial({
    side: DoubleSide, vertexShader, fragmentShader,
    uniforms: {source: {value: source}, art0: {value: maps[0]}, art1: {value: maps[1]}, art2: {value: maps[2]}, transforms: {value: transforms}, phases: {value: phases}, hinges: {value: hinges}, light: {value: light}},
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)

  let healthy = true, layoutKey = '', resolutionKey = '', drawKey = '', opacity = -1
  function dispose() {
    healthy = false
    canvas.remove()
    geometry.dispose(); material.dispose(); source.dispose(); maps.forEach(m => m.dispose()); renderer.dispose()
  }
  renderer.debug.onShaderError = (gl, program, vs, fs) => { healthy = false; console.error('Miqnaas shader:', gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)) }
  canvas.addEventListener('webglcontextlost', () => { dispose(); refresh() })

  const {smoothstep: smooth} = MathUtils, {sin, cos, PI, min, sqrt, floor} = Math
  const euler = new Euler(), q = new Quaternion(), one = new Vector3(1, 1, 1), v = new Vector3(), world = new Matrix4(), local = new Matrix4(), step = new Matrix4()
  const about = (pivot, x, y, z) => {        // rotation around a feather's own centre
    step.compose(v.set(0, 0, 0), q.setFromEuler(euler.set(x, y, z)), one)
    v.copy(pivot).applyMatrix4(step)
    return step.setPosition(pivot.x - v.x, pivot.y - v.y, pivot.z - v.z)
  }

  function draw({W, H, S, cx, cy, tiles, p, yaw, pitch, show, time, breath, quality, flourish, sweep}) {
    if (1 - show !== opacity) canvas.style.opacity = opacity = 1 - show
    if (show === 1) { drawKey = ''; return }
    const ratio = min(devicePixelRatio, 2, sqrt((small ? 1.3e6 : 2.6e6) / (W * H))) * quality
    const rk = [W, H, ratio].join()
    if (rk !== resolutionKey) {
      resolutionKey = rk; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false)
      camera.right = W; camera.top = H; camera.updateProjectionMatrix()
    }
    const lk = [W, H, ...tiles.flatMap(t => [t.x, t.y, t.w, t.h])].join()
    if (lk !== layoutKey) {
      layoutKey = lk
      for (let j = 0; j < vertices; j++) {
        const i = id[j], t = tiles[i % 3], image = maps[i % 3].image, fit = t.w / t.h / (image.width / image.height)
        const a = blade[j * 2], b = (floor(i / 3) + blade[j * 2 + 1]) / (FEATHERS / 3)
        dest.setXYZ(j, t.x + t.w * a, H - t.y - t.h * b, 0)
        artUV.setXY(j, .5 + (a - .5) * min(1, fit), .5 + (.5 - b) * min(1, 1 / fit))
      }
      dest.needsUpdate = artUV.needsUpdate = true
    }
    const key = [rk, lk, p, yaw, pitch, breath && time, flourish, sweep].join()
    if (key === drawKey) return
    drawKey = key
    light.set(yaw * .28 + sweep * .55, -pitch * .28 + flourish * .1)
    let mask = 0
    const open = smooth(p, 0, .2) + flourish * .5
    for (let i = 0; i < FEATHERS; i++) {
      const a = smooth(p, .05 + i * .006, .735 + i * .008), arc = sin(a * PI), m = smooth(a, .32, 1), hold = 1 - a
      const upper = i < 12, reach = upper ? 1 - i / 14 : .35
      // 1. at the hinge: a breath travelling down the wing, then the wing opens
      const wave = breath * hold * sin(time * .9 - i * .32)
      hinges[i].z = wave * .011 * reach + open * (upper ? .10 * (1 - i / 11) - .012 : -.0035 * (i - 12)); hinges[i].w = wave * .05 * reach
      // 2. in flight: each feather turns around its own centre
      about(centres[i], arc * .6 * cos(i * 2.4), arc * .95 * sin(i * 2.2), arc * .95 * cos(i * 1.4))
      local.copy(step)
      // spread evenly over the screen (golden angle), wherever the feather started
      const spread = sqrt((i + .5) / FEATHERS), c = centres[i], angle = i * 2.39996 + 1.2
      const x = cx + arc * (W * .5 - cx - c.x * S + cos(angle) * spread * W * .37), y = H - cy + arc * (cy - H * .5 - c.y * S + sin(angle) * spread * H * .34)
      world.compose(v.set(x, y, arc * S * .18 * sin(i)), q.setFromEuler(euler.set(pitch * .5 * hold, yaw * .7 * hold, 0)), one)
      world.scale(v.set(S, S, S))
      transforms[i].multiplyMatrices(world, local)
      phases[i].set(m, smooth(m, .23, .96), .0009 * (1 - smooth(arc, .05, .4)), smooth(a, .02, .24))
      if (m === 1) mask |= 1 << i
    }
    updateIndices(mask)
    renderer.render(scene, camera)
    canvas.dataset.drawCalls = renderer.info.render.calls
    canvas.dataset.triangles = renderer.info.render.triangles
  }

  // Upload and compile before the poster is replaced, so nothing stalls mid-scroll.
  for (const texture of [source, ...maps]) { await breathe(); if (!healthy) break; renderer.initTexture(texture) }
  await breathe()
  if (context.getExtension('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera)
  else renderer.compile(scene, camera)
  if (!healthy) throw Error('Shader failed')
  screen.append(canvas)
  return state => { if (healthy) draw(state); if (!healthy) canvas.remove(); return healthy }
}
