---
name: verify-villeda
description: Use to verify the Villeda WordPress theme/plugin work — runs the project checks and the visual check.
---

# Verify Villeda

## Prerequisites
- Local app running with the site "villeda-demo" started.
- Site reachable at http://localhost:10003.
- `bin/wp` (from the project root) for WP-CLI.

## Run
```
bash tests/run.sh
```
All lines must be `PASS`.

## Checks
- `01-import`: canvas import integrity.
- `02-theme`: villeda theme active, theme.json equals DesignSystem §09 plus the documented `ALLOWED_ADDITIONS` in `tests/lib/themejson.py` (values checked against `css/vl.css` `:root`), preset CSS vars on the front end (incl. theme spacing-50, not the WP default scale).
- `03-fonts`: self-hosted woff2 fonts declared and served (HTTP 200), latin subset recorded in SOURCES.txt, OFL present, no Google Fonts requests.
- `04-css`: lossless CSS split (`css/vl.css` + `css/vl-pages.css` → `base.css` + `blocks/<slug>.css`, every rule in the file its owner rules say); preset vars only from theme.json (no `--wp--preset--`/`--wp--custom--` definitions in theme CSS); every `var()` resolves; front end links base.css (200) and no block CSS yet.

## Visual check
Compare http://localhost:10003/ with the matching canvas boards at 1440, 834 and 390 px (added in Task 5).
