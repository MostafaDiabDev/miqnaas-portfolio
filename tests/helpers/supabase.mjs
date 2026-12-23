// Stands in for Supabase's web API on top of the real migrations: same tables, same policies,
// same functions. It answers only what the site and the studio ask for.
import {database, people} from './database.mjs'

export const URL_ = 'https://test.supabase.co', PASSWORD = 'correct-horse-battery'
const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')
const token = (id, aal = 'aal1') => [b64({alg: 'HS256', typ: 'JWT'}), b64({sub: id, aal, role: 'authenticated', exp: (Date.now() / 1000 | 0) + 3600}), 'x'].join('.')
const cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range'}
const ident = v => { if (!/^[a-z_]+$/.test(v)) throw Error('bad name ' + v); return v }
const name = id => Object.keys(people).find(k => people[k] === id)

export async function supabase(options) {
  const s = await database(options), files = new Map(), log = []
  const state = {down: false, files, log, ...s}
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
    const who = claims?.sub ? name(claims.sub) : 'visitor', aal = claims?.aal
    // ---- accounts
    if (p === '/auth/v1/token') {
      const b = json()
      if (url.searchParams.get('grant_type') === 'refresh_token') { const [id, level] = b.refresh_token.split('|'); return [200, await session(id, level)] }
      const role = b.email.split('@')[0]
      return people[role] && b.password === PASSWORD ? [200, await session(people[role])] : [400, {code: 'invalid_credentials', msg: 'Invalid login credentials'}]
    }
    if (p === '/auth/v1/user') return claims ? [200, await user(claims.sub)] : [401, {}]
    if (p === '/auth/v1/recover') { log.push(['recover', json().email, url.searchParams.get('redirect_to')]); return [200, {}] }
    if (p.endsWith('/challenge')) return [200, {id: 'challenge-1', type: 'totp', expires_at: 0}]
    if (p.endsWith('/verify') && p.includes('/factors/')) return json().code === '123456' ? [200, await session(claims.sub, 'aal2')] : [422, {code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered'}]
    if (p.startsWith('/auth/')) return [204, null]
    // ---- files
    if (p.startsWith('/storage/v1/object')) {
      const path = decodeURIComponent(p.slice(18)).replace(/^\//, '')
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
  return state
}
