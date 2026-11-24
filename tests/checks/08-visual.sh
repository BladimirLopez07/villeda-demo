#!/usr/bin/env bash
# Check 08: headless visual diff (tests/visual/diff.mjs, Playwright + pixelmatch + axe-core).
# --page parts: header/footer on /?p=1 vs the Header/Footer boards; --page home: / vs the Main board (blocks not
# built yet are listed as `pending` in thresholds.json). At 1440/834/390: per-block pixel ratio under
# tests/visual/thresholds.json, reference blocks missing in WordPress, no horizontal overflow, no console
# errors, no axe wcag2a/wcag2aa violations. --interact: header behaviour on /?p=1 (tests/visual/interact.mjs).
# One headless Chromium for the whole run, closed at the end. PNGs and report.json land in tests/visual/out/<page>/.
set -uo pipefail
cd "$(dirname "$0")/../../tests/visual"

if [ ! -d node_modules ]; then
  npm ci --silent || { echo "FAIL: npm ci in tests/visual"; exit 1; }
fi

node diff.mjs --page parts --page home --interact
