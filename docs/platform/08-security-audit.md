# Security audit

Reviewed: `04171fc` (main) and the live Supabase project on 23 December 2026, then this branch. Done by the same party that wrote the code. **An independent review before launch is recommended.**

## Problems found on main

| | Problem | Now | Proof |
|---|---|---|---|
| A | New pages answered 404 until the next build | 200 at once, from the server | `server.test`: "200 the moment it is published" |
| B | Withdrawn pages stayed up as static copies | 404 within a second, also for browsers holding a copy. The static site's script hides them too | same test |
| C | Files became public before publishing succeeded | Checked first, private by default, undone on failure | `platform.test`: "leaves nothing public" |
| D | A build could publish seed content during an outage | It stops. The server shows nothing it cannot confirm (503) | `server.test`: "when the database cannot confirm what is published" |
| E | No redirects, headers or server code | All present | `server.test`: addresses, security |
| F | No MCP server | Built | `mcp.test` |
| G | People were added in Supabase | Invited, paused and restored in the studio | `studio-api.test` |
| H | Uploaded files were checked only in the browser | The server reads the first bytes too | `studio-api.test` |
| I | One address could use up the hourly limit for all client requests | 15 an hour per address. Only a salted hash, kept a day | `platform.test` |
| J | The alert file named the production address | Each environment has its own | `7-platform.sql` |

| K | The server kept a copy for outages, which could show withdrawn content again | Removed. Content unpublished, archived or deleted during an outage stays gone, also on a new server | same tests |
| L | A studio screen could open after signing out elsewhere | A late answer for an ended session is ignored | `access.test` |
| M | Alert emails led to the production studio from every environment | Each function has its own address | `alerts.test` |

J to M were found after the first version of this branch.

## Checked and holding

- **Database:** every function with extra rights has a fixed `search_path`; every table has row level security; the list of what a visitor may call is fixed by a test.
- **Scripts:** content never becomes markup. The policy allows our own files and one inline script by its hash. No `unsafe-eval`, and no `unsafe-inline` for scripts.
- **Styles:** `style-src-attr 'unsafe-inline'` is allowed, because the renderer sets a few checked values (focus point, crop, colour). `style-src 'unsafe-inline'` is there only for older browsers that do not know the two newer rules.
- **Redirects:** only to a published page on this site.
- **Previews:** the server fetches only from this project's own storage.
- **Keys:** the server has none. The privileged key stays inside Supabase. `tools/check.mjs` fails the build if one appears.

## Accepted, and why

| Risk | Reason |
|---|---|
| The studio's token is in browser storage | See architecture, "Sessions and cookies". Strict script policy instead |
| A database outage takes the site down | Chosen, so that nothing withdrawn can return |
| Within one second a withdrawn page may still be served | One server instance reuses its answer for that long |
| Anyone may register an application with Supabase's OAuth server | ChatGPT and Claude need it. A registration alone opens nothing |
| `alerts_claim`, `alerts_done` and `preview_open` can be called by anyone | Each needs a 244-bit random token |
| Supabase's OAuth server is in beta | Can be switched off alone, by emptying `mcp_resource` |
| Old static pages on GitHub stay until step 10 of the launch | The current site must keep running |

## Not done

- Independent penetration test.
- Leaked-password protection in Supabase (needs a paid plan as far as known; check the setting).
- A bot challenge on the client form. Limits, a hidden field and per-address limits are in place; add Turnstile if spam arrives.
