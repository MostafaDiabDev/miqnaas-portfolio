// Writes the production project and address everywhere they are needed, so no two places can disagree.
//   node tools/set_production.mjs <project-ref> <publishable-key> [https://domain/]
// Only public values. A secret key is refused.
import {readFile, writeFile} from 'node:fs/promises'
const [ref, key, site] = process.argv.slice(2), text = await readFile('wrangler.jsonc', 'utf8'), {env} = JSON.parse(text.replace(/^\s*\/\/.*$/gm, '')), was = env.production.vars
if (!/^[a-z]{20}$/.test(ref || '')) throw Error('Give the project ref: 20 letters'); if (!/^sb_publishable_[\w-]{10,}$/.test(key || '')) throw Error('Give the publishable key (sb_publishable_…). Never a secret key.')
if (site && !/^https:\/\/[a-z0-9.-]+\/$/.test(site)) throw Error('Give the address as https://domain/'); if (env.staging.vars.SUPABASE_URL.includes(ref)) throw Error('That is the staging project')
const swap = [[was.SUPABASE_URL, `https://${ref}.supabase.co`], [was.SUPABASE_KEY, key], ...(site ? [[was.SITE_URL.slice(0, -1), site.slice(0, -1)]] : [])]
for (const f of ['wrangler.jsonc', 'src/config.js', 'supabase/6-alerts.sql', 'supabase/7-platform.sql', 'supabase/functions/studio-api/index.ts', 'supabase/functions/lead-alert/index.ts']) { const old = await readFile(f, 'utf8'), now = swap.reduce((t, [a, b]) => t.replaceAll(a, b), old); if (now !== old) { await writeFile(f, now); console.log('updated', f) } }
if (site) console.log('Also uncomment "routes" for production in wrangler.jsonc when the domain is approved.')
