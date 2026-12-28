// Real response headers. Scripts: only our own files, plus the one small inline script by its hash.
import {shellHtml} from './content.js'

const hash = async text => `'sha256-${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))))}'`
const inline = hash(shellHtml.match(/<script>([\s\S]*?)<\/script>/)[1]).catch(() => '')
export const common = {'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()', 'cross-origin-opener-policy': 'same-origin'}
export const secure = env => env.ENVIRONMENT === 'local' ? common : {...common, 'strict-transport-security': 'max-age=31536000'}
/* style-src-attr: the renderer sets a few checked values (focus point, crop position, colour) as style attributes,
   which have no hash of their own. They cannot run code. Style blocks are still limited to the theme, by hash. */
export async function pageHeaders(env, theme) {
  const db = env.SUPABASE_URL
  return {...secure(env), 'content-type': 'text/html; charset=utf-8', 'content-security-policy': [`default-src 'none'`, `script-src 'self' ${await inline}`, `style-src 'self' 'unsafe-inline'`, `style-src-elem 'self' ${await hash(theme)}`, `style-src-attr 'unsafe-inline'`, `img-src 'self' data: blob:`, `font-src 'self'`, `media-src 'self' ${db}`, `connect-src 'self' blob: ${db}`, `form-action 'self'`, `base-uri 'none'`, `frame-ancestors 'none'`, `manifest-src 'self'`].join('; ')}
}
