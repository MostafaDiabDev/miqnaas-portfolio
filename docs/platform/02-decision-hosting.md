# Decision: Cloudflare Workers for the server

**Status:** proposed, waiting for approval of the account. **Date:** 23 December 2026.

**Needs.** Real status codes and redirects, security headers, a standards-based MCP endpoint, static files, a small durable store, and the existing esbuild code with no framework.

| | Cloudflare Workers | Vercel |
|---|---|---|
| Existing code | Runs as it is: plain `fetch`, standard web APIs | Runs, through its own function format |
| MCP | The official SDK has a build for this runtime. Tested here | The official SDK works on Node |
| Static files | Served before the code runs, not counted as requests | Included |
| Durable fallback copy | KV, built in | A separate store |
| Testing here | The real runtime runs on a laptop and in CI, and did | Needs an account to try the real edge |
| Cost for this site | The free plan should be enough. Paid starts low | The free plan is for non-commercial use, so a paid seat is needed |
| Leaving | One folder (`worker/`) knows about Cloudflare | Similar |

**Decision.** Cloudflare Workers. No framework was added.

**Accepted.** One more account to look after. Free-plan limits: check the current figures before launch, because Cloudflare's pricing page could not be opened from the build environment.

**Rejected.** Next.js (a second renderer and a rewrite, for nothing the site lacks). Running the site in Supabase Edge Functions (no static files, no custom-domain page hosting).
