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
- `02-theme`: villeda theme active, theme.json equals DesignSystem §09, preset CSS vars on the front end.
- `03-fonts`: self-hosted woff2 fonts declared and served (HTTP 200), latin subset recorded in SOURCES.txt, OFL present, no Google Fonts requests.

## Visual check
Compare http://localhost:10003/ with the matching canvas boards at 1440, 834 and 390 px (added in Task 5).
