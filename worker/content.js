// The published site, as one snapshot. Every page view first asks the database for its version number,
// so publishing and unpublishing are right at once. If the database is away, the last snapshot that was
// confirmed keeps the site up for a limited time. Bundled seed content is never used here.
import {pages, shells} from '../src/studio/page.js'
import {siteFrom} from '../src/studio/render.js'
import shellHtml from '../src/index.html'
import {log} from './log.js'

const shell = shells(shellHtml), KEY = 'published'
const TRUST = 1000                       // ms a version answer may be reused by the same server instance
const STALE = 24 * 3600e3                // how long the last confirmed content may stand in for the database
const SAVE = 3600e3                      // the stored copy is confirmed at least this often
let memory = null, asking = null

const ask = (env, path, options = {}) => fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {...options, headers: {apikey: env.SUPABASE_KEY, 'content-type': 'application/json'}, signal: AbortSignal.timeout(4000)}).then(async r => { if (!r.ok) throw Error('database ' + r.status); return r.json() })
const complete = s => Number.isInteger(s?.version) && s.settings && s.rows?.some(r => r.kind === 'page' && r.key === 'home') && ['theme', 'header', 'footer'].every(k => s.rows.some(r => r.kind === 'global' && r.key === k))

function open(snapshot, env, confirmed) {
  const cms = siteFrom(snapshot.rows)
  return {snapshot, cms, version: snapshot.version, confirmed, html: new Map(), redirects: new Map(snapshot.redirects.map(x => [x.source, x])),
    site: pages(cms, {shell, site: env.SITE_URL, storage: env.SUPABASE_URL, settings: snapshot.settings, delivery: '/media/', lists: true})}
}
async function store(env, m) {
  try {
    const {metadata} = await env.CONTENT.getWithMetadata(KEY, 'stream')
    if (metadata?.version > m.version || metadata?.version === m.version && m.confirmed - metadata.at < SAVE) return
    await env.CONTENT.put(KEY, JSON.stringify(m.snapshot), {metadata: {version: m.version, at: m.confirmed}})
  } catch (e) { log('error', 'snapshot_not_saved', {error: e.message}) }
}
async function refresh(env, wait) {
  try {
    const [state] = await ask(env, 'site_state?select=version'), now = Date.now()
    if (!state) throw Error('no version')
    if (memory?.version !== state.version) {
      const snapshot = await ask(env, 'rpc/site_snapshot', {method: 'POST', body: '{}'})
      if (!complete(snapshot)) throw Error('incomplete snapshot')
      if (!(memory?.version > snapshot.version)) memory = open(snapshot, env, now)
    }
    memory.confirmed = now; memory.late = false
    wait(store(env, memory))
  } catch (e) {
    log('error', 'content_unreachable', {error: e.message})
    if (!memory) {
      const {value, metadata} = await env.CONTENT.getWithMetadata(KEY, 'json').catch(() => ({}))
      if (complete(value)) memory = open(value, env, metadata?.at || 0)
    }
    if (memory) memory.late = true
  }
  if (memory) memory.asked = Date.now()
  if (!memory || Date.now() - memory.confirmed > STALE) throw Object.assign(Error('no content'), {code: 'unavailable'})
  return memory
}
/** fresh: do not reuse an answer from a moment ago. Used before saying "not found" and right after publishing. */
export function load(env, wait, fresh = false) {
  if (!fresh && memory && Date.now() - memory.asked < TRUST && Date.now() - memory.confirmed < STALE) return Promise.resolve(memory)
  if (!fresh && asking) return asking
  const run = refresh(env, wait).finally(() => { if (asking === run) asking = null })
  return asking = run
}
export {shell, shellHtml, ask}
