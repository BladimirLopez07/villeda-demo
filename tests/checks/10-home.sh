#!/usr/bin/env bash
# Check 10: the front page `/` against the Home board (tests/lib/home.py). Page "Inicio" is the static front page
# (show_on_front=page, page_on_front, slug inicio, published) and its content is the canonical block list
# bin/setup/home-blocks.php. Database state (not in git): re-create with `bin/wp eval-file bin/setup/front-page.php`.
set -uo pipefail
cd "$(dirname "$0")/../.."

base=http://localhost:10003
fail=0
err() { echo "FAIL: $*"; fail=1; }

[ "$(bin/wp option get show_on_front 2>/dev/null)" = "page" ] || err "show_on_front is not 'page'"
pid=$(bin/wp option get page_on_front 2>/dev/null || echo 0)
slug=$(bin/wp post get "$pid" --field=post_name 2>/dev/null || echo "")
status=$(bin/wp post get "$pid" --field=post_status 2>/dev/null || echo "")
[ "$slug" = "inicio" ] || err "page_on_front ($pid) has slug '$slug', expected 'inicio'"
[ "$status" = "publish" ] || err "page 'Inicio' status is '$status', expected publish"

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
bin/wp post get "$pid" --field=post_content > "$tmp/content" 2>/dev/null || : > "$tmp/content"
bin/wp eval 'echo implode( "\n\n", include "bin/setup/home-blocks.php" );' > "$tmp/expected" 2>/dev/null || err "cannot read bin/setup/home-blocks.php"

code=$(curl -sL -o "$tmp/page.html" -w '%{http_code}' "$base/") || code=""
[ "$code" = "200" ] || err "/ returned HTTP '$code'"
out=$(python3 -I tests/lib/home.py "$base" "$tmp/content" "$tmp/expected" < "$tmp/page.html" 2>&1) || { echo "$out"; fail=1; }

# Store open/closed status, server side, through the real render.php: the `villeda_now` filter sets the clock
# (America/Guatemala, open 10:00-20:00). Each line: "<time> <open badges> <closed badges> <closed texts>" for the 3 stores.
clock=$(bin/wp eval '
foreach ( array( "09:59", "10:00", "15:00", "19:59", "20:00", "21:00" ) as $t ) {
  $f = function () use ( $t ) { return new DateTimeImmutable( "2026-11-24 $t", new DateTimeZone( "America/Guatemala" ) ); };
  add_filter( "villeda_now", $f );
  $h = render_block( array( "blockName" => "villeda/tarjetas-tiendas", "attrs" => array(), "innerBlocks" => array(), "innerHTML" => "", "innerContent" => array() ) );
  remove_filter( "villeda_now", $f );
  echo $t, " ", substr_count( $h, "vl-badge--open" ), " ", substr_count( $h, "vl-badge--soldout" ), " ", substr_count( $h, "Cerrado · abre 10:00" ), "\n";
}' 2>&1) || clock=""
want=$'09:59 0 3 3\n10:00 3 0 0\n15:00 3 0 0\n19:59 3 0 0\n20:00 0 3 3\n21:00 0 3 3'
[ "$clock" = "$want" ] || err "store status with villeda_now (time open closed closed-text) is:
$clock
expected:
$want"

[ "$fail" -eq 0 ] || exit 1
echo "10-home: all checks passed"
