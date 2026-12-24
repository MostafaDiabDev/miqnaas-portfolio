# Test report and status

23 December 2026. Numbers come from runs of this branch.

## Results

| Suite | Checks | Where it ran |
|---|--:|---|
| **All of the next five rows together** | **112, all passing** | GitHub Actions and here |
| Database, rendering, alerts, operations, permissions, publishing, connections | 67 | Postgres in memory |
| Simultaneous writes, backup and restore | 6 | Real PostgreSQL |
| Server: addresses, outages, files, previews, headers | 18 | Cloudflare's real runtime, local |
| MCP with the official client: sign-in, PKCE, tools, approval, revoking | 15 | same |
| Privileged function | 6 | local |
| Browser: access, projects, builder, studio, quality, platform | 50 | Chromium |
| Accessibility (axe), including all new screens, light and dark | 0 violations | Chromium |
| WebKit, the engine of Safari | 4 pages, 3D running, nothing blocked | WebKitGTK 2.52, Linux |
| Look, compared with the approved design | 72 pictures here (largest difference 0.054%), 54 on GitHub (0%) | ar, en at 390, 768, 1440; 1920 only here |
| Staging database, with Supabase's own tokens | 17 rules held, identical to the tested copy | real Supabase |

The picture test freezes the clock, so the moving wing is compared at the same instant.

**A flaw these tests found on the way:** the 3D file was sent uncompressed (290 KB instead of 87 KB). Fixed.

## Staging, tested on its real address

`https://miqnaas-staging.mostafadiab0606.workers.dev/`, 24 December 2026.

| | Result |
|---|---|
| Release pipeline: all tests, deploy, 11 smoke checks | passed |
| 3D, scrolling, images, desktop and phone size | works, nothing blocked by the security headers |
| A project request through the form | in the inbox, with all answers |
| Publish, move, withdraw, roll back a page | live at once, 301, 404 (also for a browser holding a copy), first version back with full history |
| `studio-api`: nobody signed in, forged token, public key, another website, the production website | all refused |
| `lead-alert`: no token, wrong token, the database's own token | refused, refused, accepted |
| AI Connect without sign-in | 401, and names the sign-in server |

The publishing steps were run by the database's own functions, not by a person in the studio: staging has no account yet.

## Speed

Lighthouse on the two real addresses, median of three, English homepage, 24 December 2026.

| | Phone: current site | Phone: staging | Desktop: current site | Desktop: staging |
|---|--:|--:|--:|--:|
| Performance | 70 | 71 | 100 | 100 |
| Largest paint | 1.47 s | 1.32 s | 0.40 s | 0.34 s |
| Layout shift | 0.0005 | 0 | 0.0031 | 0 |
| Blocking time | 3.4 s | 3.1 s | 72 ms | 28 ms |

**The phone target of 90 is not met here.** The test machine has no graphics card and draws the 3D on the processor, slowed four times, which is where the blocking time comes from. A real phone has a graphics chip. This has to be measured on one.

Work on the wing and scrolling, with identical pictures:

| | Before | After |
|---|--:|--:|
| Decoding and uploading the four images on the main thread, phone profile | 121 ms | 52 ms, in four parts |
| The same, desktop profile | 310 ms | 105 ms, in four parts |
| Drawing the resting wing | 12.8 ms | 11.6 ms (software drawing; two rounds agree) |
| Drawing in flight | | no difference that can be told from noise |
| Layout work while scrolling | 0 | 0 |
| Resting on a 120 Hz screen | 120 pictures a second | 60 (by design, not measured on such a screen) |

**Frames per second on real devices: not measured. No claim is made.**

Lighthouse notes one contrast point on both sites: the statement whose words light up while scrolling. They are dim before their turn on purpose.

## Status

| Part | Built | Local | Staging | Real app | Waiting for |
|---|:-:|:-:|:-:|:-:|---|
| Server and real addresses | ✓ | ✓ | ✓ | | |
| Database rules, publishing, rollback | ✓ | ✓ | ✓ | | Approval for production |
| Release pipeline | ✓ | ✓ | ✓ | | |
| Requests inbox | ✓ | ✓ | ✓ arrives | | Looking at it signed in |
| `studio-api`, `lead-alert` | ✓ | ✓ | ✓ deployed, refusals tested | | An owner account |
| Studio signed in, invitations, uploads | ✓ | ✓ | – | | An owner account |
| AI Connect: allow, deny, revoke | ✓ | ✓ | – | **no** | OAuth server and hook in Supabase, an owner |
| Email alert to a real inbox | ✓ | ✓ | – | **no** | `RESEND_API_KEY` |
| Restore of a real project | procedure | ✓ plain PostgreSQL | – | | A rehearsal |

## Not tested

- Real ChatGPT and Claude. The protocol was tested with the official client library, which is not the same thing.
- Supabase's real OAuth server. The tests use a stand-in written from its documentation.
- Real phones, Safari on Apple devices, Firefox (not available here), graphics performance.
- The invitation email and the first login from it.
- A restore of the real project.

**This is not production-ready until a person has worked in the staging studio and the two real apps have connected.**
