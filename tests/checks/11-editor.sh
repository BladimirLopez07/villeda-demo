#!/usr/bin/env bash
# Check 11: headless editor test (tests/visual/editor.mjs, Playwright). Creates a test administrator
# (login prefix vl-editor-test-, random password, deleted at the end), opens "Inicio" in the block editor and tests
# assets/js/block-fields.js: Spanish labels from vlLabel, the sidebar fields, the "Villeda" inserter category,
# image and array generators (temporary test-only block, nothing shipped), save + front end, the Site Editor
# header/footer parts without block errors, no console errors; then restores "Inicio" and removes the user.
# Screenshots: tests/visual/out/editor/. One headless Chromium, closed at the end.
set -uo pipefail
cd "$(dirname "$0")/../../tests/visual"

if [ ! -d node_modules ]; then
  npm ci --silent || { echo "FAIL: npm ci in tests/visual"; exit 1; }
fi

node editor.mjs
