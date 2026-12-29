# Release candidate: status

29 December 2026. Branch `release/production-readiness`, pull request 7.

**Not ready to launch.** The code, the content and the scripts are ready and tested. The production project, its preview and everything that needs a real account do not exist yet.

## Blockers, in order
| # | What | Who | Cost |
|---|---|---|---|
| 1 | **Supabase refuses a third free project** for `mostafadiab0606@gmail.com` (limit: 2 active). Pause one you do not need, use another account, or upgrade | Owner | Free, or the paid plan (about 25 USD a month; check the current price) |
| 2 | GitHub environment `preview` with a Cloudflare token, then `PREVIEW_PASSWORD` in Cloudflare | Owner | Free |
| 3 | Sign-in settings of the production project (`03-launch-and-rollback.md`, step 2) | Owner | Free |
| 4 | A domain, then DNS | Owner | Yearly price of the domain |
| 5 | Custom SMTP and `RESEND_API_KEY` | Owner | Free tier exists; needs the domain |
| 6 | Privacy policy and terms, approved. The brief collects names and emails | Owner, legal | |
| 7 | Review of the services and texts (`02-content.md`) | Owner | |
| 8 | Real phones, and the real Claude and ChatGPT apps | Owner with us | |

Free Supabase projects are paused after about a week without activity and have no automatic backups. For a live business website the paid plan is recommended.

## Found and fixed in this round
| Problem | Fix |
|---|---|
| Without projects the 3D wing switched itself off | It lands on services until projects exist |
| An owner could step down while the new owner had never signed in: nobody left | Refused by the database, `8-handover.sql` |
| Demo texts were downloaded by every visitor | Moved to test fixtures |
| A list under a heading became one sentence | Renderer |
| Headings skipped a level on service pages; 1 px overflow at 320 px | Renderer, style |
| Password confirmation (#4) never reached a release; its test failed | Included, test completed |
| The opening could play when settings were unreadable | It stays off |
| `main` still built GitHub Pages twice a day from a database that is gone | By hand only |

Pull requests: #3 and #5 are merged. #4 is included here. #6 (`staging` to `main`) has nothing this branch lacks and can be closed.

## Tested
| Area | Result | Where |
|---|---|---|
| Database rules, publishing, alerts, server, AI Connect, real content | 122 passed | PGlite, PostgreSQL, Cloudflare's runtime |
| Browser: access, projects, builder, studio, quality, platform | 56 passed | Chromium, stand-in for Supabase |
| Ownership handover, invitation to stepping down | passed | same |
| New database from the scripts: no accounts, requests, projects or test data | passed | PGlite |
| Every page, both languages: status, title, description, canonical, languages, links | 38 pages passed | release candidate |
| Accessibility (axe) and width at 320, 390, 768, 1024, 1920 px | 40 pages, 0 problems | release candidate |
| Studio with the real content | 50 screens, 0 errors | release candidate |
| WebKit | 3D, fonts, security headers, studio login page fine | WebKitGTK 2.52, not Safari itself |
| Approved design with the same content | 54 pictures, none different | GitHub |
| Backup, restore, compare | passed | PostgreSQL, not Supabase |
| Break-in attempts without signing in: 22 | all refused | the real staging project |
| Known weaknesses in packages | 0 | npm audit |
| Preview: no page, file or studio without the password | passed | Cloudflare's runtime |

The opening, its switch, its memory after a reload and what visitors see were tested on the real staging address on 28 December.

## Speed of the release candidate
Lighthouse, median of three, English homepage, on a test machine **without a graphics card**.

| | Score | Main content | Layout shift | Blocking |
|---|--:|--:|--:|--:|
| Phone, slowed | 70 | 1.83 s | 0 | 3.3 s |
| Desktop | 100 | 0.45 s | 0 | 68 ms |

The blocking time is the 3D scene drawn by a processor. Real phones have a graphics chip, so **frame rate, INP and memory on real devices are unknown and nothing is claimed.** 3D model: 87 KB compressed.

## Not tested
- Anything on a production project: it does not exist
- Real invitation and reset emails, and the email alert
- The real Claude and ChatGPT apps, with or without approval and revocation. The same steps pass with the official MCP client and a stand-in for sign-in
- iPhone, Android, Safari, Firefox (not available here)
- A restore on Supabase, and copying uploaded files

## Security review
Row security is on for every table. Visitors may only read published content and settings and send a brief. Every privileged function checks the person's role inside the database. Assistants cannot give roles, approve their own requests or read enquiries without that permission; the database enforces it, not the assistant. Uploads are checked by their real bytes and stay private until published.

Supabase's advisor on staging reports no errors. Its warnings: 6 functions open to visitors and 46 to signed-in people (all intended, each checks its caller), and leaked-password protection is off.

Accepted: the project brief has no CAPTCHA, only limits per sender, address and hour with a hidden trap field.
