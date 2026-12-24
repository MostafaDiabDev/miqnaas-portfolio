// The published site, as one snapshot. Before anything is shown, the database confirms that this snapshot
// is still the current one. If it cannot be asked, nothing from the CMS is shown: something may have been
// withdrawn, and only the database knows. So there is no saved copy to fall back on, on purpose.
import {pages, shells} from '../src/studio/page.js'
import {siteFrom} from '../src/studio/render.js'
import shellHtml from '../src/index.html'
import {log} from './log.js'

const shell = shells(shellHtml)
const TRUST = 1000                       // ms one confirmation counts for, on the same server instance
let memory = null, asking = null

const unavailable = why => Object.assign(Error(why), {code: 'unavailable'})
/** Asked twice at most, quickly: a short hiccup is not an outage. Never answered from a cache on the way. */
async function ask(env, path, options = {}, tries = 2) {
  for (let i = 1; ; i++) try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {...options, cache: 'no-store', headers: {apikey: env.SUPABASE_KEY, 'content-type': 'application/json'}, signal: AbortSignal.timeout(2500)})
    if (!r.ok) throw Error('database ' + r.status)
    return await r.json()
  } catch (e) { if (i >= tries) throw e }
}
const complete = s => Number.isInteger(s?.version) && s.settings && s.rows?.some(r => r.kind === 'page' && r.key === 'home') && ['theme', 'header', 'footer'].every(k => s.rows.some(r => r.kind === 'global' && r.key === k))

function open(snapshot, stamp, env) {
  const cms = siteFrom(snapshot.rows)
  return {snapshot, stamp, cms, version: snapshot.version, html: new Map(), redirects: new Map(snapshot.redirects.map(x => [x.source, x])),
    site: pages(cms, {shell, site: env.SITE_URL, storage: env.SUPABASE_URL, settings: snapshot.settings, delivery: '/media/', lists: true})}
}
async function refresh(env) {
  try {
    const at = Date.now()                // counted from before the question, so an answer is never trusted for longer than it is true
    // The time is compared too: after a restored backup the same number can stand for different content.
    const state = async () => { const [s] = await ask(env, 'site_state?select=version,changed_at'); if (!s) throw Error('no version'); return `${s.version}/${s.changed_at}` }
    let stamp = await state()
    for (let i = 0; memory?.stamp !== stamp; i++) {
      const snapshot = await ask(env, 'rpc/site_snapshot', {method: 'POST', body: '{}'}), after = await state()
      if (!complete(snapshot)) throw Error('incomplete snapshot')
      if (after === stamp && String(snapshot.version) === stamp.split('/')[0]) memory = open(snapshot, stamp, env)
      else if (i > 3) throw Error('content keeps changing')
      stamp = after                      // something was published or withdrawn in between: read again
    }
    memory.confirmed = at
    return memory
  } catch (e) { memory = null; log('error', 'content_unconfirmed', {error: String(e.message).slice(0, 120)}); throw unavailable('content cannot be confirmed') }
}
/** fresh: do not count a confirmation from a moment ago. Used before saying "not found" and right after publishing. */
export function load(env, fresh = false) {
  if (!fresh && memory && Date.now() - memory.confirmed < TRUST) return Promise.resolve(memory)
  if (!fresh && asking) return asking
  const run = refresh(env).finally(() => { if (asking === run) asking = null })
  return asking = run
}
export {shell, shellHtml}
