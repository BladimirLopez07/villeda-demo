#!/usr/bin/env bash
# Check 09: WooCommerce active and configured (GT / GTQ, "Q 20,894.00"), the 6 board watches seeded
# (expected data parsed from design/Main.dc.html renderVals(), not from the setup script), each with a
# featured image that answers 200, and WooCommerce's general CSS not printed on /.
# All of this is database state (not in git): re-seed with `bin/wp eval-file bin/setup/woocommerce.php`.
set -uo pipefail
cd "$(dirname "$0")/../.."

base=http://localhost:10003
fail=0
err() { echo "FAIL: $*"; fail=1; }

bin/wp plugin is-active woocommerce >/dev/null 2>&1 || err "woocommerce is not active"

opt() { bin/wp option get "$1" 2>/dev/null || echo "<unset>"; }
chk() { local v; v=$(opt "$1"); [ "$v" = "$2" ] || err "option $1 is '$v', expected '$2'"; }
cc=$(opt woocommerce_default_country)
[ "${cc%%:*}" = "GT" ] || err "woocommerce_default_country is '$cc', expected GT"
chk woocommerce_currency GTQ
chk woocommerce_currency_pos left_space
chk woocommerce_price_thousand_sep ,
chk woocommerce_price_decimal_sep .
chk woocommerce_price_num_decimals 2

# Live catalog, dumped as JSON by WP-CLI. The 6 board watches are the products in the `relojes` category; the 12 SAMPLE
# showcase pieces (bin/setup/sample-showcase.php) are everything else.
dump=$(bin/wp eval '
$out = array();
foreach ( get_posts( array( "post_type" => "product", "post_status" => "any", "numberposts" => -1 ) ) as $p ) {
  $pr = wc_get_product( $p->ID );
  $img = get_the_post_thumbnail_url( $p->ID, "full" );
  $out[] = array(
    "sku" => $pr->get_sku(), "title" => $pr->get_name(), "price" => $pr->get_regular_price(),
    "status" => $p->post_status, "menu_order" => (int) $p->menu_order,
    "brand" => wp_get_object_terms( $p->ID, "pa_marca", array( "fields" => "names" ) ),
    "cats" => wp_get_object_terms( $p->ID, "product_cat", array( "fields" => "slugs" ) ),
    "tags" => wp_get_object_terms( $p->ID, "product_tag", array( "fields" => "slugs" ) ),
    "badge" => get_post_meta( $p->ID, "_villeda_badge", true ),
    "stock_status" => $pr->get_stock_status(), "manage" => $pr->get_manage_stock(),
    "qty" => $pr->get_stock_quantity(), "alt" => get_post_meta( get_post_thumbnail_id( $p->ID ), "_wp_attachment_image_alt", true ),
    "vis" => $pr->get_catalog_visibility(), "purchasable" => $pr->is_purchasable(),
    "buy" => (bool) get_post_meta( $p->ID, "_vl_buy_online", true ),
    "avail" => get_post_meta( $p->ID, "_vl_store_availability", true ),
    "img" => $img ? $img : "", "seed" => (string) get_post_meta( get_post_thumbnail_id( $p->ID ), "_villeda_seed_file", true ),
  );
}
$stores = array();
foreach ( get_posts( array( "post_type" => "vl_store", "post_status" => "publish", "numberposts" => -1 ) ) as $s ) { $stores[] = $s->post_name; }
echo json_encode( array( "products" => $out, "stores" => $stores ) );
' 2>/dev/null) || dump='{"products":[],"stores":[]}'

res=$(WOO_DUMP="$dump" WOO_LOW=$(bin/wp option get woocommerce_notify_low_stock_amount 2>/dev/null || echo 2) python3 -I - <<'PY'
import json, os, re
board = open('design/Main.dc.html', encoding='utf-8').read()
m = re.search(r"const P = \{(.*?)\n    \};", board, re.S)
P = {}
for k, body in re.findall(r"(p\d): \{(.*?)\},?\n", m.group(1) + "\n"):
    g = lambda f: re.search(f + r": '((?:[^'\\]|\\.)*)'", body).group(1)
    badge = re.search(r"badges: \[B\.(\w+)\]", body).group(1)
    P[k] = dict(brand=g('brand'), title=g('title'), ref=g('ref'), price=g('price').replace(',', ''), alt=g('alt'),
                badge={'store': 'instore'}.get(badge, badge))
sets = {}
for name, items in re.findall(r"(\w+): \[((?:'p\d',? ?)+)\]", re.search(r"const sets = \{(.*?)\};", board, re.S).group(1)):
    sets[name] = re.findall(r"p\d", items)
assert len(P) == 6 and set(sets) == {'hombre', 'mujer', 'automaticos', 'novedades'}, (len(P), sets)
# plan: Hombre set order first (p1, p3, p2, p6), then the rest in board order (p4, p5)
order = {'p1': 1, 'p3': 2, 'p2': 3, 'p6': 4, 'p4': 5, 'p5': 6}

cat_board = open('design/Catalogo.dc.html', encoding='utf-8').read()
D = json.loads(re.search(r"const D = (\[.*?\]);", cat_board, re.S).group(1))
STYLE_SLUG = {'Clásicos': 'clasicos', 'Automáticos': 'automaticos', 'Moda': 'moda', 'Cronógrafos': 'cronografos',
              'Deportivos': 'deportivos-y-buceo', 'Minimalistas': 'minimalistas'}
STYLE = {d['ref']: STYLE_SLUG[d['cat']] for d in D}

errs = []
dump = json.loads(os.environ['WOO_DUMP'])
live = {r['sku']: r for r in dump['products'] if 'relojes' in r['cats']}
pieces = [r for r in dump['products'] if 'relojes' not in r['cats']]
if set(live) != {v['ref'] for v in P.values()}:
    errs.append(f"SKUs are {sorted(live)}, expected {sorted(v['ref'] for v in P.values())}")
for k, p in P.items():
    r = live.get(p['ref'])
    if not r:
        continue
    # Home-tab categories from the Main board; plus the catalog style category from the Catalogo board (step 3),
    # matched by SKU (the two boards disagree on titles and gender for some watches; the Home board wins those).
    style = STYLE.get(p['ref'])
    exp_cats = sorted(set(['relojes'] + [c for c in ('hombre', 'mujer', 'automaticos') if k in sets[c]] + ([style] if style else [])))
    exp_tags = ['novedades'] if k in sets['novedades'] else []
    chk = [('title', r['title'], p['title']), ('price', r['price'], p['price']), ('brand', r['brand'], [p['brand']]),
           ('cats', sorted(r['cats']), exp_cats), ('tags', sorted(r['tags']), exp_tags),
           ('menu_order', r['menu_order'], order[k]), ('badge', r['badge'], p['badge']),
           ('status', r['status'], 'publish'), ('image alt', r['alt'], p['alt'])]
    for f, got, exp in chk:
        if got != exp:
            errs.append(f"{p['ref']} ({k}) {f}: got {got!r}, expected {exp!r}")
    low = int(os.environ['WOO_LOW'] or 2)
    if k == 'p3':
        if not (r['manage'] and r['stock_status'] == 'instock' and 0 < (r['qty'] or 0) <= low):
            errs.append(f"{p['ref']} should be in stock with managed quantity 1..{low}, got {r['qty']}/{r['stock_status']}")
    elif r['stock_status'] != 'instock' or (r['manage'] and (r['qty'] or 0) <= low):
        errs.append(f"{p['ref']} should be in stock (not low), got {r['qty']}/{r['stock_status']}")
# The 12 SAMPLE showcase pieces (HANDOFF §2: no online inventory): 6 jewelry in joyeria > oro/plata/diamantes, 6 wedding;
# published, "search only" (out of the shop and /relojes/, found by the booking search; 43d9ae7), no price, not purchasable,
# _vl_buy_online false, an availability map.
jewelry = [r for r in pieces if set(r['cats']) & {'oro', 'plata', 'diamantes'}]
wedding = [r for r in pieces if 'boda-y-compromiso' in r['cats']]
if len(pieces) != 12 or len(jewelry) != 6 or len(wedding) != 6:
    errs.append(f"expected 6 jewelry + 6 wedding sample pieces, found {len(jewelry)} + {len(wedding)} of {len(pieces)} non-watch products (run bin/wp eval-file bin/setup/sample-showcase.php)")
for sub in ('oro', 'plata', 'diamantes'):
    if not any(sub in r['cats'] for r in jewelry):
        errs.append(f"no sample jewelry piece in category {sub}")
for r in jewelry + wedding:
    n = r['sku'] or r['title']
    want = 'J-' if r in jewelry else 'B-'
    if not (r['sku'] or '').startswith(want):
        errs.append(f"{n}: SKU should start with {want}")
    if r['status'] != 'publish' or r['vis'] != 'search':
        errs.append(f"{n}: should be published with catalog visibility search, got {r['status']}/{r['vis']}")
    if r['price'] not in ('', None) or r['purchasable'] or r['buy']:
        errs.append(f"{n}: showcase piece must have no price, not be purchasable and have _vl_buy_online false (price {r['price']!r}, purchasable {r['purchasable']}, buy {r['buy']})")
    if not r['img']:
        errs.append(f"{n}: no featured image")
# Sample availability (_vl_store_availability): every product (watches and pieces) at >= 2 stores, every store has >= 1 watch.
for r in list(live.values()) + pieces:
    a = r['avail'] if isinstance(r['avail'], dict) else {}
    if len(a) < 2 or not set(a) <= set(dump['stores']) or not set(a.values()) <= {'stock', 'ask', 'order'}:
        errs.append(f"{r['sku'] or r['title']}: availability map should name >= 2 real stores with stock|ask|order, got {r['avail']!r}")
for st in dump['stores']:
    if not any(isinstance(r['avail'], dict) and st in r['avail'] for r in live.values()):
        errs.append(f"store {st} has no watch in its availability maps")
for e in errs:
    print("FAIL: " + e)
for r in list(live.values()) + pieces:
    if r['img'] and r not in live.values():
        print("PIECE_IMG " + r['img'])
for r in live.values():
    if r['img']:
        print("IMG " + r['img'] + " " + (r.get('seed') or '-'))
    else:
        print(f"FAIL: {r['sku']} has no featured image")
print(f"INFO: {len(live)} watches, board has {len(P)}; {len(pieces)} sample pieces")
PY
) || { err "board parser crashed"; res=""; }

while IFS= read -r line; do
  case "$line" in
    FAIL:*) echo "$line"; fail=1 ;;
    IMG\ *) rest=${line#IMG }; u=${rest% *}; seed=${rest##* }
      c=$(curl -s -o /dev/null -w '%{http_code}' "$u"); [ "$c" = 200 ] || err "image $u answered $c"
      # The served featured image must be the committed seed file, byte for byte.
      if [ "$seed" = "-" ] || [ ! -f "bin/setup/img/$seed" ]; then err "image $u has no seed file (_villeda_seed_file '$seed')"
      else [ "$(curl -s "$u" | md5 -q)" = "$(md5 -q "bin/setup/img/$seed")" ] || err "image $u differs from bin/setup/img/$seed"; fi ;;
    PIECE_IMG\ *) u=${line#PIECE_IMG }; c=$(curl -s -o /dev/null -w '%{http_code}' "$u"); [ "$c" = 200 ] || err "sample piece image $u answered $c" ;;
    INFO:*) echo "$line" ;;
  esac
done <<< "$res"

# The sample script is idempotent and seeded: running it again changes nothing (same products, same availability maps).
snap() { bin/wp eval 'global $wpdb; $r = array(); foreach ( get_posts( array( "post_type" => "product", "post_status" => "any", "numberposts" => -1, "orderby" => "ID" ) ) as $p ) { $r[] = $p->ID . ":" . wp_json_encode( get_post_meta( $p->ID, "_vl_store_availability", true ) ); } echo md5( implode( "|", $r ) ) . " " . count( $r );' 2>/dev/null; }
s1=$(snap); bin/wp eval-file bin/setup/sample-showcase.php >/dev/null 2>&1 || err "bin/setup/sample-showcase.php failed on a second run"; s2=$(snap)
[ -n "$s1" ] && [ "$s1" = "$s2" ] || err "re-running sample-showcase.php changed the catalog ($s1 -> $s2)"

# The committed seed images: six distinct 800x800 PNGs (step 2 found one broken image repeated six times).
python3 -I tests/lib/seed_images.py >/dev/null || { python3 -I tests/lib/seed_images.py | grep '^FAIL'; fail=1; }

# Price format: Q + &nbsp; + 20,894.00 (WooCommerce prints the symbol as a numeric entity).
p=$(bin/wp eval 'echo wc_price( 20894 );' 2>/dev/null) || p=""
python3 -I -c 'import re, sys; s=re.sub("<[^>]+>", "", sys.argv[1]); sys.exit(0 if "Q&nbsp;20,894.00" in s else 1)' "$p" || err "wc_price(20894) is '$p', expected Q + &nbsp; + 20,894.00"

# WooCommerce's general CSS must not print on the front page (the theme styles the shop itself).
h=$(curl -s "$base/") || h=""
for s in woocommerce-general woocommerce-layout woocommerce-smallscreen; do
  grep -q "$s" <<< "$h" && err "$s CSS is printed on /"
done

# Flag 21: outside the shop (front page, a post), none of WooCommerce's front-end scripts/styles load, nor jQuery for them
# (order attribution and sourcebuster set tracking cookies). On a product page they still do.
wc_ids='wc-add-to-cart-js wc-jquery-blockui-js wc-js-cookie-js wc-order-attribution-js woocommerce-js sourcebuster-js-js jquery-core-js jquery-migrate-js wc-blocks-style-css woocommerce-blocktheme-css woocommerce-inline-inline-css wc-no-js'
for path in / /?p=1; do
  hp=$(curl -sL "$base$path") || hp=""
  for id in $wc_ids; do
    grep -qE "id=['\"]$id['\"]" <<< "$hp" && err "$path prints WooCommerce asset '$id'"
  done
done
purl=$(bin/wp eval 'echo get_permalink( wc_get_product_id_by_sku( "L3.781.4.96.6" ) );' 2>/dev/null) || purl=""
hp=$(curl -sL "$purl") || hp=""
grep -qE "id=['\"]woocommerce-js['\"]" <<< "$hp" || err "product page $purl lacks woocommerce-js (shop pages must keep WooCommerce's scripts)"

[ "$fail" -eq 0 ] || exit 1
echo "09-woo: all checks passed"
