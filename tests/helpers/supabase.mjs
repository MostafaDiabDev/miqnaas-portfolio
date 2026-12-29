// Stands in for Supabase's web API on top of the real migrations: same tables, same policies,
// same functions. It answers only what the site and the studio ask for.
import {createHash, createPublicKey, generateKeyPairSync, randomUUID, sign} from 'node:crypto'
import {createServer} from 'node:http'
import {handler} from '../../supabase/functions/studio-api/api.js'
import {RESOURCE, database, people} from './database.mjs'

export const SECRET = 'sb_secret_test'
export const URL_ = 'https://test.supabase.co', PASSWORD = 'correct-horse-battery'
const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')
// Signed like Supabase signs them (ES256), so the server's own checks run for real.
const pair = generateKeyPairSync('ec', {namedCurve: 'P-256'}), stranger = generateKeyPairSync('ec', {namedCurve: 'P-256'}), jwk = {...createPublicKey(pair.privateKey).export({format: 'jwk'}), kid: 'test-key', alg: 'ES256', use: 'sig'}
export const signed = (claims, {forged = false} = {}) => { const head = b64({alg: 'ES256', typ: 'JWT', kid: 'test-key'}) + '.' + b64({role: 'authenticated', aal: 'aal1', aud: 'authenticated', exp: (Date.now() / 1000 | 0) + 3600, ...claims}); return head + '.' + sign('sha256', Buffer.from(head), {key: (forged ? stranger : pair).privateKey, dsaEncoding: 'ieee-p1363'}).toString('base64url') }
const cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range'}
const ident = v => { if (!/^[a-z_]+$/.test(v)) throw Error('bad name ' + v); return v }
const name = id => Object.keys(people).find(k => people[k] === id)

export async function supabase(options) {
  const s = await database(options), files = new Map(), log = []
  const state = {down: false, base: URL_, slow: 0, files, log, ...s}, token = (id, aal = 'aal1') => signed({iss: state.base + '/auth/v1', sub: id, aal})
  const passwords = new Map(), clients = new Map(), asks = new Map(), codes = new Map(), grants = new Map()        // the OAuth part
  const sets = new Set((await s.db.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname = 'public' and proretset`)).rows.map(r => r.proname))
  const factors = async id => (await s.db.query('select * from auth.mfa_factors where user_id = $1', [id])).rows.map(f => ({id: 'factor-1', factor_type: 'totp', status: f.status}))
  const user = async id => ({id, aud: 'authenticated', email: name(id) + '@miqnaas.test', factors: await factors(id)})
  const session = async (id, aal) => ({access_token: token(id, aal), token_type: 'bearer', expires_in: 3600, refresh_token: id + '|' + (aal || 'aal1'), user: await user(id)})

  function where(params, args) {
    const out = [], arg = v => '$' + args.push(v), one = (col, op) => {
      const field = col.includes('->>') ? `${ident(col.split('->>')[0])}->>'${ident(col.split('->>')[1])}'` : ident(col)
      if (op === 'is.null') return `${field} is null`
      if (op === 'not.is.null') return `${field} is not null`
      const [, kind, value] = op.match(/^(eq|neq|ilike)\.([\s\S]*)$/)
      return kind === 'ilike' ? `${field} ilike ${arg(value.replace(/^"|"$/g, ''))}` : `${field}::text ${kind === 'eq' ? '=' : '<>'} ${arg(value)}`
    }
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue
      out.push(k === 'or' ? '(' + [...v.slice(1, -1).matchAll(/([a-z_]+)\.(ilike\."[^"]*")/g)].map(m => one(m[1], m[2])).join(' or ') + ')' : one(k, v))
    }
    return out.length ? ' where ' + out.join(' and ') : ''
  }
  const value = v => v && typeof v === 'object' ? JSON.stringify(v) : v

  async function answer(method, url, headers, body) {
    const p = url.pathname, json = () => JSON.parse(body.toString() || '{}'), auth = (headers.authorization || '').split(' ')[1] || '', claims = auth.includes('.') ? JSON.parse(Buffer.from(auth.split('.')[1], 'base64url')) : null
    const who = headers.apikey === SECRET ? 'service' : claims?.sub ? name(claims.sub) : 'visitor', aal = {aal: claims?.aal, client: claims?.client_id, aud: claims?.client_id ? claims.aud : '', headers: Object.fromEntries(['x-request-id', 'cf-connecting-ip'].filter(k => headers[k]).map(k => [k, headers[k]]))}
    // ---- accounts
    if (p === '/auth/v1/token') {
      const b = json()
      if (url.searchParams.get('grant_type') === 'refresh_token') { const [id, level] = b.refresh_token.split('|'); return [200, await session(id, level)] }
      const role = b.email.split('@')[0]; if ((await s.db.query('select 1 from auth.users where email = $1 and banned_until > now()', [b.email])).rows.length) return [400, {code: 'user_banned', msg: 'User is banned'}]
      return people[role] && b.password === (passwords.get(people[role]) || PASSWORD) ? [await s.db.query('update auth.users set last_sign_in_at = now() where id = $1', [people[role]]) && 200, await session(people[role])] : [400, {code: 'invalid_credentials', msg: 'Invalid login credentials'}]
    }
    if (p === '/functions/v1/studio-api') {
      const inner = async (address, o = {}) => { const u = new URL(address), [status, body, type] = await answer(o.method || 'GET', u, Object.fromEntries(Object.entries(o.headers || {}).map(([k, v]) => [k.toLowerCase(), v])), Buffer.from(o.body || '')); return new Response([204, 304].includes(status) ? null : type ? body : JSON.stringify(body), {status, headers: {'content-type': type || 'application/json'}}) }
      const r = await handler({url: state.base, key: 'public', secret: SECRET, origins: state.origins || [headers.origin], fetch: inner})(new Request(state.base + p, {method, headers: Object.fromEntries(['origin', 'authorization', 'content-type'].filter(k => headers[k]).map(k => [k, headers[k]])), body: ['GET', 'OPTIONS'].includes(method) ? undefined : body}))
      return [r.status, r.status === 204 ? null : await r.json()]
    }
    if (p === '/auth/v1/invite') { if (who !== 'service') return [401, {}]; const {email} = json(); if ((await s.db.query('select 1 from auth.users where email = $1', [email])).rows.length) return [422, {code: 'email_exists', msg: 'exists'}]; const id = randomUUID(); await s.db.query('insert into auth.users (id, email, invited_at) values ($1, $2, now())', [id, email]); people[email.split('@')[0]] = id; log.push(['invite', email, url.searchParams.get('redirect_to')]); return [200, {id, email}] }
    const account = p.match(/^\/auth\/v1\/admin\/users\/([0-9a-f-]+)$/)
    if (account) { if (who !== 'service') return [403, {}]; if (method === 'DELETE') await s.db.query('delete from auth.users where id = $1', [account[1]]); else await s.db.query('update auth.users set banned_until = $2 where id = $1', [account[1], json().ban_duration === 'none' ? null : new Date(Date.now() + 1e12)]); return [200, {id: account[1]}] }
    if (p.endsWith('/jwks.json')) return [200, {keys: [jwk]}]
    // ---- OAuth 2.1 the way Supabase documents it: registration, PKCE, consent on our own page, tokens with client_id
    if (p.startsWith('/.well-known/oauth-authorization-server')) return [200, {issuer: state.base + '/auth/v1', authorization_endpoint: state.base + '/auth/v1/oauth/authorize', token_endpoint: state.base + '/auth/v1/oauth/token', registration_endpoint: state.base + '/auth/v1/oauth/clients/register', response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['openid', 'email', 'profile']}]
    if (p === '/auth/v1/oauth/clients/register') { const b = json(), id = randomUUID(); clients.set(id, b); return [201, {...b, client_id: id}] }
    if (p === '/auth/v1/oauth/authorize') { const g = k => url.searchParams.get(k), id = randomUUID(); if (g('code_challenge_method') !== 'S256' || !clients.get(g('client_id'))?.redirect_uris.includes(g('redirect_uri'))) return [400, {error: 'invalid_request'}]; asks.set(id, {client: g('client_id'), to: g('redirect_uri'), challenge: g('code_challenge'), state: g('state'), scope: g('scope') || 'email'}); return [302, null, null, {location: state.consent + '?authorization_id=' + id}] }
    const ask = p.match(/^\/auth\/v1\/oauth\/authorizations\/([0-9a-f-]+)(\/consent)?$/)
    if (ask) {
      const a = asks.get(ask[1]); if (!a || !claims) return [404, {code: 'oauth_authorization_not_found', msg: 'not found'}]
      if (!ask[2]) return [200, {authorization_id: ask[1], redirect_uri: a.to, client: {id: a.client, name: clients.get(a.client).client_name, uri: '', logo_uri: ''}, user: {id: claims.sub, email: 'x'}, scope: a.scope}]
      asks.delete(ask[1]); const back = new URL(a.to); if (a.state) back.searchParams.set('state', a.state)
      if (json().action === 'approve') { const code = randomUUID(); codes.set(code, {...a, user: claims.sub}); back.searchParams.set('code', code) } else back.searchParams.set('error', 'access_denied')
      return [200, {redirect_url: back.href}]
    }
    if (p === '/auth/v1/user/oauth/grants') { if (method === 'DELETE') { grants.delete(claims.sub + url.searchParams.get('client_id')); return [204, null] } return [200, []] }
    if (p === '/auth/v1/oauth/token') {
      const b = new URLSearchParams(body.toString()), issue = async (user, client) => { const refresh = randomUUID(); grants.set(user + client, refresh); const {h} = (await s.db.query('select public.access_token_hook($1) h', [JSON.stringify({user_id: user, claims: {iss: state.base + '/auth/v1', sub: user, client_id: client, aud: 'authenticated'}})])).rows[0]; return [200, {access_token: signed(h.claims), token_type: 'bearer', expires_in: 3600, refresh_token: user + '|' + client + '|' + refresh, scope: 'email'}] }
      if (b.get('grant_type') === 'refresh_token') { const [user, client, key] = b.get('refresh_token').split('|'); return grants.get(user + client) === key ? issue(user, client) : [400, {error: 'invalid_grant'}] }
      const c = codes.get(b.get('code')); codes.delete(b.get('code')); return c && createHash('sha256').update(b.get('code_verifier') || '').digest('base64url') === c.challenge && c.to === b.get('redirect_uri') ? issue(c.user, c.client) : [400, {error: 'invalid_grant'}]
    }
    if (p === '/auth/v1/user') {
      if (!claims) return [401, {}]
      if (method === 'PUT' && typeof json().password === 'string') { passwords.set(claims.sub, json().password); log.push(['password_updated', name(claims.sub)]) }
      return [200, await user(claims.sub)]
    }
    if (p === '/auth/v1/recover') { log.push(['recover', json().email, url.searchParams.get('redirect_to')]); return [200, {}] }
    if (p.endsWith('/challenge')) return [200, {id: 'challenge-1', type: 'totp', expires_at: 0}]
    if (p.endsWith('/verify') && p.includes('/factors/')) return json().code === '123456' ? [200, await session(claims.sub, 'aal2')] : [422, {code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered'}]
    if (p.startsWith('/auth/')) return [204, null]
    // ---- files
    if (p.startsWith('/storage/v1/object')) {
      const path = decodeURIComponent(p.slice(18)).replace(/^\//, '')
      if (method === 'GET' && path.startsWith('media-private/')) { const found = await s.as(who, `select name from storage.objects where bucket_id = 'media-private' and name = $1`, [path.slice(14)], aal), f = files.get(path); return found.length && f ? [200, f.data, f.type] : [400, {statusCode: '404', error: 'not_found', message: 'Object not found'}] }
      if (method === 'GET') { const key = path.replace(/^(public|sign)\//, ''), file = files.get(key); if (!file || path.startsWith('public/') && key.startsWith('media-private') || path.startsWith('sign/') && url.searchParams.get('token') !== 'signed') return [400, {error: 'not found'}]; return [200, file.data, file.type] }
      try {
        if (path === 'copy') { const b = json(), from = files.get(`${b.bucketId}/${b.sourceKey}`); await s.as(who, 'insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)', [b.destinationBucket, b.destinationKey, JSON.stringify({mimetype: from.type, size: from.data.length})], aal); files.set(`${b.destinationBucket}/${b.destinationKey}`, from); return [200, {Key: b.destinationKey}] }
        if (path.startsWith('sign/')) { const bucket = path.slice(5), can = new Set((await s.as(who, 'select name from storage.objects where bucket_id = $1', [bucket], aal)).map(r => r.name)); return [200, json().paths.map(x => can.has(x) ? {path: x, signedURL: `/object/sign/${bucket}/${x}?token=signed`, error: null} : {path: x, signedURL: null, error: 'denied'})] }
        const [bucket, ...rest] = path.split('/')
        if (method === 'DELETE') { for (const x of json().prefixes) if ((await s.as(who, 'delete from storage.objects where bucket_id = $1 and name = $2 returning id', [bucket, x], aal)).length) files.delete(bucket + '/' + x); return [200, []] }
        const type = headers['content-type'] || '', form = type.startsWith('multipart') ? await new Response(body, {headers: {'content-type': type}}).formData() : null, file = form ? [...form.values()].find(x => typeof x !== 'string') : null
        const data = file ? Buffer.from(await file.arrayBuffer()) : body, mime = file ? file.type : type
        await s.as(who, 'insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)', [bucket, rest.join('/'), JSON.stringify({mimetype: mime, size: data.length})], aal)
        files.set(path, {data, type: mime})
        return [200, {Id: '1', Key: path}]
      } catch (e) { return [e.code === '42501' ? 403 : 400, {statusCode: '403', error: 'Unauthorized', message: e.message}] }
    }
    // ---- data
    try {
      if (p.startsWith('/rest/v1/rpc/')) {
        const fn = ident(p.slice(13)), b = json(), keys = Object.keys(b).map(ident), list = keys.map((k, i) => `${k} => $${i + 1}`).join(', '), args = keys.map(k => Array.isArray(b[k]) ? b[k] : value(b[k]))
        log.push([fn, who])
        const rows = await s.as(who, sets.has(fn) ? `select * from public.${fn}(${list})` : `select public.${fn}(${list}) as out`, args, aal)
        return sets.has(fn) ? [200, rows] : rows[0].out === null || rows[0].out === '' ? [204, null] : [200, rows[0].out]
      }
      const table = ident(p.slice(9)), args = [], params = [...url.searchParams]
      if (method === 'POST') { const b = json(), keys = Object.keys(b).map(ident); return [201, await s.as(who, `insert into ${table} (${keys}) values (${keys.map((_, i) => '$' + (i + 1))}) on conflict (${keys[0]}) do update set ${keys.map(k => `${k} = excluded.${k}`)} returning *`, keys.map(k => value(b[k])), aal)] }
      if (method === 'PATCH') { const b = json(), keys = Object.keys(b).map(ident), put = keys.map(k => `${k} = $${args.push(value(b[k]))}`), w = where(params, args); return [200, await s.as(who, `update ${table} set ${put}${w} returning *`, args, aal)] }
      const w = where(params, args)
      if (method === 'DELETE') return [200, await s.as(who, `delete from ${table}${w} returning *`, args, aal)]
      const order = (url.searchParams.get('order') || '').split(',').filter(Boolean).map(o => { const [c, d] = o.split('.'); return `${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}` }).join(', ')
      const rows = await s.as(who, `select * from ${table}${w}${order ? ' order by ' + order : ''} limit ${Number(url.searchParams.get('limit')) || 1000} offset ${Number(url.searchParams.get('offset')) || 0}`, args, aal)
      const total = /count=exact/.test(headers.prefer || '') ? (await s.as(who, `select count(*)::int n from ${table}${w}`, args, aal))[0].n : '*'
      return [200, rows, null, {'content-range': `0-${rows.length}/${total}`}]
    } catch (e) {
      const status = /^PT\d{3}$/.test(e.code) ? Number(e.code.slice(2)) : e.code === '42501' ? (who === 'visitor' ? 401 : 403) : 400
      return [status, {code: e.code, message: e.message, details: e.detail || null, hint: null}]
    }
  }
  /** For context.route(): everything the page sends to Supabase ends here. */
  state.route = async route => {
    const q = route.request(), url = new URL(q.url())
    if (q.method() === 'OPTIONS') return route.fulfill({status: 200, headers: cors})
    if (state.down) return route.abort()
    const [status, body, type, more] = await answer(q.method(), url, q.headers(), q.postDataBuffer() || Buffer.alloc(0))
    await route.fulfill({status, headers: {...cors, 'content-type': type || 'application/json', ...more}, body: q.method() === 'HEAD' || body === null ? '' : type ? body : JSON.stringify(body)})
  }
  /** The same answers over real HTTP, for the server's tests. */
  state.listen = async () => {
    const http = createServer(async (q, r) => {
      const parts = []; for await (const x of q) parts.push(x)
      if (state.down) return q.socket.destroy()
      if (state.slow) await new Promise(x => setTimeout(x, state.slow))
      if (q.method === 'OPTIONS') { r.writeHead(200, cors); return r.end() }
      const [status, body, type, more] = await answer(q.method, new URL(q.url, state.base), q.headers, Buffer.concat(parts))
      r.writeHead(status, {...cors, 'content-type': type || 'application/json', ...more}); r.end(q.method === 'HEAD' || body === null ? '' : type ? body : JSON.stringify(body))
    })
    await new Promise(r => http.listen(0, '127.0.0.1', r)); state.base = 'http://127.0.0.1:' + http.address().port; state.stop = () => { http.closeAllConnections(); http.close() }; return state.base
  }
  return state
}
