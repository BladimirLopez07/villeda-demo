#!/usr/bin/env bash
# Check 04: design CSS (vl.css, vl-pages.css, the Home and Producto boards' inline styles) split losslessly into base.css + blocks/*.css; preset vars only from
# theme.json; every var() resolves; front end loads base.css and only the CSS of the blocks on the page.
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

# Only the CSS of the blocks rendered on the page may load (linked or inlined): header (+ mega-menu), footer and
# the Home blocks (data-vl-block) present on /.
blk=$( { echo "$html" | grep -oE "/assets/css/blocks/[a-z0-9_-]+\.css" | sed -E 's|.*/([a-z0-9_-]+)\.css|\1|' || true
         echo "$html" | grep -oE "id=['\"]villeda-block-[a-z0-9_-]+-inline-css" | sed -E 's/.*villeda-block-([a-z0-9_-]+)-inline-css/\1/' || true
       } | grep . | sort -u | tr '\n' ' ' ) || blk=""
want=$( { echo "$html" | grep -oE 'data-vl-block="[a-z0-9-]+"' | sed -E 's/data-vl-block="(.*)"/\1/' | grep -vx header || true
          echo header; echo mega-menu
          # Dependencies (plan, Global constraints): the carousel's card classes live in tarjeta-producto.css, the dock's chat bubble in chatbot.css.
          grep -q 'data-vl-block="carrusel-productos"' <<< "$html" && echo tarjeta-producto
          grep -q 'data-vl-block="dock-movil"' <<< "$html" && echo chatbot
          true; } | sort -u | tr '\n' ' ' ) || want=""
[ "$blk" = "$want" ] || err "block CSS on the front end is '$blk', expected only the CSS of the blocks on the page: '$want'"

size=$(wc -c < "$css/base.css" | tr -d ' ')
[ "$size" -gt 10240 ] || err "base.css is only $size bytes (<10 KB)"

[ "$fail" -eq 0 ] || exit 1
echo "04-css: all checks passed"
