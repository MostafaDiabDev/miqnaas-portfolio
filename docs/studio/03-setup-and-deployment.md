# Miqnaas Studio: setup, deployment, rollback

**Launching?** Start with [docs/release](../release/01-status.md). It replaces older launch steps, and the first production project (`koahkmqszjrppmledqxy`) is no longer used.

**Order matters: database first, then merge.** The current live site and dashboard keep working on the new database, and this is tested. The new dashboard on the old database only shows "not updated yet".

## 1. Before

- Back up: Supabase dashboard, Database, Backups. The free plan has no automatic backups, so export `messages` and `site_settings` as CSV from the table editor.
- Optional rehearsal on a second Supabase project: run files 1, 3, 4, 5 there, then
  `SUPABASE_URL=… SUPABASE_KEY=… npm run build` and open `dist`.

## 2. Database

In the SQL editor, in this order:

1. `supabase/4-studio.sql` (tables, permissions, functions). Drops nothing.
2. `supabase/5-studio-content.sql` (the current website as content). Never overwrites.
3. `supabase/6-alerts.sql` (email alerts, optional). See [06-email-alerts.md](06-email-alerts.md).

Check: `select key, kind from published_content` lists 13 rows, and `select role from private.user_roles` lists your account as `owner`.

## 3. Supabase settings (dashboard)

- Authentication, URL Configuration: add `https://mostafadiabdev.github.io/miqnaas-portfolio/admin/` to the redirect URLs. Password recovery needs it.
- Authentication, Sign In: turn off new sign-ups.
- Authentication, Multi-Factor: TOTP enabled. Then turn it on for yourself in the studio under My account.
- Supabase's built-in mailer is limited to a few messages an hour. Add your own SMTP before inviting a team.

## 4. Merge

Merging to `main` builds and publishes. The workflow also rebuilds at 03:17 and 15:17 UTC.

## 5. After

Log in, open every group of the menu once, edit a draft, preview, publish, and send one brief from the site.

## Adding a person

Create the account in Supabase (Authentication, Users), then choose a role in the studio under Users and roles.

## Rollback

- **Site or dashboard:** revert the merge commit on `main`. The previous dashboard works on the new database.
- **One page or project:** open it, History, Restore as draft, Publish.
- **Database:** the additions can stay; nothing old depends on them. The old `send_enquiry` signature is unchanged. Do not drop the new tables unless you accept losing content written since.

## Development

```
npm ci
npm test               database rules, renderer, service layer
npm run test:e2e       browser tests; needs Playwright with Chromium installed
CMS=off npm run build  build from content/seed.mjs only
npm run seed           regenerate 5-studio-content.sql
```
