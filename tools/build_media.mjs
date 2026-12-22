// Regenerates images from art/ (only needed when the artwork changes).
import sharp from 'sharp'
const out = 'public/'
await sharp('art/wing-source.png').webp({quality: 88, effort: 6}).toFile(out + 'wing.webp')
for (const [n, f] of [[1, '1-scent'], [2, '2-paper'], [3, '3-commerce']]) {
  await sharp(`art/${f}.png`).webp({quality: 78, effort: 6}).toFile(`${out}${n}.webp`)
  await sharp(`art/${f}.png`).resize(900).webp({quality: 74, effort: 6}).toFile(`${out}${n}-sm.webp`)
}
await sharp('art/wing-source.png').resize(180, 180).png({palette: true}).toFile(out + 'icon.png')
