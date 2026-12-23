// STUDIO_ORIGINS: where the studio runs, separated by commas, e.g. https://example.com
import {handler} from './api.js'

const read = (name: string, old: string) => JSON.parse(Deno.env.get(name) || '{}').default || Deno.env.get(old)!
Deno.serve(handler({url: Deno.env.get('SUPABASE_URL')!, key: read('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), secret: read('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), origins: (Deno.env.get('STUDIO_ORIGINS') || 'https://mostafadiabdev.github.io').split(',').map((x: string) => x.trim())}))
