# Miqnaas Studio: QA report

23 December 2026. Browser tests run the real SQL files in Postgres (PGlite) behind a stand-in for Supabase's web API (`tests/helpers`).

## Results

| Suite | Result |
|---|---|
| Unit: database rules, renderer, service layer (`npm test`) | 35 of 35 |
| Browser, Chromium (`npm run test:e2e`) | 39 of 39 |
| Firefox 162 and WebKitGTK 2.52: site, case page, login, builder, autosave, nine more screens | passed, no script errors |
| axe, site and studio, light and dark | 0 violations |
| New site against the live site: 15 scenes, Arabic and English at 1440, Arabic at 390 | under 0.5% of pixels differ, all in the wing's idle movement |
| `npm audit` | 0 vulnerabilities |

Loading on simulated slow 4G, live site then this branch: largest content 1.44 s and 1.36 s, 3D ready 5.1 s and 5.4 s, 841 KB and 894 KB.

## The 28 required scenarios

| # | Scenario | Test |
|---|---|---|
| 1, 2 | Login, logout, refused login | access |
| 3, 4, 5 | Editor cannot publish; sales cannot change content; visitors cannot read private data | database, access, projects |
| 6, 8, 9 | Create, edit, publish a project; drafts stay private | projects |
| 7 | Reorder, replace, archive projects without breaking the wing | projects |
| 10, 11, 12 | Page with blocks; add, edit, reorder, drag; 1440, 768, 390 | builder |
| 13, 14, 15, 16 | Autosave, undo, redo; failed save; conflict; restore | builder, database |
| 17 | Theme preview and publish | studio |
| 18, 19 | Upload, permissions, no removal while in use | studio, database |
| 20 | Arabic and English | render, builder, quality |
| 21, 22 | Brief stored once; search, filter, stage, owner, notes, export | studio, database |
| 23 | Sound | studio |
| 24, 25 | Site regression on three sizes; reduced motion; no WebGL; CMS down | quality |
| 26 | XSS in every block; direct API calls | render, access |
| 27, 28 | Production build; base path and 404 | quality |

## Problems found and fixed on the way

Evidence notes were copied to the public table. Pages published after a build opened in Arabic at English addresses. Settings had no protection against overwriting. Choosing a section scrolled the studio away, or did nothing while the canvas was loading. The link picker lost its text box. Publishing with an invalid link gave a vague message. Three lists were too wide on phones.

## Not verified

- **The migration on the real Supabase project.** It ran only on PGlite, waiting for approval.
- Real password-recovery email, real authenticator app, real 50 MB upload.
- Physical phones, Safari on macOS or iOS, Edge.
- Frame rate on real graphics hardware. No claim is made.
- Two people working for hours, or thousands of items. Lists load all items of a kind.
- Search engine behaviour.

## Not in this release

| Feature | Why |
|---|---|
| MCP server, AI connections | needs a server ([design](04-mcp.md)) |
| Inviting users from the studio | needs the secret key on a server |
| 301 redirects, server-rendered new pages | GitHub Pages cannot do it |
| Email alert for a new request | needs an email service |
| `frame-ancestors` and other security headers | GitHub Pages cannot send them; the studio refuses to run in a foreign frame |
| Separate light logo | the header and footer are always dark; one dark-background logo is supported |
| Scheduled publishing, comments | not requested for the MVP |
| 3D files in projects | stored, not shown: the site has no general model viewer |

## Accepted limits

The public endpoint for briefs is open by nature: 5 an hour per email and 100 in total, a hidden field and a lock. A determined attacker could use up the hourly total; a CAPTCHA would need a third party. Files of an unpublished item that was public before stay reachable by their random address until archived.
