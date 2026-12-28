// The few things the studio needs a privileged key for: inviting, pausing and restoring accounts, and
// looking inside an uploaded file. The key stays inside Supabase. Who may do what is still decided by the
// database, asked with the caller's own token; an outside application (an AI assistant) is always refused.
import {matches, typeOf} from './signature.js'

const roles = ['owner', 'administrator', 'publisher', 'editor', 'sales', 'viewer'], isId = v => /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v || '')
class Refuse extends Error { constructor(status, code) { super(code); this.status = status } }

/** origins: addresses of the studio that may call this from a browser. secret: Supabase's secret key. */
export const handler = ({url, key, secret, origins, fetch = globalThis.fetch}) => async request => {
  const origin = request.headers.get('origin') || '', allowed = origins.includes(origin), cors = allowed ? {'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-request-id', 'access-control-allow-methods': 'POST', vary: 'origin'} : {vary: 'origin'}
  const answer = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), {status, headers: {...cors, 'content-type': 'application/json', 'cache-control': 'no-store'}})
  if (request.method === 'OPTIONS') return answer(allowed ? 204 : 403, {})
  if (origin && !allowed) return answer(403, {message: 'origin_not_allowed'})
  if (request.method !== 'POST') return answer(405, {message: 'method'})
  const [, token] = (request.headers.get('authorization') || '').match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/) || []
  if (!token) return answer(401, {message: 'not_allowed'})
  const admin = {apikey: secret, ...(secret.startsWith('sb_') ? {} : {authorization: 'Bearer ' + secret}), 'content-type': 'application/json'}, mine = {apikey: key, authorization: 'Bearer ' + token, 'content-type': 'application/json'}
  const send = async (path, headers, method = 'POST', body) => { const r = await fetch(url + path, {method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(12000)}), text = await r.text(); let data = null; try { data = JSON.parse(text) } catch {} return {ok: r.ok, status: r.status, data} }
  const rpc = async (name, args, headers = mine) => { const r = await send('/rest/v1/rpc/' + name, headers, 'POST', args); if (!r.ok) throw new Refuse(r.status >= 500 ? 502 : r.status, /^[a-z_]+$/.test(r.data?.message || '') ? r.data.message : 'not_allowed'); return r.data }
  const may = async permission => { const a = await rpc('my_access', {}); if (!a?.permissions?.includes(permission)) throw new Refuse(403, 'not_allowed') }
  const person = async () => { const r = await send('/auth/v1/user', mine, 'GET'); if (!r.ok || !r.data?.id) throw new Refuse(401, 'not_allowed'); return r.data.id }

  const actions = {
    async invite({email, role, back}) {
      email = String(email || '').trim().toLowerCase(); await may('users.manage')
      if (!/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) || email.length > 200) throw new Refuse(400, 'invalid_email'); if (!roles.includes(role)) throw new Refuse(400, 'invalid_role')
      const to = origins.some(o => String(back || '').startsWith(o + '/')) ? back : ''
      const made = await send('/auth/v1/invite' + (to ? '?redirect_to=' + encodeURIComponent(to) : ''), admin, 'POST', {email})
      if (made.status === 422 || made.status === 409) throw new Refuse(409, 'user_exists'); if (made.status === 429) throw new Refuse(429, 'mail_limit'); if (!made.ok || !isId(made.data?.id)) throw new Refuse(502, 'invite_failed')
      // The role is given with the inviter's own token. If that is refused, the new account does not stay behind.
      try { await rpc('user_set_role', {p_user: made.data.id, p_role: role}) } catch (e) { await send('/auth/v1/admin/users/' + made.data.id, admin, 'DELETE').catch(() => {}); throw e }
      return {id: made.data.id}
    },
    /** Takes the role first, which ends all access at once, then stops new sign-ins. */
    async suspend({user}) { await may('users.manage'); if (!isId(user)) throw new Refuse(400, 'not_found'); if (await person() === user) throw new Refuse(409, 'yourself'); await rpc('user_set_role', {p_user: user, p_role: null}); const r = await send('/auth/v1/admin/users/' + user, admin, 'PUT', {ban_duration: '876000h'}); if (!r.ok) throw new Refuse(502, 'account_failed'); return {} },
    async restore({user, role}) { await may('users.manage'); if (!isId(user)) throw new Refuse(400, 'not_found'); if (!roles.includes(role)) throw new Refuse(400, 'invalid_role'); const r = await send('/auth/v1/admin/users/' + user, admin, 'PUT', {ban_duration: 'none'}); if (!r.ok) throw new Refuse(502, 'account_failed'); await rpc('user_set_role', {p_user: user, p_role: role}); return {} },
    /** Reads the first bytes from storage. A file that is not what it says is archived and removed. */
    async check_media({id}) {
      await may('media.write'); if (!isId(id)) throw new Refuse(400, 'not_found')
      const found = await send(`/rest/v1/media_assets?id=eq.${id}&source=eq.storage&select=path,mime,verified_at`, mine, 'GET'), m = found.data?.[0]; if (!m) throw new Refuse(404, 'not_found'); if (m.verified_at) return {ok: true}
      const r = await fetch(`${url}/storage/v1/object/media-private/${encodeURIComponent(m.path)}`, {headers: {...admin, range: 'bytes=0-63'}, signal: AbortSignal.timeout(15000)}); if (!r.ok) throw new Refuse(502, 'storage')
      const reader = r.body.getReader(), {value} = await reader.read(); reader.cancel().catch(() => {}); const ok = typeOf(m.path) === m.mime && matches(m.path.split('.').pop(), value || new Uint8Array())
      await rpc('media_verified', {p_id: id, p_ok: ok}, admin); if (!ok) { await send('/storage/v1/object/media-private', admin, 'DELETE', {prefixes: [m.path]}); throw new Refuse(400, 'file_type') } return {ok}
    },
  }
  try {
    const text = await request.text(); if (text.length > 4000) throw new Refuse(413, 'too_large'); const {action, ...args} = JSON.parse(text); if (!Object.hasOwn(actions, action)) throw new Refuse(400, 'unknown_action')
    return answer(200, await actions[action](args))
  } catch (e) { if (!(e instanceof Refuse)) console.error('studio-api:', e.name); return answer(e.status || (e instanceof SyntaxError ? 400 : 502), {message: e instanceof Refuse ? e.message : 'failed'}) }
}
