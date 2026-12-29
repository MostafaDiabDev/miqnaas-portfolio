// The production Supabase project, used by the enquiry form and the dashboard. Written by tools/set_production.mjs.
// Both values are public by design: supabase/1-setup.sql decides what they allow.
// Never put a "secret" or "service_role" key here.
export const supabaseUrl = 'https://REPLACE-production-project.supabase.co'
export const supabaseKey = 'REPLACE-production-key'
// true in builds for the server (TARGET=server): previews, redirects and AI Connect work only there.
export const onServer = false
