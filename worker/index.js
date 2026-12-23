// The Miqnaas server: public pages, uploaded files, private previews, health, and the MCP endpoint.
// It holds no privileged database key. Visitors' requests use the public key, and an assistant's
// requests use that person's own token, so the database decides what each may do.
import {ask, load} from './content.js'
import {setPlace, log} from './log.js'
import {pageHeaders, secure} from './security.js'
import {serveMcp, wellKnown} from './mcp.js'
import {direct} from './token.js'
import {themeCss} from '../src/studio/render.js'

const plain = (env, status, text, more = {}) => new Response(text, {status, headers: {...secure(env), 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...more}})
const json = (env, status, body, more = {}) => new Response(JSON.stringify(body), {status, headers: {...secure(env), 'content-type': 'application/json', 'cache-control': 'no-store', ...more}})
const depth = path => '../'.repeat(path.split('/').filter(Boolean).length - (path.endsWith('/') ? 0 : 1))
const isId = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)

/** HTML is always checked with the server again (no-cache + ETag), so an unpublished page does not live on in a browser or a CDN. */
async function page(request, env, m, status, body, key) {
  const headers = {...await pageHeaders(env, themeCss(m.cms.theme, m.cms.header)), 'cache-control': 'private, no-cache', 'x-site-version': String(m.version), vary: 'accept-encoding'}
  if (m.late) headers['x-content-state'] = 'last-confirmed'
  if (env.ENVIRONMENT !== 'production') headers['x-robots-tag'] = 'noindex, nofollow'
  if (status === 200) { headers.etag = `W/"${m.version}-${env.RELEASE || 'dev'}"`; if (request.headers.get('if-none-match') === headers.etag) return new Response(null, {status: 304, headers}) }
  return new Response(request.method === 'HEAD' ? null : body, {status, headers})
}
async function visit(request, env, wait, url, path) {
  let m = await load(env, wait), hit = m.site.find(path)
  if (!hit && !m.redirects.has(path)) { m = await load(env, wait, true); hit = m.site.find(path) }        // published a moment ago?
  if (hit?.item) {
    const key = path
    if (!m.html.has(key)) { if (m.html.size > 300) m.html.clear(); m.html.set(key, m.site.page(hit.kind, hit.item, hit.locale)[1]) }
    return page(request, env, m, 200, m.html.get(key))
  }
  const slashed = path.endsWith('/') ? path : path + '/', rule = m.redirects.get(path) || m.redirects.get(slashed), to = rule?.target || hit?.move
  if (to) return new Response(null, {status: rule?.status || 301, headers: {...secure(env), location: encodeURI(to) + url.search, 'cache-control': 'no-cache'}})
  const locale = /^\/en(\/|$)/.test(path) ? 'en' : 'ar'
  return page(request, env, m, 404, m.site.missing(locale, depth(path)))
}
/** An uploaded file, only while published content uses it. The bucket itself stays private. */
async function media(request, env, wait, path) {
  const [, id, ext] = path.match(/^\/media\/([0-9a-f-]{36})\.([a-z0-9]{2,5})$/) || []
  if (!id || !isId(id)) return plain(env, 404, 'Not found')
  const file = async fresh => (await load(env, wait, fresh)).cms.media[id], m = await file() || await file(true)
  if (m?.source !== 'storage' || m.path.split('.').pop() !== ext) return plain(env, 404, 'Not found')
  return stored(request, env, `${env.SUPABASE_URL}/storage/v1/object/media-private/${encodeURIComponent(m.path)}`, {apikey: env.SUPABASE_KEY}, 'private, max-age=3600')
}
const types = /^(image\/(jpeg|png|webp|avif|gif)|video\/(mp4|webm)|audio\/(mpeg|mp4|ogg|wav)|model\/gltf-binary)$/
async function stored(request, env, address, headers, cache) {
  const range = request.headers.get('range'), r = await fetch(address, {headers: {...headers, ...(range ? {range} : {})}, signal: AbortSignal.timeout(20000)})
  if (!r.ok && r.status !== 416) return plain(env, r.status >= 500 ? 502 : 404, 'Not found')
  const type = (r.headers.get('content-type') || '').split(';')[0], out = {...secure(env), 'content-type': types.test(type) ? type : 'application/octet-stream', 'cache-control': cache, 'content-security-policy': "default-src 'none'; sandbox", 'accept-ranges': 'bytes'}
  for (const k of ['content-length', 'content-range', 'etag', 'last-modified']) if (r.headers.get(k)) out[k] = r.headers.get(k)
  return new Response(request.method === 'HEAD' ? null : r.body, {status: r.status, headers: out})
}
/** /preview/<token>/ shows one saved version of a draft. Never cached, never indexed, ends by time or by hand. */
async function preview(request, env, wait, path) {
  const [, token, file] = path.match(/^\/preview\/([0-9a-f]{64})\/(?:media\/([0-9a-f-]{36}))?$/) || [], hidden = {'x-robots-tag': 'noindex, nofollow, noarchive', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store, private'}
  if (!token) return plain(env, 404, 'Not found', hidden)
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/preview_open`, {method: 'POST', headers: {apikey: env.SUPABASE_KEY, 'content-type': 'application/json'}, body: JSON.stringify({p_token: token}), signal: AbortSignal.timeout(6000)})
  if (r.status === 410) return plain(env, 410, 'انتهت صلاحية رابط المعاينة. This preview link has ended.', hidden)
  if (!r.ok) return plain(env, r.status === 404 ? 404 : 502, r.status === 404 ? 'Not found' : 'Unavailable', hidden)
  const p = await r.json()
  if (file) {
    const link = p.links?.[file]                                              // made by the person who created the preview; only our own storage is ever fetched
    if (!link || !link.startsWith(env.SUPABASE_URL + '/storage/v1/object/sign/media-private/')) return plain(env, 404, 'Not found', hidden)
    const out = await stored(request, env, link, {}, 'no-store, private'); for (const [k, v] of Object.entries(hidden)) out.headers.set(k, v); return out
  }
  const {snapshot} = await load(env, wait), {siteFrom} = await import('../src/studio/render.js'), {pages} = await import('../src/studio/page.js'), {shell} = await import('./content.js')
  const rows = snapshot.rows.filter(x => x.item_id !== p.item_id); rows.push({item_id: p.item_id, kind: p.kind, key: p.key, sort: p.sort, featured_rank: p.featured_rank, published_at: '', data: {...p.data, media: p.media}})
  const cms = siteFrom(rows), site = pages(cms, {shell, site: env.SITE_URL, storage: env.SUPABASE_URL, settings: snapshot.settings, delivery: '/media/'}), locale = new URL(request.url).searchParams.get('lang') === 'en' ? 'en' : 'ar'
  const own = ['page', 'project', 'service', 'article'].includes(p.kind), item = own ? cms.items[p.kind].find(x => x.id === p.item_id) : cms.items.page.find(x => x.key === 'home')      // theme, header, footer: seen on the homepage
  const blobs = Object.fromEntries(Object.keys(p.links || {}).map(id => [id, `/preview/${token}/media/${id}`]))
  const [, body] = site.page(own ? p.kind : 'page', item, locale, {root: '/', preview: true, blobs})
  return new Response(body.replace('"server":true', () => `"server":true,"blobs":${JSON.stringify(blobs)}`), {headers: {...await pageHeaders(env, themeCss(cms.theme, cms.header)), ...hidden}})
}
/** Called by the studio right after publishing: reads the new version now and saves it as the fallback copy. */
async function refreshNow(request, env, wait) {
  if (request.method !== 'POST') return plain(env, 405, 'Method not allowed', {allow: 'POST'})
  if (!await direct(request, env)) return json(env, 401, {error: 'not_allowed'})
  const m = await load(env, wait, true)
  if (m.late) { log('error', 'refresh_failed'); return json(env, 503, {error: 'database', version: m.version}) }
  return json(env, 200, {version: m.version})
}
/** Real-user speed: three numbers and the path, no identity. Written to the log only. */
async function vitals(request, env) {
  if (request.method !== 'POST' || request.headers.get('origin') !== new URL(env.SITE_URL).origin && env.ENVIRONMENT !== 'local') return plain(env, 404, 'Not found')
  const v = JSON.parse((await request.text()).slice(0, 600)), n = k => Number.isFinite(v[k]) ? Math.round(v[k] * 1000) / 1000 : undefined
  log('info', 'vitals', {path: String(v.path || '').slice(0, 120), lcp: n('lcp'), cls: n('cls'), inp: n('inp'), narrow: Boolean(v.narrow)}); return new Response(null, {status: 204, headers: secure(env)})
}
async function ready(env, wait) {
  const out = {release: env.RELEASE || 'dev', environment: env.ENVIRONMENT}, missing = ['SUPABASE_URL', 'SUPABASE_KEY', 'SITE_URL', 'ENVIRONMENT', 'CONTENT', 'ASSETS'].filter(k => !env[k])
  if (missing.length) return json(env, 503, {...out, ready: false, missing})
  try { const m = await load(env, wait, true); return json(env, m.late ? 503 : 200, {...out, ready: !m.late, content: m.late ? 'last-confirmed' : 'live', version: m.version}) } catch { return json(env, 503, {...out, ready: false, content: 'none'}) }
}

async function route(request, env, ctx) {
  const url = new URL(request.url), wait = p => ctx.waitUntil(p), home = new URL(env.SITE_URL)
  if (url.pathname === '/healthz') return json(env, 200, {ok: true, release: env.RELEASE || 'dev'})
  if (url.pathname === '/readyz') return ready(env, wait)
  if (env.ENVIRONMENT === 'production' && url.host !== home.host) return Response.redirect(home.origin + url.pathname + url.search, 301)      // www, old names
  const auth = wellKnown(request, env, url); if (auth) return auth
  if (url.pathname === '/mcp') return serveMcp(request, env, ctx)
  if (url.pathname === '/api/refresh') return refreshNow(request, env, wait)
  if (url.pathname === '/api/vitals') return vitals(request, env)
  if (!['GET', 'HEAD'].includes(request.method)) return plain(env, 405, 'Method not allowed', {allow: 'GET, HEAD'})
  let path
  try { path = decodeURIComponent(url.pathname) } catch { return plain(env, 400, 'Bad address') }
  if (/[\0-\x1f\\]|\/\/|\/\.\.?(\/|$)/.test(path)) return plain(env, 400, 'Bad address')
  if (path === '/admin') return Response.redirect(url.origin + '/admin/' + url.search, 301)
  if (path === '/admin/') return env.ASSETS.fetch(new Request(url.origin + '/admin/index.html', request))
  if (path === '/wing.glb') {
    const r = await env.ASSETS.fetch(new URL('/wing.glb.gz', url)), headers = {...secure(env), 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=86400', vary: 'accept-encoding'}
    if (!r.ok) return plain(env, 404, 'Not found')
    return /\bgzip\b/.test(request.headers.get('accept-encoding') || '') ? new Response(r.body, {encodeBody: 'manual', headers: {...headers, 'content-encoding': 'gzip'}}) : new Response(r.body.pipeThrough(new DecompressionStream('gzip')), {headers})
  }
  if (path.startsWith('/media/')) return media(request, env, wait, path)
  if (path.startsWith('/preview/')) return preview(request, env, wait, path)
  if (path === '/robots.txt') return plain(env, 200, env.ENVIRONMENT === 'production' ? `User-agent: *\nDisallow: /admin/\nDisallow: /preview/\nDisallow: /api/\nSitemap: ${env.SITE_URL}sitemap.xml\n` : 'User-agent: *\nDisallow: /\n', {'cache-control': 'public, max-age=3600'})
  if (path === '/sitemap.xml') { const m = await load(env, wait); return new Response(m.site.sitemap(), {headers: {...secure(env), 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'no-cache'}}) }
  const old = path.match(/^\/miqnaas-portfolio(\/.*)?$/); if (old) return Response.redirect(url.origin + encodeURI(old[1] || '/') + url.search, 301)         // the GitHub Pages address
  return visit(request, env, wait, url, path)
}
export default {
  async fetch(request, env, ctx) {
    const id = request.headers.get('cf-ray') || crypto.randomUUID(); setPlace({release: env.RELEASE || 'dev'})
    try {
      const r = await route(request, env, ctx), out = r.headers.has('x-request-id') ? r : new Response(r.body, r)
      out.headers.set('x-request-id', id)
      if (r.status >= 500) log('error', 'response', {id, status: r.status, path: new URL(request.url).pathname.replace(/[0-9a-f]{64}/, '…')})
      return out
    } catch (e) {
      log('error', e.code === 'unavailable' ? 'no_content' : 'crash', {id, error: String(e.message).slice(0, 200), path: new URL(request.url).pathname.replace(/[0-9a-f]{64}/, '…')})
      return plain(env, e.code === 'unavailable' ? 503 : 500, 'الموقع غير متاح للحظات. حاول مرة أخرى.\nThe site is briefly unavailable. Please try again.', {'retry-after': '30', 'x-request-id': id})
    }
  },
  /** Every hour: confirm the stored copy, so an outage always finds a recent one. */
  async scheduled(event, env, ctx) { setPlace({release: env.RELEASE || 'dev'}); try { const m = await load(env, p => ctx.waitUntil(p), true); log(m.late ? 'error' : 'info', 'hourly', {version: m.version, late: Boolean(m.late)}) } catch (e) { log('error', 'hourly', {error: e.message}) } },
}
