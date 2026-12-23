# Test report and status

23 December 2026. Numbers come from runs of this branch.

## Results

| Suite | Checks | Where it ran |
|---|--:|---|
| **All of the next five rows together** | **108, all passing** | GitHub Actions and here |
| Database, rendering, alerts, operations, permissions, publishing, connections | 67 | Postgres in memory |
| Simultaneous writes, backup and restore | 6 | Real PostgreSQL |
| Server: addresses, outages, files, previews, headers | 14 | Cloudflare's real runtime, local |
| MCP with the official client: sign-in, PKCE, tools, approval, revoking | 15 | same |
| Privileged function | 6 | local |
| Browser: access, projects, builder, studio, quality, platform | 48 | Chromium |
| Accessibility (axe), including all new screens, light and dark | 0 violations | Chromium |
| WebKit, the engine of Safari | 4 pages, 3D running, nothing blocked | WebKitGTK 2.52, Linux |
| Look, compared with the approved design | 72 pictures here (largest difference 0.054%), 54 on GitHub (0%) | ar, en at 390, 768, 1440; 1920 only here |
| Staging database, with Supabase's own tokens | 17 rules held, identical to the tested copy | real Supabase |

The picture test freezes the clock, so the moving wing is compared at the same instant.

**A flaw these tests found on the way:** the 3D file was sent uncompressed (290 KB instead of 87 KB). Fixed.

## Speed

Lighthouse, simulated phone, median of three, English homepage, both on this machine:

| | Current site | New server |
|---|--:|--:|
| Performance | 69 | 70 |
| Largest paint | 1.95 s | 1.83 s |
| Layout shift | 0 | 0 |
| Accessibility / good practice | 96 / 100 | 96 / 100 |

**The target of 90 is not met in this test.** The machine has no graphics card, so it draws the 3D wing on the processor and reports 4 to 7 seconds of blocking. The same happens to the current site. Measure on a real phone before drawing conclusions. The new server also records real visitors' numbers (`vitals`). Lighthouse notes one existing colour-contrast point on both versions.

**Frames per second on real devices: not measured. No claim is made.**

## Status

| Part | Built | Local | Staging | Real app | Needs you |
|---|:-:|:-:|:-:|:-:|---|
| Server and real addresses | ✓ | ✓ | – | | Cloudflare account |
| Database hardening | ✓ | ✓ | ✓ | | Approve production |
| Publishing, approvals, rollback | ✓ | ✓ | ✓ database part | | |
| Private files, server check | ✓ | ✓ | – | | Deploy `studio-api` |
| Previews, redirects, search data | ✓ | ✓ | – | | |
| Invitations, pausing | ✓ | ✓ | – | | Deploy `studio-api` |
| MCP server and tools | ✓ | ✓ | – | **no** | Server online first |
| OAuth sign-in | ✓ our side | ✓ against a stand-in | – | **no** | Turn on in Supabase |
| AI Connect screen | ✓ | ✓ | – | | |
| Health and logs | ✓ | ✓ | – | | Uptime service |
| Test pipeline | ✓ | ✓ on GitHub | | | |
| Release pipeline | ✓ | parts | **never run** | | GitHub environments |
| Backup and restore | procedure | ✓ plain PostgreSQL | – | | Rehearse once |
| Email alert to a real inbox | ✓ earlier | ✓ | – | **no** | `RESEND_API_KEY` |

## Not tested

- Real ChatGPT and Claude. The protocol was tested with the official client library, which is not the same thing.
- Supabase's real OAuth server. The tests use a stand-in written from its documentation.
- Cloudflare's network: only its runtime.
- Real phones, Safari on Apple devices, Firefox (not available here this time), graphics performance.
- The invitation email and the first login from it.
- A restore of the real project.

**This is not production-ready until staging has passed and the two real apps have connected.**
