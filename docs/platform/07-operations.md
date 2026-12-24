# Running it

| Look at | For |
|---|---|
| Studio, System health | Failed alerts, failed or stuck publishing, unchecked files, waiting requests |
| Studio, Activity log | Who did what, and through which assistant |
| `/healthz` | Is the server running, and which release |
| `/readyz` | 200: content is confirmed. 503: it cannot be confirmed, so visitors see the notice; or a setting is missing |
| Cloudflare, Workers Logs | One JSON line per event, with a request id |
| Supabase, Logs | Sign-ins, refused calls, function errors |

## Events in the server log

`content_unconfirmed`, `no_content`, `crash`, `response` (5xx), `mcp_refused`, `mcp_tool`, `hourly`, `vitals`.

Never logged: tokens, passwords, keys, addresses with preview tokens, message text, client details, tool content.

## When to act

| Signal | Warn | Act now |
|---|---|---|
| `/readyz` not 200 (visitors see no content) | at once | 2 minutes |
| `crash` | 1 in an hour | 5 in 5 minutes |
| Alerts not sent | 1 | 3, or the oldest over 1 hour |
| Publishing stuck | 1 | |
| `mcp_refused` for one person | 20 in an hour | 100 in an hour: revoke and ask them |

Point an uptime service at `/readyz` (every minute). **Not set up:** it needs an account of yours.

## Common problems

| You see | Usually | Do |
|---|---|---|
| Every page says 503 | Supabase is paused or down | Open its dashboard. Free projects pause after about a week without use |
| Published but not visible | Published another item, or it is hidden on this device | Compare the version in `/readyz` before and after |
| "A file has not been checked" | `studio-api` is not deployed, or `STUDIO_ORIGINS` lacks this address | Fix it, then Check file in the media library |
| The assistant says 401 | Expired, revoked, or `mcp_resource` differs from the address | Integrations shows which |
| Invitation does not arrive | Supabase's own mail limit | Wait an hour, or add SMTP |

## Keeping records

- Activity log: kept, cannot be edited, no automatic deletion. Review after 24 months.
- Assistant call counts: one hour. Previews: seven days after they end. Hashed visitor addresses: one day.
- Client requests: until you delete them. Decide a period in the privacy policy.
