#!/usr/bin/env bash
# Check 04: design CSS split losslessly into base.css + blocks/*.css; preset vars only from
# theme.json; every var() resolves; front end loads base.css and no block CSS yet.
set -euo pipefail
cd "$(dirname "$0")/../.."

fail=0
err() { echo "FAIL: $*"; fail=1; }

python3 -I tests/lib/css_split.py --check || err "css_split.py --check failed"

base=http://localhost:10003
css=app/public/wp-content/themes/villeda/assets/css
html=$(curl -s "$base/") || html=""

href=$(echo "$html" | grep -oE "<link[^>]+href=['\"][^'\"]*/wp-content/themes/villeda/assets/css/base\.css[^'\"]*['\"]" \
  | head -1 | sed -E "s/.*href=['\"]([^'\"]*)['\"].*/\1/") || href=""
if [ -n "$href" ]; then
  href=$(echo "$href" | sed 's/&#038;/\&/g; s/&amp;/\&/g')
  code=$(curl -s -o /dev/null -w '%{http_code}' "$href") || code=""
  [ "$code" = "200" ] || err "base.css ($href) returned HTTP '$code'"
else
  err "front end does not link assets/css/base.css"
fi

# Header/footer blocks arrive in Task 5: until then no block stylesheet may load.
# (Task 5 replaces this with: blocks/header.css + mega-menu.css + footer.css only when the page has those blocks.)
echo "$html" | grep -q 'assets/css/blocks/' && err "front end links a stylesheet from assets/css/blocks/"
echo "$html" | grep -q "id=['\"]villeda-block-" && err "front end outputs a villeda-block-* style"

size=$(wc -c < "$css/base.css" | tr -d ' ')
[ "$size" -gt 10240 ] || err "base.css is only $size bytes (<10 KB)"

[ "$fail" -eq 0 ] || exit 1
echo "04-css: all checks passed"
