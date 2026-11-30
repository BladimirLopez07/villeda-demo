#!/usr/bin/env bash
# Check 12: the step-3+ pages (tests/visual/page.mjs): per page, full-page screenshots of WordPress and its board at
# 1440/834/390 (out/pages/<page>/, for review), no overflow / console errors / axe wcag2a+aa violations, and the page's
# behaviour assertions. One headless browser.
set -uo pipefail
cd "$(dirname "$0")/../../tests/visual"

if [ ! -d node_modules ]; then
  npm ci --silent || { echo "FAIL: npm ci in tests/visual"; exit 1; }
fi

node page.mjs
