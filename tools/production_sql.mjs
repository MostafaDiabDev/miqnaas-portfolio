// Everything a new, empty production database needs, in order, as separate steps in dist-db/. Nothing here is secret.
//   node tools/production_sql.mjs
// No accounts, no requests, no test data: tests/production.test.mjs proves it on an empty database.
import {mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
/** target: 'preview' while the protected preview is the only address, 'production' after launch. */
export async function steps(target = 'preview') {
  const {env} = JSON.parse((await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8')).replace(/^\s*\/\/.*$/gm, '')), {vars} = env[target], sql = f => readFile(new URL(`../supabase/${f}.sql`, import.meta.url), 'utf8')
  const files = ['1-setup', '3-brief-and-settings', '4-studio', '5-studio-content', '6-alerts', '7-platform', '8-handover'], out = []
  for (const [i, f] of files.entries()) out.push([`${i + 1}_${f.slice(2).replaceAll('-', '_')}`, await sql(f)])
  // The server hands out uploaded files, so none is ever copied to public storage; each environment has its own AI Connect address.
  out.push(['8_environment', `update private.platform_config set value = 'private' where key = 'media_delivery';\nupdate private.platform_config set value = '${vars.SUPABASE_URL}' where key = 'project_url';\nupdate private.platform_config set value = '${vars.SITE_URL}mcp' where key = 'mcp_resource';\n`])
  return out
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const list = await steps(process.argv[2]); if (list.some(([, t]) => t.includes('REPLACE-'))) console.log('Note: the production project is not set yet (tools/set_production.mjs).')
  await rm('dist-db', {recursive: true, force: true}); await mkdir('dist-db'); for (const [name, text] of list) { await writeFile(`dist-db/${name}.sql`, text); console.log(name, text.length) }
}
