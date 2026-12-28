// After the move: a small copy for GitHub Pages that sends every old address to the new site.
//   node tools/build_moved.mjs https://new-domain/ [folder]     Takes the list of pages from the new site's sitemap.
import {mkdir, writeFile} from 'node:fs/promises'
const site = process.argv[2]?.replace(/\/?$/, '/'), out = process.argv[3] || 'dist'; if (!/^https:\/\/[^/]+\/$/.test(site || '')) throw Error('Give the new address, like https://example.com/')
const r = await fetch(site + 'sitemap.xml'); if (!r.ok) throw Error('The new site does not answer. Nothing was built.'); const pages = [...(await r.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]); if (!pages.length || pages.some(p => !p.startsWith(site))) throw Error('The new site’s sitemap is empty or names another address.')
const page = to => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Miqnaas</title><link rel="canonical" href="${to}"><meta http-equiv="refresh" content="0;url=${to}"></head><body><a href="${to}">miqnaas</a></body></html>\n`
for (const to of pages) { const path = decodeURI(to.slice(site.length)); await mkdir(`${out}/${path}`, {recursive: true}); await writeFile(`${out}/${path}index.html`, page(to)) }
await mkdir(out + '/admin', {recursive: true}); await writeFile(out + '/admin/index.html', page(site + 'admin/')); await writeFile(out + '/404.html', page(site)); console.log(`${pages.length} old addresses now lead to ${site}`)
