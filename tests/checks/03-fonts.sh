#!/usr/bin/env bash
# Check 03: theme fonts are self-hosted woff2, served with 200, declared via @font-face, no Google Fonts requests.
set -euo pipefail
cd "$(dirname "$0")/../.."

fail=0
err() { echo "FAIL: $*"; fail=1; }

base=http://localhost:10003
dir=app/public/wp-content/themes/villeda/assets/fonts
urlpath=/wp-content/themes/villeda/assets/fonts
html=$(curl -s "$base/") || html=""

# family|style|file
faces='Cormorant Garamond|normal|cormorant-garamond.woff2
Cormorant Garamond|italic|cormorant-garamond-italic.woff2
Manrope|normal|manrope.woff2
Jost|normal|jost.woff2'

while IFS='|' read -r fam style f; do
  # extract @font-face blocks, find one matching family+style+src under the theme fonts dir
  ok=$(echo "$html" | python3 -I -c '
import re,sys
fam,style,f,up=sys.argv[1:5]
h=sys.stdin.read()
for b in re.findall(r"@font-face\s*\{[^}]*\}",h):
    if re.search(r"font-family:\s*[\"\x27]?"+re.escape(fam)+r"[\"\x27]?\s*;",b) \
       and re.search(r"font-style:\s*"+style+r"\s*;",b) \
       and re.search(re.escape(up)+"/"+re.escape(f),b):
        print("yes"); break
' "$fam" "$style" "$f" "$urlpath") || ok=""
  [ "$ok" = "yes" ] || err "no @font-face for $fam $style with src under $urlpath/$f"

  code=$(curl -s -o /dev/null -w '%{http_code}' "$base$urlpath/$f") || code=""
  [ "$code" = "200" ] || err "$urlpath/$f returned HTTP '$code'"

  if [ -f "$dir/$f" ]; then
    file "$dir/$f" | grep -q 'Web Open Font Format (Version 2)' || err "$f is not WOFF2"
    size=$(wc -c < "$dir/$f")
    [ "$size" -gt 10240 ] || err "$f is only $size bytes (<10 KB)"
  else
    err "missing $dir/$f"
  fi
done <<< "$faces"

# SOURCES.txt: 4 lines, each latin subset
if [ -f "$dir/SOURCES.txt" ]; then
  [ "$(grep -c . "$dir/SOURCES.txt")" = "4" ] || err "SOURCES.txt must have 4 lines"
  [ "$(awk -F'\t' '$5=="latin"' "$dir/SOURCES.txt" | wc -l | tr -d ' ')" = "4" ] || err "SOURCES.txt: all 4 lines must have subset 'latin'"
else
  err "missing $dir/SOURCES.txt"
fi

# No Google Fonts requests
echo "$html" | grep -qE 'fonts\.(googleapis|gstatic)\.com' && err "front-end HTML references Google Fonts"
grep -qE 'fonts\.(googleapis|gstatic)\.com' app/public/wp-content/themes/villeda/assets/css/base.css && err "base.css references Google Fonts"

# License
if [ -f "$dir/OFL.txt" ]; then
  grep -q 'SIL Open Font License' "$dir/OFL.txt" || err "OFL.txt lacks 'SIL Open Font License'"
else
  err "missing $dir/OFL.txt"
fi

[ "$fail" -eq 0 ] || exit 1
echo "03-fonts: all checks passed"
