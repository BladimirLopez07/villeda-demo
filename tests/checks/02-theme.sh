#!/usr/bin/env bash
# Check 02: villeda theme active, theme.json equals DesignSystem §09, preset CSS vars on the front end.
set -euo pipefail
cd "$(dirname "$0")/../.."

fail=0
err() { echo "FAIL: $*"; fail=1; }

active=$(bin/wp theme list --status=active --field=name 2>/dev/null | tr -d '[:space:]') || active=""
[ "$active" = "villeda" ] || err "active theme is '$active', expected villeda"

python3 -I tests/lib/themejson.py || err "theme.json check failed"

html=$(curl -s http://localhost:10003/) || html=""
# Here-strings, not `echo | grep -q`: with pipefail the early exit of grep -q SIGPIPEs echo once the page is large (Task 6 made it so).
grep -qi -e '--wp--preset--color--gold-deep: #8a6544' <<<"$html" || err "front end lacks --wp--preset--color--gold-deep: #8a6544"
grep -qi -e '--wp--custom--layout--gutter' <<<"$html" || err "front end lacks --wp--custom--layout--gutter"
# Theme spacing presets must win over WP's default scale (settings.spacing.defaultSpacingSizes: false).
grep -qF -e '--wp--preset--spacing--50:clamp(2rem,1.6rem+1.4vw,3rem)' <<<"$(tr -d '[:space:]' <<<"$html")" \
  || err "front end lacks --wp--preset--spacing--50: clamp(2rem, 1.6rem + 1.4vw, 3rem)"

n=$(bin/wp eval 'echo count(wp_get_global_settings(["color","palette","theme"]));' 2>/dev/null) || n=""
[ "$n" = "12" ] || err "theme palette count is '$n', expected 12"

# WP 7.1 still returns/emits the default palette even with defaultPalette:false
# (the flag only hides it in the editor UI), so assert the resolved flag instead.
d=$(bin/wp eval 'echo var_export(wp_get_global_settings(["color","defaultPalette"]), true);' 2>/dev/null) || d=""
[ "$d" = "false" ] || err "color.defaultPalette resolves to '$d', expected false"

[ "$fail" -eq 0 ] || exit 1
echo "02-theme: all checks passed"
