#!/usr/bin/env bash
# Check 13: the villeda-core plugin. tests/lib/core_test.php runs in-process through WP-CLI (stores vs the Tiendas board,
# slots at fixed clocks, capacity, REST validation / nonce / honeypot / rate limit, emails captured with pre_wp_mail,
# roles and the per-store restriction, client token cancel, reminders, product meta, the Visa link gateway, cleanup).
# Then real HTTP: a call without a nonce is refused, anonymous staff routes answer 401, and one booking with a nonce
# reaches Mailpit (http://localhost:10000) as two emails. Everything created is deleted.
set -uo pipefail
cd "$(dirname "$0")/../.."
BASE=http://localhost:10003
MAILPIT=http://localhost:10000
fail=0

out=$(bin/wp eval-file tests/lib/core_test.php 2>&1); rc=$?
echo "$out" | grep -E '^(FAIL|13-core php)|PHP (Warning|Notice|Fatal|Deprecated)|Fatal error|Warning:' 
[ $rc -eq 0 ] || fail=1
php_summary=$(echo "$out" | grep '^13-core php')
[ -n "$php_summary" ] || { echo "FAIL: the PHP half did not finish"; echo "$out" | tail -15; fail=1; }

ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }
http_pass=0; http_fail=0
chk() { if [ "$2" = "1" ]; then ok "$1"; http_pass=$((http_pass+1)); else bad "$1"; http_fail=$((http_fail+1)); fi; }

code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/wp-json/villeda/v1/appointments" -H 'Content-Type: application/json' -d '{"store":"oakland-place","date":"2030-01-01","time":"10:00"}')
chk "HTTP POST /appointments without a nonce: 403 (got $code)" "$([ "$code" = 403 ] && echo 1 || echo 0)"
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/wp-json/villeda/v1/staff/appointments")
chk "HTTP GET /staff/appointments anonymous: 401 (got $code)" "$([ "$code" = 401 ] && echo 1 || echo 0)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X PATCH "$BASE/wp-json/villeda/v1/staff/appointments/1")
chk "HTTP PATCH /staff/appointments/1 anonymous: 401 (got $code)" "$([ "$code" = 401 ] && echo 1 || echo 0)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/wp-json/villeda/v1/leads" -H 'Content-Type: application/json' -d '{"topic":"chatbot","answers":{"message":"x"}}')
chk "HTTP POST /leads (assistant) without a nonce: 403 (got $code)" "$([ "$code" = 403 ] && echo 1 || echo 0)"
cc=$(curl -s -D - -o /dev/null "$BASE/wp-json/villeda/v1/nonce" | tr -d '\r' | grep -i '^cache-control:' | head -1)
nn=$(curl -s "$BASE/wp-json/villeda/v1/nonce" | jq -r '.nonce // empty')
chk "HTTP GET /nonce: a nonce, never cached (got '${nn:+nonce}', '${cc}')" "$([ -n "$nn" ] && grep -qi 'no-store' <<<"$cc" && echo 1 || echo 0)"
n=$(curl -s "$BASE/wp-json/villeda/v1/relojes?genero=hombre" | jq '.items | length')
chk "HTTP GET /relojes (assistant results) is public: hombre watches (got $n)" "$([ "${n:-0}" -ge 1 ] && echo 1 || echo 0)"
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/wp-json/villeda/v1/stores")
chk "HTTP GET /stores public: 200 (got $code)" "$([ "$code" = 200 ] && echo 1 || echo 0)"
n=$(curl -s "$BASE/wp-json/villeda/v1/stores" | jq 'length')
chk "HTTP GET /stores returns 7 stores (got $n)" "$([ "$n" = 7 ] && echo 1 || echo 0)"
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/wp-json/villeda/v1/products/search?store=oakland-place&interest=watches")
n=$(curl -s "$BASE/wp-json/villeda/v1/products/search?store=oakland-place&interest=watches" | jq 'length')
chk "HTTP GET /products/search public: 200 and watches at Oakland Place (got $code, $n)" "$([ "$code" = 200 ] && [ "${n:-0}" -ge 1 ] && echo 1 || echo 0)"
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/wp-json/villeda/v1/products/search?store=oakland-place&interest=service")
chk "HTTP GET /products/search for Servicio: 400 (got $code)" "$([ "$code" = 400 ] && echo 1 || echo 0)"
sid=$(bin/wp post list --post_type=vl_store --name=oakland-place --field=ID)
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/?p=$sid")
chk "a store has no front-end page: /?p=<store id> is 404 (got $code)" "$([ "$code" = 404 ] && echo 1 || echo 0)"
# Pages that carry a REST nonce for a form must not be page-cached (SiteGround's cache would serve an expired nonce:
# every form would answer 403 after 12-24 h). Anonymous visitor, like a cache would see them.
# A sold-out product shows the "Avísame" form (nonce); an in-stock one does not and stays cacheable.
oos=$(bin/wp eval '$p = new WC_Product_Simple(); $p->set_name("vl-core-test Agotado"); $p->set_status("publish"); $p->set_regular_price("100"); $p->set_catalog_visibility("hidden"); $p->set_stock_status("outofstock"); echo $p->save();')
oos_path=$(bin/wp eval "echo wp_parse_url( get_permalink( $oos ), PHP_URL_PATH );")
for u in /agendar-cita/ /boda-y-compromiso/ /preguntas-frecuentes/ /contacto/ "$oos_path"; do
  cc=$(curl -s -D - -o /dev/null "$BASE$u" | tr -d '\r' | grep -i '^cache-control:' | head -1)
  chk "HTTP $u (form with a nonce) is not cacheable: no-store (got '${cc}')" "$(grep -qi 'no-store' <<<"$cc" && echo 1 || echo 0)"
done
bin/wp post delete "$oos" --force >/dev/null
for u in / /nuestra-historia/ /producto/clasico-de-vestir/; do
cc=$(curl -s -D - -o /dev/null "$BASE$u" | tr -d '\r' | grep -i '^cache-control:' | head -1)
chk "HTTP $u (no form with a nonce) stays cacheable: no no-store (got '${cc}')" "$(grep -qi 'no-store' <<<"$cc" && echo 0 || echo 1)"
done

# Demo guard (option villeda_demo_protect; on only on the SiteGround demo, off here): AI crawlers and scripted fetchers get 403,
# robots.txt names the AI crawlers, pages carry noai, the authorship notice and the deterrent script; a normal browser gets 200.
bin/wp option update villeda_demo_protect 1 >/dev/null
bin/wp option update villeda_demo_notice 'Demo © 2026 · Propuesta confidencial · Prohibida su reproducción' >/dev/null
bin/wp option update villeda_demo_footer 'Autor de prueba · Demo de propuesta' >/dev/null
BROWSER='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
for ua in 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)' 'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)' 'Claude-User' 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0' 'PerplexityBot/1.0' 'python-requests/2.32.3' 'curl/8.7.1' 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36' ''; do
  code=$(curl -s -o /dev/null -w '%{http_code}' -A "$ua" "$BASE/relojes/")
  rcode=$(curl -s -o /dev/null -w '%{http_code}' -A "$ua" "$BASE/wp-json/villeda/v1/stores")
  chk "demo guard: '${ua:0:40}' gets 403 on a page and on the API (got $code, $rcode)" "$([ "$code" = 403 ] && [ "$rcode" = 403 ] && echo 1 || echo 0)"
done
for ua in "$BROWSER" 'WhatsApp/2.23.20.0' 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'; do
  code=$(curl -s -o /dev/null -w '%{http_code}' -A "$ua" "$BASE/relojes/")
  chk "demo guard: '${ua:0:40}' (a browser or a link preview) gets 200 (got $code)" "$([ "$code" = 200 ] && echo 1 || echo 0)"
done
page=$(curl -s -D - -A "$BROWSER" "$BASE/")
chk "demo guard: the page shows the authorship notice and loads the deterrent script" "$(grep -q 'Propuesta confidencial' <<<"$page" && grep -q 'data-vl-demo-guard' <<<"$page" && echo 1 || echo 0)"
chk "demo guard: the footer's legal line is the demo's, not Villeda's copyright" "$(grep -q 'Autor de prueba · Demo de propuesta' <<<"$page" && ! grep -q 'Todos los derechos reservados' <<<"$page" && echo 1 || echo 0)"
chk "demo guard: noai in the robots meta and no-store on every page (a page cache would skip the AI check)" "$(grep -qi "name='robots' content='[^']*noai" <<<"$page" && grep -qi '^cache-control:.*no-store' <<<"$page" && echo 1 || echo 0)"
robots=$(curl -s -A "$BROWSER" "$BASE/robots.txt")
chk "demo guard: robots.txt names GPTBot and ClaudeBot with Disallow: /" "$(grep -q 'User-agent: GPTBot' <<<"$robots" && grep -q 'User-agent: ClaudeBot' <<<"$robots" && echo 1 || echo 0)"
bin/wp option delete villeda_demo_protect >/dev/null; bin/wp option delete villeda_demo_notice >/dev/null; bin/wp option delete villeda_demo_footer >/dev/null
chk "demo guard off: the footer keeps 'Joyerías Villeda. Todos los derechos reservados.'" "$(curl -s -A "$BROWSER" "$BASE/" | grep -q 'Joyerías Villeda. Todos los derechos reservados.' && echo 1 || echo 0)"
page=$(curl -s -A 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2)' -o /dev/null -w '%{http_code}' "$BASE/relojes/")
chk "demo guard off (Local and a real site): GPTBot gets 200 and no notice (got $page)" "$([ "$page" = 200 ] && ! curl -s -A "$BROWSER" "$BASE/" | grep -q 'data-vl-demo-guard' && echo 1 || echo 0)"

# One real booking over HTTP with a nonce: two emails in Mailpit; then delete it and the mails.
if curl -s -o /dev/null "$MAILPIT/api/v1/info"; then
  before=$(curl -s "$MAILPIT/api/v1/messages?limit=500" | jq -r '[.messages[].ID] | join(",")')
  nonce=$(bin/wp eval 'echo wp_create_nonce("wp_rest");' 2>/dev/null | tail -1)
  date=$(bin/wp eval 'echo wp_date("Y-m-d", time() + 5*DAY_IN_SECONDS, new DateTimeZone("America/Guatemala"));' | tail -1)
  resp=$(curl -s -X POST "$BASE/wp-json/villeda/v1/appointments" -H "X-WP-Nonce: $nonce" -H 'Content-Type: application/json' \
    -d "{\"store\":\"oakland-place\",\"date\":\"$date\",\"time\":\"11:00\",\"product_ref\":\"Referencia de prueba\",\"name\":\"Prueba Correo\",\"whatsapp\":\"55550000\",\"email\":\"vl-core-e2e@example.com\"}")
  id=$(echo "$resp" | jq -r '.id // empty')
  chk "HTTP POST /appointments with a nonce: 201 and an id" "$([ -n "$id" ] && echo 1 || echo 0)"
  sleep 2
  new=$(curl -s "$MAILPIT/api/v1/messages?limit=500" | jq -r --arg b "$before" '[.messages[] | select(.ID as $i | ($b | split(",") | index($i)) | not)] | length')
  chk "Mailpit received 2 new emails (client + store) (got $new)" "$([ "$new" = 2 ] && echo 1 || echo 0)"
  ids=$(curl -s "$MAILPIT/api/v1/messages?limit=500" | jq -c --arg b "$before" '{IDs: [.messages[] | select(.ID as $i | ($b | split(",") | index($i)) | not) | .ID]}')
  curl -s -X DELETE "$MAILPIT/api/v1/messages" -H 'Content-Type: application/json' -d "$ids" >/dev/null
  [ -n "$id" ] && bin/wp post delete "$id" --force >/dev/null 2>&1
  bin/wp eval 'foreach (array("127.0.0.1","::1") as $ip) { delete_transient(villeda_core_rate_key($ip, "appointments")); }' >/dev/null 2>&1
else
  bad "Mailpit is not reachable at $MAILPIT"; fail=1
fi
left=$(bin/wp post list --post_type=vl_appointment,vl_lead --post_status=any --format=count 2>/dev/null)
chk "no appointments or leads left (got $left)" "$([ "$left" = 0 ] && echo 1 || echo 0)"

echo "13-core: $(echo "$php_summary" | sed 's/13-core php: //'); http $http_pass passed, $http_fail failed"
exit $fail
