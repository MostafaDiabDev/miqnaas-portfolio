// Quick checks before anything slower: syntax, secrets, and what must never reach a browser.
import {execFileSync} from 'node:child_process'
import {readFileSync, readdirSync} from 'node:fs'
/** A key value, or an old-style key whose content says it is privileged. Supabase's library only mentions the prefix. */
const privileged = text => secret.test(text) || /RESEND_API_KEY|SUPABASE_SECRET/.test(text) || [...text.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)].some(m => Buffer.from(m[1], 'base64url').toString().includes('service_role'))
const secret = /sb_secret_(?!test\b)[A-Za-z0-9_-]{8,}|\bre_[A-Za-z0-9]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY|service_role"?\s*[:=]\s*"?eyJ|gh[pousr]_[A-Za-z0-9]{30,}/
const problems = [], files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {encoding: 'utf8'}).split('\n').filter(Boolean)
for (const f of files.filter(f => /\.(js|mjs)$/.test(f))) try { execFileSync(process.execPath, ['--check', f], {stdio: 'pipe'}) } catch (e) { problems.push(`${f}: ${String(e.stderr).split('\n').slice(0, 4).join(' ')}`) }
for (const f of files.filter(f => !/\.(webp|png|jpg|glb|woff2|lock|zip)$/.test(f) && f !== 'package-lock.json')) if (secret.test(readFileSync(f, 'utf8'))) problems.push(f + ': looks like a secret')
for (const f of files.filter(f => /^(src|worker)\//.test(f))) { const t = readFileSync(f, 'utf8'); if (/\beval\(|new Function\(/.test(t)) problems.push(f + ': runs text as code'); if (/SERVICE_ROLE|SECRET_KEY/.test(t)) problems.push(f + ': names a privileged key') }
for (const folder of process.argv.slice(2)) for (const f of readdirSync(folder, {recursive: true}).filter(f => /\.(js|html)$/.test(f))) if (privileged(readFileSync(folder + '/' + f, 'utf8'))) problems.push(`${folder}/${f}: a privileged name reached the browser files`)
console.log(problems.length ? problems.join('\n') : `${files.length} files checked`); process.exit(problems.length ? 1 : 0)
