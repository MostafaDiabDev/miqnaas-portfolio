// What the screens share: who is signed in, the operations, and small caches.
export const env = {db: null, ops: null, user: null, role: null, permissions: [], can: p => env.permissions.includes(p), go: hash => { location.hash = hash }, leave: null}
const cache = {}
/** Loaded once, until something changes it. */
export const cached = (key, load) => cache[key] ||= load().catch(e => { delete cache[key]; throw e })
export const forget = (...keys) => (keys.length ? keys : Object.keys(cache)).forEach(k => delete cache[k])
export const items = kind => cached('items:' + kind, () => env.ops.list_items(kind))
export const team = () => cached('team', async () => new Map((await env.ops.list_team()).map(x => [x.user_id, x])))
/** Media with a url that works for drafts too. */
export const media = () => cached('media', async () => {
  const list = await env.ops.list_media(), signed = await env.ops.sign_media(list.filter(m => m.source === 'storage' && !m.public_path))
  return list.map(m => ({...m, url: signed[m.id] || env.ops.media_url(m)}))
})
