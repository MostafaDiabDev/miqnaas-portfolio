# Handing the platform to a client

An owner cannot step down until another owner has really signed in. An unaccepted invitation does not count, so nobody can be locked out (`supabase/8-handover.sql`).

- [ ] Email works for addresses outside the Supabase organisation (custom SMTP, below)
- [ ] Studio, Users, **Invite someone**: the client's address, role **Owner**
- [ ] The client opens the link and chooses their own password. Nobody else sees it
- [ ] The client turns on the second step under **My account**
- [ ] The client logs out, logs in again, opens Users and publishes a small change
- [ ] The client changes the previous owner's role, or pauses the account
- [ ] Both check the activity log: the invitation and each role change, with person and time
- [ ] Transfer the Supabase project, the Cloudflare Worker, the domain and the repository to the client's own accounts
- [ ] Replace every secret in `03-launch-and-rollback.md` after the transfer
- [ ] Previous assistants: Integrations, revoke. The client connects their own

Tested in a browser from invitation to the previous owner stepping down, against a stand-in for Supabase. Not yet tested with a real email.

## Custom SMTP
Supabase's built-in email reaches only members of the Supabase organisation and only a few messages an hour. Clients and employees need this first:
1. Own a domain and add it at an email service (Resend, for example).
2. Add the DNS records it asks for (SPF, DKIM). **This changes DNS and needs approval.**
3. Supabase, Authentication, Emails, SMTP: host, port 465, user, password, sender such as `no-reply@domain`.
4. Invite an address outside the organisation and complete the whole path.

The alert email for new project requests uses the same domain and `RESEND_API_KEY`.
