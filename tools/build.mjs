import {build} from 'esbuild'
import {cp, mkdir} from 'node:fs/promises'

const out = process.argv[2] || 'dist'
const shared = {bundle: true, format: 'esm', minify: true, target: ['es2022', 'safari16'], external: ['*.woff2'], legalComments: 'none'}
await mkdir(out + '/admin', {recursive: true})
await cp('public', out, {recursive: true})
await cp('src/index.html', out + '/index.html')
await cp('src/admin/index.html', out + '/admin/index.html')
await build({...shared, entryPoints: ['src/app.js', 'src/styles.css', 'src/sections.css'], outdir: out, splitting: true, chunkNames: 'cinema-[hash]'})
await build({...shared, entryPoints: ['src/admin/admin.js', 'src/admin/admin.css'], outdir: out + '/admin'})
