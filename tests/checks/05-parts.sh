#!/usr/bin/env bash
# Check 05: header/footer blocks render (template parts; on `/` the overlay header block in front-page.html) (markup, URLs, a11y, active nav),
# .vl-site wraps them, only their CSS + the header's view.js load.
set -euo pipefail
cd "$(dirname "$0")/../.."

fail=0
err() { echo "FAIL: $*"; fail=1; }

base=http://localhost:10003
year=$(bin/wp eval 'echo wp_date("Y");' 2>/dev/null) || year=""
[ -n "$year" ] || { err "could not read wp_date('Y')"; year=$(date +%Y); }

# path|expected HTTP status|active nav slug (- = none)|header variant|block CSS expected
# `/` is the front page (Task 4): overlay header block used directly in templates/front-page.html, plus the CSS of the Home blocks
# (each step-2 task adds its slugs, in alphabetical order).
pages='/|200|-|overlay|banner-cookies banner-cta-visita boda-emocional carrusel-marcas carrusel-productos categorias-visuales chatbot dock-movil footer guia-regalos header hero-editorial historia-breve joyeria-material mega-menu newsletter sellos-confianza tarjeta-producto tarjetas-tiendas visto-en-redes
/?p=1|200|-|static|banner-cookies footer header mega-menu
/vl-no-existe-404/|404|-|static|banner-cookies buscador chatbot dock-movil estado-404 estados footer header mega-menu'

while IFS='|' read -r path want_code active variant want_css; do
  tmp=$(mktemp)
  code=$(curl -sL -o "$tmp" -w '%{http_code}' "$base$path") || code=""
  html=$(cat "$tmp"); rm -f "$tmp"
  [ "$code" = "$want_code" ] || err "$path returned HTTP '$code', expected $want_code"

  # Document title (flag 24): "Inicio — Joyerías Villeda" on the front page (the board's), "<page> — Joyerías Villeda" elsewhere.
  title=$(python3 -I -c 'import html, re, sys; m = re.search(r"<title[^>]*>(.*?)</title>", sys.stdin.read(), re.S); print(html.unescape(m.group(1)).strip() if m else "")' <<<"$html")
  if [ "$path" = "/" ]; then
    [ "$title" = "Inicio — Joyerías Villeda" ] || err "$path: <title> is '$title', expected 'Inicio — Joyerías Villeda'"
  else
    case "$title" in ?*" — Joyerías Villeda") ;; *) err "$path: <title> is '$title', expected '<page> — Joyerías Villeda'" ;; esac
  fi

  out=$(echo "$html" | python3 -I tests/lib/parts.py "$base" "$active" "$year" "$variant" 2>&1) || {
    echo "$out" | sed "s|^FAIL: |FAIL: $path: |"; fail=1; }

  # Block CSS: header, mega-menu, footer (+ the blocks of the page's own content on `/`), linked or inlined, nothing else.
  linked=$(echo "$html" | grep -oE "<link[^>]+href=['\"][^'\"]*/assets/css/blocks/[a-z0-9_-]+\.css" \
    | sed -E 's|.*/assets/css/blocks/([a-z0-9_-]+)\.css|\1|' || true)
  inlined=$(echo "$html" | grep -oE "<style[^>]+id=['\"]villeda-block-[a-z0-9_-]+-inline-css['\"]" \
    | sed -E "s/.*id=['\"]villeda-block-([a-z0-9_-]+)-inline-css['\"]/\1/" || true)
  anyref=$(echo "$html" | grep -oE "/assets/css/blocks/[a-z0-9_-]+\.css" \
    | sed -E 's|/assets/css/blocks/([a-z0-9_-]+)\.css|\1|' || true)
  got=$(printf '%s\n%s\n' "$linked" "$inlined" | grep . | sort -u | tr '\n' ' ' || true)
  [ "$got" = "$want_css " ] || err "$path: block CSS loaded = '$got', expected '$want_css'"
  extra=$(printf '%s\n' "$anyref" | grep . | grep -vxE "$(echo "$want_css" | tr ' ' '|')" | sort -u | tr '\n' ' ' || true)
  [ -z "$extra" ] || err "$path: other assets/css/blocks/ files referenced: $extra"

  # Scripts: header view.js exactly once, no footer script.
  n=$(echo "$html" | grep -oE "<script[^>]+src=['\"][^'\"]*/blocks/header/view\.js" | wc -l | tr -d ' ' || true)
  [ "$n" = "1" ] || err "$path: blocks/header/view.js loaded $n times (want 1)"
  grep -qE "<script[^>]+src=['\"][^'\"]*/blocks/footer/" <<<"$html" && err "$path: a footer block script loads"
  # Task 7: guia-regalos/view.js (the chips) exactly once on `/`, nowhere else.
  want_n=0; [ "$path" = "/" ] && want_n=1
  n=$(echo "$html" | grep -oE "<script[^>]+src=['\"][^'\"]*/blocks/guia-regalos/view\.js" | wc -l | tr -d ' ' || true)
  [ "$n" = "$want_n" ] || err "$path: blocks/guia-regalos/view.js loaded $n times (want $want_n)"
  # Task 8: carrusel-productos/view.js (tabs + wishlist) exactly once on `/`, nowhere else.
  n=$(echo "$html" | grep -oE "<script[^>]+src=['\"][^'\"]*/blocks/carrusel-productos/view\.js" | wc -l | tr -d ' ' || true)
  [ "$n" = "$want_n" ] || err "$path: blocks/carrusel-productos/view.js loaded $n times (want $want_n)"
  # Task 9: tarjetas-tiendas/view.js (open-now badge) exactly once on `/`, nowhere else.
  n=$(echo "$html" | grep -oE "<script[^>]+src=['\"][^'\"]*/blocks/tarjetas-tiendas/view\.js" | wc -l | tr -d ' ' || true)
  [ "$n" = "$want_n" ] || err "$path: blocks/tarjetas-tiendas/view.js loaded $n times (want $want_n)"
  # Task 10: newsletter/view.js exactly once on `/`, nowhere else.
  # Step 7: the assistant (dock-movil) is on every page template with a dock and the 404, so its view.js loads once on `/` and the 404, not on `/?p=1` (blog index).
  for blk in newsletter dock-movil; do
    n=$(echo "$html" | grep -oE "<script[^>]+src=['\"][^'\"]*/blocks/$blk/view\.js" | wc -l | tr -d ' ' || true)
    want_b=$want_n; [ "$blk" = dock-movil ] && [ "$path" != "/?p=1" ] && want_b=1
    [ "$n" = "$want_b" ] || err "$path: blocks/$blk/view.js loaded $n times (want $want_b)"
  done
  true
done <<< "$pages"

# Front end: hand-written a11y.css (skip link on focus) loads after base, has the rule, and its var()s resolve.
css=app/public/wp-content/themes/villeda/assets/css
home=$(curl -s "$base/") || home=""
echo "$home" | python3 -I tests/lib/style_order.py "front end" villeda-a11y || fail=1
if [ -f "$css/a11y.css" ]; then
  grep -qE '\.vl-sr:focus-visible' "$css/a11y.css" || err "a11y.css lacks a .vl-sr:focus-visible rule"
  for v in $(grep -oE 'var\(--[a-z0-9-]+' "$css/a11y.css" | sed 's/var(//' | sort -u); do
    # Defined inline (WordPress global styles) or in base.css's :root (the design's --vl-* variables; base.css is linked
    # on every page, checks 04/05).
    grep -qE -e "$v:" <<< "$home" || grep -qE -e "$v:" "$css/base.css" || err "a11y.css uses var($v), not defined on the front end"
  done
else
  err "missing $css/a11y.css"
fi

# Site Editor: the editor canvas iframe gets its styles from _wp_get_iframed_editor_assets() (admin context,
# enqueue_block_assets). villeda-base must be registered there, and base + block styles + a11y must print in order.
reg=$(bin/wp --exec='define("WP_ADMIN", true);' eval 'echo isset( wp_styles()->registered["villeda-base"] ) ? "yes" : "no";' 2>/dev/null) || reg=""
[ "$reg" = "yes" ] || err "editor (WP_ADMIN): villeda-base is not registered after init"
bin/wp --exec='define("WP_ADMIN", true);' eval '$a = _wp_get_iframed_editor_assets(); echo $a["styles"];' 2>/dev/null \
  | python3 -I tests/lib/style_order.py "editor iframe" villeda-block-header villeda-block-mega-menu villeda-block-footer villeda-a11y \
  || fail=1

# Theme images exist (copied from assets/img, byte-identical).
for f in logo-ivory.png watch-gold-dark-bg.svg chain-ring-gold-set.svg; do
  cmp -s "assets/img/$f" "app/public/wp-content/themes/villeda/assets/img/$f" \
    || err "theme assets/img/$f missing or differs from assets/img/$f"
done

# Template parts reference the blocks.
parts=app/public/wp-content/themes/villeda/parts
grep -qx '<!-- wp:villeda/header /-->' "$parts/header.html" || err "parts/header.html is not <!-- wp:villeda/header /-->"
grep -qx '<!-- wp:villeda/footer /-->' "$parts/footer.html" || err "parts/footer.html is not <!-- wp:villeda/footer /-->"

[ "$fail" -eq 0 ] || exit 1
echo "05-parts: all checks passed"
