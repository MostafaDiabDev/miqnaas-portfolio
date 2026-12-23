// Supabase project used by the enquiry form and the dashboard.
// Both values are public by design: supabase/1-setup.sql decides what they allow.
// Never put a "secret" or "service_role" key here.
export const supabaseUrl = 'https://koahkmqszjrppmledqxy.supabase.co'
export const supabaseKey = 'sb_publishable_x6xG1f-yZ8GRlQ9uZ51tLA_HTsTPVzf'
// true in builds for the server (TARGET=server): previews, redirects and AI Connect work only there.
export const onServer = false
