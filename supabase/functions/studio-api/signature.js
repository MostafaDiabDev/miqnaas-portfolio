// What a file really is, from its first bytes. A renamed file does not pass. Used by the studio before
// uploading and again by the server, which is the check that counts.
const types = {jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', glb: 'model/gltf-binary'}
export const extensions = Object.keys(types)
export const typeOf = name => types[String(name).split('.').pop().toLowerCase()]
export function matches(extension, bytes) {
  const b = bytes, text = String.fromCharCode(...b.slice(0, 16)), brand = text.slice(8, 12), box = text.slice(4, 8) === 'ftyp'
  const real = {jpg: b[0] === 255 && b[1] === 216 && b[2] === 255, png: text.startsWith('\x89PNG\r\n\x1a\n'), gif: /^GIF8[79]a/.test(text), webp: text.startsWith('RIFF') && brand === 'WEBP', avif: box && /avif|avis|mif1/.test(brand), mp4: box && !/avif|avis|heic|mif1/.test(brand), m4a: box && !/avif|avis|heic|mif1/.test(brand),
    webm: b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3, ogg: text.startsWith('OggS'), wav: text.startsWith('RIFF') && brand === 'WAVE', glb: text.startsWith('glTF'), mp3: text.startsWith('ID3') || b[0] === 255 && (b[1] & 224) === 224}
  return Boolean(real[extension === 'jpeg' ? 'jpg' : extension])
}
