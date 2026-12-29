# Setup, launch and going back

**Launching?** Start with [docs/release](../release/01-status.md). It replaces older launch steps, and the first production project (`koahkmqszjrppmledqxy`) is no longer used.

Nothing here has been done on production. Each step marked **approve** needs the owner's yes.

## Staging

1. Database: **done.** Supabase project `miqnaas-staging`, no client data. Migrations 1 to 7 as in commit `33468d1`, compared by fingerprint with the tested copy: functions, rules, columns and constraints are identical.
2. First owner: after the sign-in addresses below are set, Authentication, Users, **Invite user**. The link leads to the studio, where the person chooses a password. Then, once: `insert into private.user_roles (user_id, role) select id, 'owner' from auth.users where email = '…';` Everyone else is invited from the studio.
3. `studio-api` and `lead-alert`: **deployed** to staging. Both check their caller themselves, so Supabase's own login check is off for them. The studio's address per project is in each `index.ts`; `STUDIO_ORIGINS` and `STUDIO_URL` override it.
4. Cloudflare: dedicated namespace `miqnaas-staging` and Worker address `https://miqnaas-staging.mostafadiab0606.workers.dev/` configured in Wrangler. Existing production resources untouched.
5. GitHub: `staging` environment, restricted to the staging branch, has the encrypted `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` variable. The temporary token expires December 31, 2026; renew before further deployment if needed. No production environment credentials configured here.
6. Push the branch to `staging` to trigger the Release server workflow and smoke tests. Do not merge to main for staging.

The KV store `CONTENT` is no longer used. The hourly job empties it once; the binding can then be removed.

## AI Connect (per environment)

1. Authentication, URL Configuration: Site URL = the site's address. Add `…/admin/` to the redirect URLs.
2. Authentication, OAuth Server: turn on. Authorization path `/admin/`. Allow dynamic registration (ChatGPT and Claude register themselves).
3. Authentication, Hooks, Customize Access Token: `public.access_token_hook`.
4. SQL editor: `update private.platform_config set value = 'https://ADDRESS/mcp' where key = 'mcp_resource';` An empty value switches everything off.
5. Then follow [06-ai-connect.md](06-ai-connect.md).

## Production

| # | Step | |
|---|---|---|
| 1 | Backup (below) and restore it once into an empty project | |
| 2 | `supabase/7-platform.sql`. Adds only. The current site and studio keep working | **approve** |
| 3 | Deploy `studio-api`. Set `STUDIO_ORIGINS` to the old and the new address | **approve** |
| 4 | Merge. GitHub Pages publishes the new studio on the old address | **approve** |
| 5 | Domain in Cloudflare, `routes`, `SITE_URL` and KV id in `wrangler.jsonc`, then Release server, production | **approve** |
| 6 | `update private.platform_config set value = 'private' where key = 'media_delivery';` | with 5 |
| 7 | Smoke test, log in, publish one small change, send one real request | |
| 8 | DNS: point the domain to the server (automatic when Cloudflare holds the domain). Lower the TTL to 300 the day before | **approve** |
| 9 | AI Connect steps above, on production | **approve** |
| 10 | A day later: `node tools/build_moved.mjs https://DOMAIN/`, published on GitHub Pages, sends old addresses to the new ones | **approve** |

In step 10 GitHub Pages can only forward with a page refresh, not a real 301. Search engines follow it, more slowly.

**Between 2 and 4:** a studio tab opened earlier cannot publish an item with a newly uploaded file until it is reloaded. There are no uploaded files on production today.

## Going back

| If this is wrong | Do this | Effect |
|---|---|---|
| Server release | `npx wrangler rollback --env production`, or automatic when the smoke test fails | Seconds |
| Hosting move | Point DNS back to GitHub Pages, set `media_delivery` to `copy`, publish items with uploaded files again | Up to the TTL |
| Studio | Revert the merge on `main` | A minute. The old studio works on the new database |
| Database | Leave the additions in place; nothing older depends on them. Restore a backup only for damaged data | |
| AI Connect | Empty `mcp_resource` | Immediate, for every assistant |
| One connection | Integrations, Revoke | Immediate |

## Backup and restore

The free Supabase plan makes no backups. Before every migration, and weekly:

```bash
pg_dump "$DATABASE_URL" -Fc --schema=public --schema=private --schema=auth --schema=storage -f miqnaas-$(date +%F).dump
```

Uploaded files are not in it: download the `media-private` and `site-audio` buckets as well. The dump holds client details, so keep it encrypted and never in Git.

A dump and restore of the whole schema and content runs in `tests/postgres.test.mjs` and compares every row, function and rule. That is on plain PostgreSQL. **A restore of the real project has not been rehearsed.**
