// Called by the database (6-alerts.sql). Deployed without Supabase's own login check, because the
// database identifies itself with a private token that alerts_claim() verifies.
import {handler} from './alert.js'

// Each project leads to its own studio. Not secret. STUDIO_URL, if set, wins.
const studios: Record<string, string> = {
  'https://koahkmqszjrppmledqxy.supabase.co': 'https://mostafadiabdev.github.io/miqnaas-portfolio/admin/',
  'https://odneufpnalmvaboyisrd.supabase.co': 'https://miqnaas-staging.mostafadiab0606.workers.dev/admin/',
}
const url = Deno.env.get('SUPABASE_URL')!, keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}')
Deno.serve(handler({url, studio: Deno.env.get('STUDIO_URL') || studios[url], key: keys.default || Deno.env.get('SUPABASE_ANON_KEY')!, mail: Deno.env.get('RESEND_API_KEY')}))
