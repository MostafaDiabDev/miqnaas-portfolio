// Called by the database (6-alerts.sql). Deployed without Supabase's own login check, because the
// database identifies itself with a private token that alerts_claim() verifies.
import {handler} from './alert.js'

const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}')
Deno.serve(handler({url: Deno.env.get('SUPABASE_URL')!, key: keys.default || Deno.env.get('SUPABASE_ANON_KEY')!, mail: Deno.env.get('RESEND_API_KEY')}))
