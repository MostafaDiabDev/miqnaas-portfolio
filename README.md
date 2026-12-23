# Miqnaas website

Static site: upload the contents of `dist/` to any host. No server code.

    npm install
    npm run build      # src/ + public/ -> dist/
    npm run preview

- `src/index.html`, `styles.css`, `app.js`: page, design tokens, menu, dialog, filters, project finder
- `src/cinema.js`: scroll sequence, pointer, adaptive quality, fallback to the still wing
- `src/motion.js`: scroll engine; gives every `[data-track]` section a `--p` from 0 to 1. `src/sections.css` turns it into movement (rules under `.motion`; without them the page is complete and static)
- `src/titan.js`: WebGL wing (three.js 0.160, one draw call)
- `public/wing.glb`: 24 feathers. Rebuild with `npm run wing` (Python: numpy scipy scikit-image pillow)
- `art/`: original artwork from Figma. `npm run media` regenerates the images

Decisions
- Each feather mesh is cut along the feather edge painted in `art/wing-source.png`. Add an output path to `tools/build_wing.py` to draw the cuts over the artwork.
- The artwork contains the approved lighting. The shader multiplies it by "studio light now / studio light at rest", so the still wing matches the design and reflections move when it turns.
- Render sharpness drops in steps only when frames are measurably late. Rendering stops offscreen and in hidden tabs.
- `?performance` in the URL adds a button that measures real frame rate on the device in hand.
- Pushing to `main` publishes to GitHub Pages (`.github/workflows/deploy.yml`).
- `og:url` and `og:image` in `src/index.html` hold the public address; change them if you add a custom domain.
- `src/depth.js` + `public/*-map.webp`: live light and depth in the project photos (`npm run depth` rebuilds the maps with `tools/build_depth.py`)
- `src/en.js`: the English for every Arabic text. `/en/` is built from the same content; the build stops if a text has no English
- `src/brief.js`: the guided brief. `src/sound.js`: synthesised sound, off until a visitor turns it on

## Miqnaas Studio

`/admin/` manages the whole site: pages with a visual builder, projects, services, articles, theme, media, requests, users. Read [docs/studio](docs/studio): [plan](docs/studio/01-audit-and-plan.md), [architecture](docs/studio/02-architecture.md), [setup and rollback](docs/studio/03-setup-and-deployment.md), [MCP design](docs/studio/04-mcp.md), [QA](docs/studio/05-qa-report.md).

**The database files `supabase/4-studio.sql` and `5-studio-content.sql` must run before this version goes live.**
