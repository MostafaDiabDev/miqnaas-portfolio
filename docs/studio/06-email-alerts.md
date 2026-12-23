# Email alerts for new requests

A brief is stored first. A database trigger then adds an alert and wakes the `lead-alert` function, which sends the email through Resend. If anything in that chain fails, the request is still stored and the alert is tried again.

| Part | Where |
|---|---|
| Addresses, on/off, queue, retries | `supabase/6-alerts.sql`, in the `private` schema. `site_settings` is public, so nothing about alerts is stored there. |
| Sending | `supabase/functions/lead-alert/` (`alert.js` is the same file the tests run) |
| Screen | Studio, Marketing, Email alerts (owner and administrator) |

- **Retries:** after 2, 10, 30, 120, 360 and 720 minutes, then marked "Not sent". The dashboard shows a notice and a "Send again" button.
- **No duplicates:** each alert carries an `Idempotency-Key`, so Resend recognises a repeated send.
- **Floods:** 5 emails per run and 30 an hour. The rest wait. Test emails: 10 an hour.
- **Access:** the function has no database key. A random token, made and kept in Supabase Vault, lets it collect alerts and report on them, nothing else. The function is deployed without Supabase's login check for that reason.
- **Privacy:** with "Show the request in the email" on, the client's name, email and answers pass through Resend. Off, the email only says that a request arrived. The function logs the failure reason, never personal details.

## Setup

1. Run `supabase/6-alerts.sql` (after `4-studio.sql`). It turns on `pg_net` and `pg_cron`.
2. Deploy the function: `supabase functions deploy lead-alert --no-verify-jwt`.
3. In Resend, create an API key with **sending access** only. Save it in Supabase as the Edge Function secret `RESEND_API_KEY`. Never in Git or in the studio.
4. In the studio, add the address, turn alerts on, save, and send a test email.

Until a domain is verified in Resend, keep the sender `onboarding@resend.dev`. Email then only reaches the address of the Resend account itself. After verifying a domain, change the sender in the studio.

## Turning it off

Untick the setting in the studio. To remove it completely: `select cron.unschedule('lead-alerts'), cron.unschedule('lead-alerts-tidy'); drop trigger alert_new_lead on public.messages;`
