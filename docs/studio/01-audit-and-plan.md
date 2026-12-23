# Miqnaas Studio: audit and plan

Audited on 22 December 2026 at commit `acd74c9`. The production database was read, not changed.

## What exists

| Area | State |
|---|---|
| Public site | Static HTML built by esbuild, Arabic at `/`, English generated at `/en/` from a dictionary (`src/en.js`) |
| Creative engine | `titan.js` (24-feather wing, one draw call), `cinema.js` (hero to project tiles), `motion.js` (scroll engine), `depth.js` (lit project photos), `sound.js` |
| Enquiries | Five-step brief, `send_enquiry` RPC, inbox at `/admin/` |
| Settings | One public row: sound and budget ranges |
| Auth | Supabase email and password; access decided by `private.admins` through `private.is_admin()` |
| Hosting | GitHub Pages, published by a workflow on every push to `main` |

Production schema equals `1-setup.sql` + `3-brief-and-settings.sql` (migrations `messages_setup`, `brief_and_settings`). Tables: `messages`, `site_settings`, `private.admins`. One bucket: `site-audio`. No drift found.

## Findings

| # | Finding | Severity | Handling |
|---|---|---|---|
| 1 | Rate limit in `send_enquiry` counts and inserts without a lock, so parallel requests can pass it | Medium | Advisory lock in migration 4 |
| 2 | A retry after a lost response stores the enquiry twice | Low | `request_id` makes sending idempotent |
| 3 | Every admin has full power; no roles | High for a team | Roles and permissions in the database |
| 4 | No MFA or password recovery | Medium | Both added; recovery needs an allowed redirect URL in Supabase |
| 5 | Case page HTML was built from strings without escaping. Safe while content was in code, unsafe once editors write it | High once a CMS exists | All rendering goes through one escaping renderer |
| 6 | GitHub Pages cannot send `frame-ancestors`, so `/admin/` can be framed | Low | Script refuses to run inside a foreign frame; a real header needs another host |
| 7 | New sign-ups are open in Supabase Auth. Accounts without a role see nothing | Low | Turn off in the Supabase dashboard |
| 8 | `cinema.js`, `case.js`, `depth.js` address projects by position and file number | Breaks when projects are reordered | Stable keys |
| 9 | Render resolution drops silently on slow devices | Quality preference | Explicit setting: automatic, highest, lighter |

## Hardcoded content moved to the CMS

Projects and case pages (`case.js`, `index.html`), services, articles, FAQ, every homepage text, header and footer links, finder goals, brief choices, theme colours. `content/seed.mjs` holds the original content; it is both the database seed and the fallback when the CMS cannot be reached.

## Plan

1. Migration 4: roles, content, revisions, media, leads, audit. Additive only.
2. Schemas shared by dashboard, renderer, build and future MCP server.
3. One renderer for public pages, build and builder preview. Gate: its homepage output must equal the current page.
4. Creative engine moves to stable keys and tolerates missing depth maps and fewer than three projects.
5. Dashboard: shell, content, builder, theme, media, leads, SEO, users, activity.
6. Tests at each layer, then a pull request. Production migration only after approval.

## Regression risks and their guards

| Risk | Guard |
|---|---|
| Homepage markup changes | Test compares generated and original markup in both languages |
| Wing transition breaks after reorder or archive | Engine pads to three tiles; browser test reorders and archives |
| CMS outage takes the site down | Pages are baked at build; the browser only replaces content when a newer published version arrives |
| Current live dashboard stops working after the migration | Old policies and RPCs stay; test runs the old queries on the new schema |
