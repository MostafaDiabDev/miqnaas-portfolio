# Miqnaas platform: architecture

```mermaid
flowchart LR
  V[Visitor] --> W[Server: Cloudflare Worker]
  P[Person in the studio] --> W
  A[ChatGPT or Claude] -->|/mcp, the person's own token| W
  W -->|public key| D[(Supabase database)]
  W -->|public key| F[(Private files)]
  W <--> K[(Last confirmed copy)]
  P -->|their own token| D
  P -->|their own token| E[studio-api function]
  E -->|privileged key, never leaves Supabase| D
  A -. sign-in .-> S[Supabase Auth, OAuth 2.1]
  D --> L[lead-alert function] --> R[Resend]
```

| Part | Where | What it does |
|---|---|---|
| Server | `worker/` | Pages, files, previews, redirects, sitemap, health, MCP. Holds no secret |
| Page renderer | `src/studio/page.js`, `render.js` | The only code that makes a page. The static build and the server share it |
| Studio | `src/admin/` | Unchanged design. New: publishing requests, redirects, health, AI Connect, invitations |
| Rules | `supabase/7-platform.sql` | Permissions, publishing, approvals, connections. Every caller meets the same rules |
| Privileged function | `supabase/functions/studio-api/` | Invite, pause and restore accounts; check what an uploaded file really is |
| Alerts | `supabase/functions/lead-alert/` | Email when a request arrives |

## How a page is right at once

Every public change adds one to `site_state.version`. For each visit the server asks for that number, and reads the content again only when it has grown. An answer is reused for at most **one second**. Before saying "not found" it asks again, so a new page works immediately.

- HTML is sent with `no-cache` and an ETag, so browsers and CDNs always check. A withdrawn page becomes 404 even for someone who has a copy.
- There is no cache to clear, so there is no clearing that can fail. The studio also calls `/api/refresh` after publishing. If that call fails, the site is still right within a second.

## When the database is away

The server keeps the last snapshot it confirmed, in memory and in Cloudflare KV, and confirms it at least hourly. During an outage it serves that copy with `x-content-state: last-confirmed`, for at most 24 hours, then answers 503. It never uses the bundled seed content.

The static build (`tools/build.mjs`) stops when it cannot read complete content. Seed content is used only with `CMS=off`.

## Sessions and cookies

The studio sends its token in a header; the server ignores cookies, so another website cannot act for a signed-in person (no CSRF surface). The token is kept in browser storage by Supabase's library. Moving it to an HttpOnly cookie would mean passing every database, file and sign-in call through the server. What protects it instead is a policy that allows scripts only from our own files. This is a known, accepted trade-off.

## Environments

| | Local | Preview / staging | Production |
|---|---|---|---|
| Server | `npm run dev` | `miqnaas-staging` | `miqnaas` |
| Database | stand-in used by the tests | Supabase `miqnaas-staging`, no client data | Supabase `miqnaas-website` |
| Search engines | blocked | blocked by header and robots | allowed |

Addresses are in `wrangler.jsonc`. A build refuses to run while any value still says `REPLACE`.
