#!/usr/bin/env bash
# Check 04: design CSS (vl.css, vl-pages.css, Home board inline style) split losslessly into base.css + blocks/*.css; preset vars only from
# theme.json; every var() resolves; front end loads base.css and only header/mega-menu/footer block CSS.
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

# Only the header/footer blocks are on the page, so only their CSS may load (linked or inlined).
blk=$( { echo "$html" | grep -oE "/assets/css/blocks/[a-z0-9_-]+\.css" | sed -E 's|.*/([a-z0-9_-]+)\.css|\1|' || true
         echo "$html" | grep -oE "id=['\"]villeda-block-[a-z0-9_-]+-inline-css" | sed -E 's/.*villeda-block-([a-z0-9_-]+)-inline-css/\1/' || true
       } | grep . | sort -u | tr '\n' ' ' ) || blk=""
[ "$blk" = "footer header mega-menu " ] || err "block CSS on the front end is '$blk', expected only 'footer header mega-menu'"

size=$(wc -c < "$css/base.css" | tr -d ' ')
[ "$size" -gt 10240 ] || err "base.css is only $size bytes (<10 KB)"

[ "$fail" -eq 0 ] || exit 1
echo "04-css: all checks passed"
