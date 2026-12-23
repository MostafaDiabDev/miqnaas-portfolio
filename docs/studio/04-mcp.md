> **Built since.** This was the design. What exists is described in [../platform/06-ai-connect.md](../platform/06-ai-connect.md).

# ChatGPT and Claude through MCP: design, not built

Nothing in this release pretends to be an MCP server. It needs a process that runs on the internet, which GitHub Pages cannot provide.

## What is ready

- `src/studio/operations.js` takes a signed-in Supabase client and has no browser code in its content and publishing functions, so a server can call it unchanged.
- The database checks permission, version and content on every call, whoever makes it.
- Publishing names one exact version. Every action is logged with its user.

## What to build

| Part | Choice |
|---|---|
| Host | Supabase Edge Function or Cloudflare Worker |
| Transport | Streamable HTTP at `/mcp` |
| Sign-in | OAuth 2.1 with PKCE. Each person signs in as themselves; the server acts with that person's token. No service key |
| Scopes | `content:read`, `content:draft`, `design:draft`, `publish:request`, `publish:approve` |
| Revoking | Per person and per client, from the Integrations screen |

A new table `mcp_grants (user_id, client, scopes, expires_at, revoked_at)` and a check that combines the role with the scopes, so an assistant can never do more than its user, and usually less.

## Tools

| Tool | Operation |
|---|---|
| list_pages, get_page, list_projects, list_media, get_theme | `list_pages`, `get_item`, `list_projects`, `list_media`, `get_theme` |
| create_page_draft, create_project_draft | `create_draft` |
| update_page_blocks, add_section, reorder_sections, update_project, update_theme, update_seo | read, change the document, `validate_draft`, `save_draft` with the version |
| get_preview, get_diff | preview link for signed-in people; `diff` in `src/admin/lib/publish.js` |
| validate_draft, request_publish, restore_revision | same names |
| publish_revision | only with an approval, below |

## Approval rule

An assistant may edit drafts and ask for publishing. `publish_revision` needs a record that a person with publish permission approved **that item at that version** in the studio, less than 15 minutes ago and once only. Any later edit changes the version and cancels the approval.

## Risks to handle there

Text from requests or pages may contain instructions for the assistant: return it as data, and never expose requests through MCP in the first version. Rate-limit per grant. Log the client name with each action.
