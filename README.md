# Miqnaas website

Static site: upload the contents of `dist/` to any host. No server code.

    npm install
    npm run build      # src/ + public/ -> dist/
    npm run preview

- `src/index.html`, `styles.css`, `app.js`: page, design tokens, menu, dialog, filters, project finder
- `src/cinema.js`: scroll sequence, pointer, adaptive quality, fallback to the still wing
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
- Enquiries go to Formspree form `mrpkogqj`. To change it, set `enquiry-endpoint` (a form service that emails you) or `enquiry-email` (opens the visitor's mail app) at the top of `src/index.html`, then build. With both empty the form is a demo and sends nothing.
