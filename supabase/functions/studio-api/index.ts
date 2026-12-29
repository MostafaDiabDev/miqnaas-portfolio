// Deployed without Supabase's own login check: api.js checks every caller itself, and answers the browser's
// permission question (CORS), which carries no login.
import {handler} from './api.js'

// Where the studio of each project runs. Only these websites may call from a browser. Not secret.
// STUDIO_ORIGINS, if set, wins: addresses separated by commas.
const studios: Record<string, string> = {
  'https://REPLACE-production-project.supabase.co': 'https://REPLACE-domain,https://miqnaas-preview.mostafadiab0606.workers.dev',
  'https://odneufpnalmvaboyisrd.supabase.co': 'https://miqnaas-staging.mostafadiab0606.workers.dev',
}
const url = Deno.env.get('SUPABASE_URL')!, read = (name: string, old: string) => JSON.parse(Deno.env.get(name) || '{}').default || Deno.env.get(old)!
Deno.serve(handler({url, key: read('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), secret: read('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), origins: (Deno.env.get('STUDIO_ORIGINS') || studios[url] || '').split(',').map((x: string) => x.trim()).filter(Boolean)}))
