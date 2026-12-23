// Published content, read by the browser. Pages are already baked by the build; this only
// answers "is there something newer?" and gives up quietly, so the site never depends on it.
import {supabaseKey, supabaseUrl} from './config.js'
import {siteFrom} from './studio/render.js'

export const storageRoot = supabaseUrl.replace(/\/$/, '')
export async function published({timeout = 4000} = {}) {
  if (!storageRoot) return null
  try {
    const response = await fetch(storageRoot + '/rest/v1/published_content?select=item_id,kind,key,sort,featured_rank,data,published_at&order=sort', {headers: {apikey: supabaseKey}, signal: AbortSignal.timeout(timeout)})
    const rows = response.ok ? await response.json() : []
    return rows.some(r => r.kind === 'page' && r.key === 'home') ? siteFrom(rows) : null
  } catch { return null }
}
