// Settings the dashboard controls. The site works with these defaults if they cannot be read.
import {supabaseKey, supabaseUrl} from './config.js'

const root = supabaseUrl.replace(/\/$/, '')
const defaults = {sound_enabled: true, sound_theme: 'titanium', sound_volume: 45, sound_track: null, budgets: {ar: [], en: []}, form: null, motion: null}
let pending = null

export const settings = () => pending ||= (async () => {
  if (!root) return defaults
  try {
    const response = await fetch(root + '/rest/v1/site_settings?select=*', {headers: {apikey: supabaseKey}, signal: AbortSignal.timeout(6000)})
    const [row] = response.ok ? await response.json() : []
    return {...defaults, ...row}
  } catch { return defaults }
})()
export const trackUrl = name => name ? `${root}/storage/v1/object/public/site-audio/${encodeURIComponent(name)}` : ''
