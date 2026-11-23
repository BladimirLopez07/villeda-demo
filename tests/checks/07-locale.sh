#!/usr/bin/env bash
# Check 07: site language Spanish (Guatemala) and timezone America/Guatemala. Owner decision 2026-11-23 (flag 11).
set -euo pipefail
cd "$(dirname "$0")/../.."

base=http://localhost:10003
fail=0
err() { echo "FAIL: $*"; fail=1; }

lang=$(bin/wp option get WPLANG 2>/dev/null) || lang=""
[ "$lang" = "es_GT" ] || err "WPLANG is '$lang', expected es_GT"
tz=$(bin/wp option get timezone_string 2>/dev/null) || tz=""
[ "$tz" = "America/Guatemala" ] || err "timezone_string is '$tz', expected America/Guatemala"

for p in / /tiendas/; do
  h=$(curl -s "$base$p") || h=""
  # the es_GT translation sets html_lang_attribute to "es" (WP core: get_bloginfo('language'))
  echo "$h" | grep -Eq '<html lang="es(-GT)?"' || err "$p: <html lang> is not es / es-GT"
done
t=$(curl -s "$base/tiendas/" | grep -o '<title>[^<]*</title>') || t=""
echo "$t" | grep -qi 'no se encontr' || err "404 title not in Spanish: $t"

exit $fail
