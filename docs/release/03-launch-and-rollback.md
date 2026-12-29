# Launch and rollback

Three environments that share nothing: staging, preview and production. Preview is the production release and database on a separate address behind a password. `tools/check.mjs` stops a build when staging and production share an address, database, key, store or Worker name.

## 1. Production database
1. Create the project `miqnaas-production` (Supabase, region `eu-central-1`; the region cannot be changed later).
2. `node tools/set_production.mjs <ref> <publishable key>` writes it everywhere. It refuses secret keys and the staging project.
3. `node tools/production_sql.mjs preview` writes 8 steps to `dist-db/`. Run them in order, once.
4. Enable the extensions `pg_net` and `pg_cron` if the project does not have them.
5. Deploy `studio-api` and `lead-alert`, both without Supabase's own login check (they check their callers).
6. Run Supabase's security and performance advisors.

## 2. Sign-in (Supabase, Authentication)
| Setting | Value |
|---|---|
| Site URL | the preview address, later the domain |
| Redirect URLs | the same address + `/admin/` |
| New sign-ups | off |
| Custom access token hook | `public.access_token_hook` |
| OAuth server | on, path `/admin/`, dynamic registration on |
| Leaked password protection | on, if the plan has it |

Then invite `mostafadiab0606@gmail.com` and run once:
`insert into private.user_roles (user_id, role) select id, 'owner' from auth.users where email = 'mostafadiab0606@gmail.com';`

## 3. Protected preview
1. GitHub, Settings, Environments: `preview`, limited to the branch `release/production-readiness`. Secret `CLOUDFLARE_API_TOKEN`, variable `CLOUDFLARE_ACCOUNT_ID`.
2. Push the branch. The first deployment answers 503 until it has a password.
3. Cloudflare, Worker `miqnaas-preview`, Settings, Variables: add the **secret** `PREVIEW_PASSWORD`. Any user name works with it.
4. `node tools/smoke.mjs` cannot pass the password, so check `/readyz` and the pages by hand.

## 4. Launch, only after written approval
1. Back up (below). 2. Set the domain with `set_production.mjs <ref> <key> https://domain/` and uncomment `routes`.
3. Run `node tools/production_sql.mjs production` and execute only its last step: the address for AI Connect.
4. Change Site URL and redirect URLs to the domain. Connected assistants have to connect again.
5. GitHub environment `production`: required reviewer, branch `main` only, its own token. Merge, then run "Release server" by hand with target `production`.
6. Check `/readyz`, both languages, one project request, one sign-in. Delete that request.
7. Search engines may index from this moment: only `production` sends no `noindex`.

## Rollback
| What went wrong | Do this | Time |
|---|---|---|
| New release fails its checks | Nothing: the pipeline goes back by itself | about 1 minute |
| Fault found later | `npx wrangler rollback --env production` | about 1 minute |
| Wrong content published | Studio, History, restore the version, publish | seconds |
| Domain problem | Remove the route. The GitHub Pages address still shows the site from before | up to the DNS time |
| Database damaged | Restore into a **new** project, point `set_production.mjs` at it, release | see below |

## Backup and restore
The free plan has no automatic backups. Before every release and at least weekly:
```bash
supabase db dump --db-url "$DB_URL" -f schema.sql
supabase db dump --db-url "$DB_URL" --data-only -s public,private,auth,storage -f data.sql
```
Uploaded files are not part of a database dump. Copy the buckets separately:
```bash
supabase storage cp -r ss:///media-private ./media-private --experimental
supabase storage cp -r ss:///site-audio ./site-audio --experimental
```
Backups hold clients' names and emails: keep them encrypted, never in Git, and delete them after 90 days.

**Rehearsed:** full dump and restore into an empty PostgreSQL database, with content, history, requests, roles and functions compared by checksum (`tests/postgres.test.mjs`, runs on every push). **Not rehearsed:** a restore on Supabase itself, and the file copy.

## Secrets
| Secret | Lives in | Change it when | How |
|---|---|---|---|
| Cloudflare token | GitHub environment, one per environment | it expires (staging: 31 December 2026), or someone leaves | new token, replace, delete the old one |
| `PREVIEW_PASSWORD` | Cloudflare secret | after each round of review | replace in Cloudflare |
| `RESEND_API_KEY` | Supabase function secrets | yearly, or on suspicion | new key, replace, delete the old one |
| SMTP password | Supabase Authentication | as above | |
| Supabase secret key | only inside Supabase | on suspicion | rotate in API settings; functions pick it up |

The staging token expires on **31 December 2026**. Releases to staging stop working after that until it is replaced.
