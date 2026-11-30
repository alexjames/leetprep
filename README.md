# Flashcards

A tiny static flashcard site. Cards live in this repo as JSON files; Cloudflare builds
and hosts the site on its free tier and redeploys every time you push. Study progress is
saved in your browser (and can be exported / imported).

Included: 77 cards on the OWASP Zero Trust Architecture Cheat Sheet, split into 9 topics.

## One-time setup on Cloudflare

1. Push this folder to a GitHub repo (public or private; Cloudflare can read either).
2. In the Cloudflare dashboard, create a **Pages** project from Git: **Workers & Pages >
   Create > Pages > Connect to Git**, then pick the repo.
3. Use these build settings:

   | Setting | Value |
   | --- | --- |
   | Framework preset | None |
   | Build command | `python3 scripts/build.py` |
   | Build output directory | `dist` |
   | Root directory | *(leave empty)* |

4. Save and deploy. Your site appears at `https://<project-name>.pages.dev`.

From then on, every push to the production branch rebuilds and redeploys, and pushes to
other branches get their own preview URL.

### Alternative: Workers static assets

Cloudflare also hosts static sites through Workers (Git-connected via Workers Builds).
If your dashboard steers you there, use the same build command (`python3 scripts/build.py`)
and add a `wrangler.jsonc` at the repo root:

```jsonc
{
  "name": "flashcards",
  "compatibility_date": "2026-11-30",
  "assets": { "directory": "./dist" }
}
```

Don't commit that file if you use the Pages route above; Pages treats a Wrangler config
differently and it's not needed there. The `_headers` file works on both.

### Free-tier limits (as published by Cloudflare)

- Pages, Free plan: 500 builds per month, 1 build at a time, 20-minute build timeout,
  20,000 files per site, 25 MiB per file.
- Workers Builds, Free plan: 3,000 build minutes per month, 20-minute timeout, 1 concurrent build.

This site is a few dozen small files, so it sits far below all of these. Limits change, so
check Cloudflare's docs if it matters.

## Adding cards

Add or edit a file in `cards/` and push. The build validates your JSON, regenerates the
topic list and redeploys, usually within a minute or two.

Each file is one topic:

```json
{
  "topic": "OAuth 2.0",
  "description": "Optional one-line description shown on the topic list",
  "cards": [
    { "front": "What does the 'state' parameter protect against?", "back": "CSRF on the authorization response." },
    { "front": "Name the four grant types", "back": "- Authorization code\n- Client credentials\n- ...\n(use \\n for line breaks)" }
  ]
}
```

- Files are listed in filename order, so a numeric prefix (`01-`, `02-`, ...) controls ordering.
- Each `front` must be unique within its file. Progress is keyed on the front text, so
  **editing a card's front resets its progress**; editing the back doesn't.
- A malformed file makes the build fail (the error is in the deployment's build log) and
  Cloudflare keeps serving the previous version.

## Studying

- Pick one or more topics, then **Study selected**.
- Click the card or press Space/Enter to flip.
- Right arrow = got it, left arrow = needs review, Esc = back to topics.
- At the end of a round you can **Review missed** cards.
- Options: shuffle, and skip cards you already know.

## Progress and backups

Progress (known / needs review per card) is stored in `localStorage`, so it stays in one
browser on one device. Use **Export** and **Import** on the home screen to back it up or
carry it to another device. Clearing site data or using a private window wipes it.

## Preview locally

Browsers block `fetch` on `file://` pages, so build and serve the output:

```
python3 scripts/build.py
python3 -m http.server 8000 --directory dist
```

Then open http://localhost:8000.

## Files

| Path | Purpose |
| --- | --- |
| `index.html`, `app.js`, `style.css` | The site |
| `cards/*.json` | Your cards, one file per topic |
| `scripts/build.py` | Cloudflare build command: validates cards, writes `manifest.json`, assembles `dist/` |
| `scripts/build_manifest.py` | Card validation and topic list generation (used by `build.py`) |
| `_headers` | Security and no-cache headers (copied into `dist/`) |
| `manifest.json` | Topic list; regenerated on every build |

Content note: the Zero Trust cards are derived from the OWASP Cheat Sheet Series, which is
licensed CC BY-SA 4.0. If you publish them, keep that attribution.
