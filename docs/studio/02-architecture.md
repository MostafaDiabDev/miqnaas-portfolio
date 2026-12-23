# Miqnaas Studio: architecture

```
content/seed.mjs ─┐                         ┌─ tools/build.mjs ─ static pages, both languages, sitemap
                  ├─ src/studio/render.js ──┼─ src/app.js ────── newer content in the visitor's browser
published_content ┘   (one renderer)        └─ src/admin/preview.js  builder canvas and private preview

src/admin/screens ─ src/studio/operations.js ─ database functions ─ content_items (drafts)
                          │                                          content_revisions (append-only)
                          └─ later: MCP server                       published_content (public)
```

- `src/studio/schema.js`: kinds of content, blocks, style choices, validation. Forms, builder and checks are generated from it.
- `src/studio/render.js`: the only code that makes HTML. It escapes every value. Content never contains markup or scripts.
- `src/studio/operations.js`: the service layer. No screen talks to the database directly, except sign-in and the audio upload.
- `src/admin/lib`: interface kit, forms, draft engine, publishing. `src/admin/screens`: one file per area.

## Database

```mermaid
erDiagram
  auth_users ||--o| user_roles : has
  role_permissions }o--|| user_roles : "grants by role"
  auth_users ||--o| profiles : has
  content_items ||--|{ content_localizations : "title, slug per language"
  content_items ||--o{ content_revisions : "history"
  content_items ||--o| published_content : "public copy"
  content_revisions ||--o| published_content : "is live"
  content_items ||--o{ content_links : "uses items"
  content_items ||--o{ media_references : uses
  media_assets ||--o{ media_references : "used by"
  messages ||--o{ lead_notes : has
  auth_users |o--o{ messages : "assigned to"
  auth_users |o--o{ audit_events : did
```

`site_settings` stays one row: sound, motion, form, older budget ranges, and a version number.

**Why one content table.** The suggested tables for projects, services, articles, clients, testimonials, team, categories, templates, theme, navigation and SEO all need the same things: draft, versions, publish, restore, archive, languages. One `content_items` table with a checked document gives them once. What must be unique or searched (slugs, titles, links, media use) is kept in real columns with constraints. `redirects` is not created, because GitHub Pages cannot send one.

**Statuses of requests.** `status` keeps its meaning (new, read, archived). The sales pipeline is the separate column `stage`.

## Permissions

Decided in the database (`private.can`), by row level security and inside every function. Hidden buttons are only a courtesy.

| | Owner | Administrator | Publisher | Editor | Sales | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Read content and media | ✓ | ✓ | ✓ | ✓ | | ✓ |
| Create and edit drafts, upload | ✓ | ✓ | ✓ | ✓ | | |
| Publish, unpublish, order, feature | ✓ | ✓ | ✓ | | | |
| Edit and publish theme, header, footer, templates | ✓ | ✓ | ✓ | | | |
| Archive media | ✓ | ✓ | | | | |
| Read, update, assign, export requests | ✓ | ✓ | | | ✓ | |
| Delete requests | ✓ | ✓ | | | | |
| Form, motion and sound settings | ✓ | ✓ | | | | |
| Activity log | ✓ | ✓ | ✓ | | | |
| Users and roles | ✓ | | | | | |

An account with a verified second factor has no role until the factor is used in that session. The last owner cannot be removed. Everyone in the old `private.admins` becomes an owner.

## Operations

All return data or throw `StudioError(code)`. `version` is the version the caller read; a newer one gives `conflict`.

| Operation | Permission | Notes |
|---|---|---|
| `list_items(kind)`, `list_pages`, `list_projects`, `get_item`, `get_global`, `get_theme` | content.read | drafts |
| `create_draft(kind, key, doc)` | *area*.write | |
| `save_draft(id, version, doc)` | *area*.write | autosave; structure, links and slugs checked |
| `save_version(id, version, note)` | *area*.write | adds to the history |
| `validate_draft(item)` | none | same rules as the forms |
| `request_publish(id, version)` | *area*.write | for one exact version |
| `publish_revision(item, note)` | *area*.publish | one transaction: check, freeze revision, copy to public |
| `unpublish`, `archive`, `restore_revision` | *area*.publish / write | restoring only makes a draft |
| `reorder(kind, ids)`, `feature_projects(ids)` | publish | |
| `list_media`, `add_media`, `update_media`, `archive_media` | media.* | private until published; files in use cannot be archived |
| `list_leads`, `update_lead`, `add_note`, `export_leads` | leads.* | |
| `get_settings`, `update_settings(patch, version)` | settings.write | |
| `list_users`, `set_role` | users.manage | |

*area* is `design` for theme, header, footer, templates and sections, and `content` for the rest.

## Blocks

`{id, type, schemaVersion, variant, props, responsive, motion, bindings}`. 22 types: the 18 requested, plus the four the homepage needs (industries strip, goal finder, customer journey, articles). To add one: describe it in `schema.js`, draw it in `render.js`, style it in `blocks.css`. The tests then check it for unsafe output and valid defaults.

The wing is a protected variant of Hero: only its words and button can be edited, and only one is allowed per page. Scroll scenes have a fixed layout and can only be hidden per device.

## How a page reaches a visitor

1. A build bakes everything published into static pages (`/slug/`, `/projects/slug/`, `/services/slug/`, `/insights/slug/`, and the same under `/en/`).
2. In the browser, `app.js` asks whether something newer is published and swaps it in before anything moves. If the CMS does not answer in 1.5 seconds, the baked page stands.
3. A page published after the last build has no file yet. GitHub Pages serves `404.html`, which finds the page by its address. Visitors see it normally, but the server's status is 404, so search engines ignore it until the next build (twice a day, or started by hand).
