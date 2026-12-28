// Who is calling. Tokens are checked against Supabase's published keys: signature, issuer, expiry, audience.
import {createLocalJWKSet, jwtVerify} from 'jose'

let keys = null, at = 0
async function keySet(env, again) {
  if (!keys || again && Date.now() - at > 30000 || Date.now() - at > 3600e3) {
    const r = await fetch(env.SUPABASE_URL + '/auth/v1/.well-known/jwks.json', {signal: AbortSignal.timeout(4000)}); if (!r.ok) throw Error('keys ' + r.status)
    keys = createLocalJWKSet(await r.json()); at = Date.now()
  }
  return keys
}
export async function verify(token, env, audience) {
  const options = {issuer: env.SUPABASE_URL + '/auth/v1', audience, algorithms: ['ES256', 'RS256'], requiredClaims: ['sub', 'exp', 'aud']}
  try { return (await jwtVerify(token, await keySet(env), options)).payload } catch (e) { if (e.code !== 'ERR_JWKS_NO_MATCHING_KEY') throw e; return (await jwtVerify(token, await keySet(env, true), options)).payload }
}
/** A person signed in to the studio, never an outside application. Cookies are not looked at anywhere on this server. */
export async function direct(request, env) {
  const [, token] = (request.headers.get('authorization') || '').match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/) || []
  if (!token) return null
  try { const p = await verify(token, env, 'authenticated'); return p.client_id ? null : p } catch { return null }
}
