// Published content, read by the browser. Pages are already baked by the build; this only
// answers "is there something newer?" and gives up quietly, so the site never depends on it.
import {supabaseKey, supabaseUrl} from './config.js'
import {siteFrom} from './studio/render.js'

export const storageRoot = supabaseUrl.replace(/\/$/, '')
const ask = (query, timeout, headers) => fetch(`${storageRoot}/rest/v1/published_content?${query}`, {headers: {apikey: supabaseKey, ...headers}, signal: AbortSignal.timeout(timeout)})
/** stamp: what the page was built from. A tiny question first; the content is only fetched when it differs. */
export async function published({stamp = '', timeout = 4000} = {}) {
  if (!storageRoot) return null
  try {
    if (stamp) {
      const latest = await ask('select=published_at&order=published_at.desc&limit=1', timeout, {Prefer: 'count=exact'}), [row] = latest.ok ? await latest.json() : []
      if (!row || `${row.published_at}/${latest.headers.get('content-range')?.split('/')[1]}` === stamp) return null
    }
    const response = await ask('select=item_id,kind,key,sort,featured_rank,data,published_at&order=sort', timeout)
    const rows = response.ok ? await response.json() : []
    return rows.some(r => r.kind === 'page' && r.key === 'home') ? siteFrom(rows) : null
  } catch { return null }
}
