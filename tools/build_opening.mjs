// Traces the 24 real feathers of public/wing.glb as thin outlines for the opening animation.
//   node tools/build_opening.mjs     writes src/studio/feathers.js. Needed again only when the wing itself changes.
import {readFile, writeFile} from 'node:fs/promises'
const data = await readFile('public/wing.glb'), length = data.readUInt32LE(12), gltf = JSON.parse(data.subarray(20, 20 + length)), start = 28 + length
const T = {5120: ['readInt8', 1, 127], 5121: ['readUInt8', 1, 255], 5122: ['readInt16LE', 2, 32767], 5123: ['readUInt16LE', 2, 65535], 5125: ['readUInt32LE', 4, 1], 5126: ['readFloatLE', 4, 1]}
const read = i => { const a = gltf.accessors[i], b = gltf.bufferViews[a.bufferView], [f, bytes, max] = T[a.componentType], size = {SCALAR: 1, VEC2: 2, VEC3: 3}[a.type], step = b.byteStride || size * bytes; return Array.from({length: a.count}, (_, n) => Array.from({length: size}, (_, k) => data[f](start + (b.byteOffset || 0) + (a.byteOffset || 0) + n * step + k * bytes) / (a.normalized ? max : 1))) }
const n = v => String(Math.round(v * 1000))
const paths = gltf.nodes.filter(x => x.mesh !== undefined).sort((a, b) => a.name.localeCompare(b.name)).map(node => {
  const {attributes: a} = gltf.meshes[node.mesh].primitives[0], p = read(a.POSITION), blade = read(a.TEXCOORD_1), half = p.length / 2, columns = blade.findIndex(b => b[0] > 0), rows = half / columns
  const edge = c => [0, .12, .28, .45, .62, .78, .9, 1].map(t => p[Math.round(t * (rows - 1)) * columns + c]), up = edge(0), down = edge(columns - 1).reverse()
  // A smooth line through the points of one edge.
  const line = q => q.slice(1).map((e, i) => { const s = q[i], b = q[i - 1] || s, f = q[i + 2] || e; return `C${n(s[0] + (e[0] - b[0]) / 6)} ${n(-s[1] - (e[1] - b[1]) / 6)} ${n(e[0] - (f[0] - s[0]) / 6)} ${n(-e[1] + (f[1] - s[1]) / 6)} ${n(e[0])} ${n(-e[1])}` }).join('')
  return `M${n(up[0][0])} ${n(-up[0][1])}${line(up)}L${n(down[0][0])} ${n(-down[0][1])}${line(down)}Z`
})
if (paths.length !== 24) throw Error('Expected 24 feathers')
await writeFile('src/studio/feathers.js', `// Made by tools/build_opening.mjs from public/wing.glb. One outline per feather, in thousandths of the wing's box, centred on 0 0.\nexport const feathers = ${JSON.stringify(paths, null, 1).replace(/"/g, "'")}\n`)
console.log(paths.length, 'feathers,', paths.join('').length, 'characters')
