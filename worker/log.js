// One JSON line per event, read in Cloudflare's Workers Logs. Never pass tokens, message text or personal details.
let place = {}
export const setPlace = x => { place = x }
export function log(level, event, more = {}) { (level === 'error' ? console.error : console.log)(JSON.stringify({level, event, ...place, ...more})) }
