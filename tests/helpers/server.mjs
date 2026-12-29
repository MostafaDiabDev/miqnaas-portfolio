// The real server in Cloudflare's own runtime (workerd), talking to the stand-in for Supabase.
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {supabase} from './supabase.mjs'

const root = new URL('../../', import.meta.url).pathname
const freePort = () => new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => r(port)) }) })
export async function platform({db, vars = {}, env,  folder = 'test-output/server-' + process.pid} = {}) {
  process.env.WRANGLER_SEND_METRICS = 'false'; process.env.WRANGLER_LOG = 'none'; process.env.WRANGLER_HIDE_BANNER = 'true'
  const {unstable_startWorker} = await import('wrangler'), port = await freePort(), site = `http://localhost:${port}/`, api = await supabase({mcp: false, ...db}), base = await api.listen()
  await api.db.query(`update private.platform_config set value = $1 where key = 'mcp_resource'`, [site + 'mcp']); await api.db.query(`update private.platform_config set value = 'private' where key = 'media_delivery'`); api.consent = site + 'admin/'
  if (folder) execFileSync('node', ['tools/build.mjs', folder], {cwd: root, env: {...process.env, TARGET: 'server', SITE_URL: site, SUPABASE_URL: base, SUPABASE_KEY: 'local-public-key'}})
  const start = () => unstable_startWorker({config: root + 'wrangler.jsonc', ...(env ? {env} : {}), assets: root + folder, bindings: Object.fromEntries(Object.entries({SITE_URL: site, SUPABASE_URL: base, ENVIRONMENT: 'local', ...vars}).map(([k, value]) => [k, {type: 'plain_text', value}])), dev: {server: {port, hostname: 'localhost'}, watch: false, persist: folderFor(port), logLevel: 'none', inspector: false}})
  const state = {api, site, port, base}
  // "ready" comes a little early on a busy machine. Wait until pages and files really arrive, so a cold start is not mistaken for a fault.
  const warm = async () => { for (const end = Date.now() + 40000; ;) { try { const all = await Promise.all(['healthz', 'admin/', 'admin/admin.js', 'app.js'].map(p => fetch(site + p, {signal: AbortSignal.timeout(8000)}).then(async r => { await r.arrayBuffer(); return r.status }))); if (all.every(s => s < 500)) return } catch {} if (Date.now() > end) throw Error('The server did not start'); await new Promise(r => setTimeout(r, 300)) } }
  state.worker = await start(); await state.worker.ready; await warm()
  state.restart = async () => { await state.worker.dispose(); state.worker = await start(); await state.worker.ready }        // a fresh instance: nothing in memory, the store kept
  state.get = (path, options) => fetch(site + path, {redirect: 'manual', ...options})
  state.close = async () => { await state.worker.dispose(); api.stop(); await api.db.close() }
  return state
}
const folderFor = port => root + 'test-output/store-' + port
