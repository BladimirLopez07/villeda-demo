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

for p in / /vl-no-existe-404/; do
  h=$(curl -s "$base$p") || h=""
  # the es_GT translation sets html_lang_attribute to "es" (WP core: get_bloginfo('language'))
  grep -Eq '<html lang="es(-GT)?"' <<< "$h" || err "$p: <html lang> is not es / es-GT"
done
t=$(curl -s "$base/vl-no-existe-404/" | grep -o '<title>[^<]*</title>') || t=""
# Flag 30: WooCommerce has no es_GT pack; the es_MX pack (wp-content/languages/plugins, not in git) is loaded for it through
# the theme's plugin_locale filter. Admin menu strings must come out in Spanish.
wc=$(bin/wp eval 'echo __( "Products", "woocommerce" ), "|", __( "Payments", "woocommerce" ), "|", __( "Orders", "woocommerce" );' 2>/dev/null) || wc=""
[ "$wc" = "Productos|Pagos|Pedidos" ] || err "WooCommerce strings not in Spanish: '$wc' (want Productos|Pagos|Pedidos; run: bin/wp language plugin install woocommerce es_MX)"
grep -qi 'no se encontr' <<<"$t" || err "404 title not in Spanish: $t"

exit $fail
