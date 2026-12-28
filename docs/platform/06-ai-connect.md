# Miqnaas AI Connect

ChatGPT or Claude, from its own app, works on the site's drafts as the person who connected it. It is not a chatbot in the dashboard and no model runs here.

**Address:** `https://DOMAIN/mcp` (Streamable HTTP, official MCP SDK 2.6). Shown with a copy button under Integrations.

## Connect

**Claude:** Settings, Connectors, Add custom connector, paste the address, connect.
**ChatGPT:** Settings, Connectors, developer mode on, create a connector, paste the address, OAuth. A paid plan or the workspace administrator may be needed.

Then, on our own screen: log in (with the second step if you use it), check the name and the address it returns to, choose permissions and how long, Allow. "Publish a version you approved first" is off unless you tick it.

The menus of both apps change. If a name differs, look for "custom connector" and "MCP".

## Permissions

`content:read`, `design:read`, `media:read`, `seo:read`, `content:draft`, `seo:draft`, `design:draft`, `publish:request`, `publish:approve`.

They are chosen on our screen and kept in our database, not in the token. Supabase's OAuth server only knows identity scopes. The effect is stricter: a change or a revocation counts on the very next call. `media:write` is not offered, because no tool uploads files.

## Tools

| | |
|---|---|
| Read | get_site_overview, list_pages, get_page, list_projects, get_project, list_services, list_articles, get_article, list_media, list_blocks, get_theme, get_navigation, get_footer, get_motion_settings, get_seo, get_revision_history |
| Create drafts | create_page_draft, create_project_draft, create_service_draft, create_article_draft |
| Edit drafts | update_page, update_page_blocks, add_section, duplicate_section, remove_section, reorder_sections, update_section_props, update_responsive_settings, update_project, update_service, update_article |
| Design drafts | update_theme, update_header, update_footer, update_motion_settings |
| Search | update_seo, validate_seo, suggest_redirect |
| Review | validate_draft, get_preview, get_diff, request_publish, restore_revision |
| Publish | publish_revision, only with an approval |

Input rules are generated from `src/studio/schema.js`, the same source as the studio's forms.

## What it cannot do

Client requests, people, roles, settings, secrets, SQL, code, uploads, deleting, archiving, unpublishing, changing its own permissions. A few things stay with people even in drafts: marking a project as client work, and approving a legal text.

## How a call is checked

1. The token: signature, issuer, expiry, and that it was made for this server (`aud`).
2. The connection: that person, that application, not expired or revoked, at most 120 calls a minute.
3. The input: strict schema, unknown fields refused, 512 KB at most, 25 seconds at most.
4. The database: role **and** grant, exact version, content rules, at most 30 changes a minute and 500 a day. A repeated `idempotency_key` does nothing twice.
5. The record: person, application, tool, item, version, result.

The same token used directly against the database API meets the same limits: it reads what was granted, and can change something only through the one function that checks, limits and records it.

**Instructions hidden in content** are returned as data and marked so. They cannot widen access, because access never depends on what the assistant was told.

**Open registration.** For ChatGPT and Claude to connect, anyone may register an application with Supabase. A registration alone opens nothing: our screen only offers "Allow" for the addresses in `mcp_hosts`, and the database refuses the rest.
