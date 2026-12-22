import {build} from 'esbuild'
import {cp, rm} from 'node:fs/promises'
await rm('dist', {recursive: true, force: true})
await cp('public', 'dist', {recursive: true})
await cp('src/index.html', 'dist/index.html')
await build({
  entryPoints: ['src/app.js', 'src/styles.css'], outdir: 'dist', bundle: true, splitting: true, format: 'esm', minify: true,
  target: ['es2022', 'safari16'], external: ['*.woff2'], chunkNames: 'cinema-[hash]', legalComments: 'none',
})
