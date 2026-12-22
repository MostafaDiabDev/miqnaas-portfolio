import {build} from 'esbuild'
import {cp, mkdir, readFile, readdir, writeFile} from 'node:fs/promises'
import {en} from '../src/en.js'

const out = process.argv[2] || 'dist', site = 'https://mostafadiabdev.github.io/miqnaas-portfolio/'
const shared = {bundle: true, format: 'esm', minify: true, target: ['es2022', 'safari16'], external: ['*.woff2'], legalComments: 'none'}
const arabic = /[\u0600-\u06ff]/

// --- English page: the Arabic page with every text swapped, longest first ---
function english(html) {
  for (const key of Object.keys(en).sort((a, b) => b.length - a.length)) html = html.replaceAll(key, en[key])
  html = html
    .replace('<html dir="rtl" lang="ar">', '<html dir="ltr" lang="en">')
    .replace('content="ar"', 'content="en"')
    .replace('<a class="lang" href="en/" hreflang="en" lang="en">English</a>', '<a class="lang" href="./" hreflang="ar" lang="@@">@@</a>')
    .replaceAll('←', '→')
    .replaceAll(`content="${site}"`, `content="${site}en/"`).replace(`rel="canonical" href="${site}"`, `rel="canonical" href="${site}en/"`)
    .replace(/((?:src|href|data-image)=")(?!https?:|#|\.\/)([^"]+)"/g, '$1../$2"')
    .replace('href="./" hreflang="ar"', 'href="../" hreflang="ar"')
    .replace(/srcset="([^"]+)"/g, (_, set) => `srcset="${set.split(', ').map(x => '../' + x).join(', ')}"`)
  const left = html.split('\n').filter(line => arabic.test(line))
  if (left.length) throw Error('No English for:\n' + left.join('\n').slice(0, 1200))
  return html.replace('lang="@@">@@<', 'lang="ar">العربية<')
}
// --- every Arabic text in the scripts must go through t() and have its English ---
for (const file of (await readdir('src')).filter(f => f.endsWith('.js') && f !== 'en.js')) {
  const code = (await readFile('src/' + file, 'utf8')).replace(/\/\/.*$/gm, '')
  for (const [, text] of code.matchAll(/'([^'\n]*[\u0600-\u06ff][^'\n]*)'/g)) if (text !== '، ' && !(text in en)) throw Error(`No English for "${text}" (${file})`)
}

const page = await readFile('src/index.html', 'utf8')
await mkdir(out + '/admin', {recursive: true})
await mkdir(out + '/en', {recursive: true})
await cp('public', out, {recursive: true})
await writeFile(out + '/index.html', page)
await writeFile(out + '/en/index.html', english(page))
await cp('src/admin/index.html', out + '/admin/index.html')
await build({...shared, entryPoints: ['src/app.js', 'src/styles.css', 'src/sections.css'], outdir: out, splitting: true, chunkNames: 'cinema-[hash]'})
await build({...shared, entryPoints: ['src/admin/admin.js', 'src/admin/admin.css'], outdir: out + '/admin'})
