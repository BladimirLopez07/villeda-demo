#!/usr/bin/env bash
# Deploy the Villeda demo from this Local site to the SiteGround demo (propuesta.bladimirlopez.com) over SSH.
#
#   bin/deploy/siteground.sh check            read-only: what is on the server, which commit is deployed
#   bin/deploy/siteground.sh code [--dry-run] the theme + villeda-core of the current commit (HEAD), then flush caches
#   bin/deploy/siteground.sh guard on|off     the demo guard: 403 for AI agents and scripts (pages, API), authorship
#                                             notice, view-source deterrent; purges the page cache
#   bin/deploy/siteground.sh first            ONE TIME: back up the server DB, install WooCommerce, copy the Local DB,
#                                             uploads and translations, rewrite URLs, hide from search engines, then `code`
#
# Code always comes from a commit (git archive HEAD), never from uncommitted files: the tree must be clean.
# Connection settings: bin/deploy/siteground.env (not in git; copy siteground.env.example). The SSH key must be
# loaded in the agent (no password prompts).
set -euo pipefail
cd "$(dirname "$0")/../.."
ROOT=$(pwd)

# shellcheck source=/dev/null
[ -f bin/deploy/siteground.env ] || { echo "Missing bin/deploy/siteground.env (copy bin/deploy/siteground.env.example)"; exit 1; }
. bin/deploy/siteground.env
: "${SG_HOST:?}" "${SG_USER:?}" "${SG_PORT:?}" "${SG_SITE:?}" "${LOCAL_URL:?}"
SG_PATH="www/$SG_SITE/public_html"
SG_URL="https://$SG_SITE"
SSH=(ssh -p "$SG_PORT" -o BatchMode=yes -o ConnectTimeout=20 "$SG_USER@$SG_HOST")
RSYNC_SSH="ssh -p $SG_PORT -o BatchMode=yes"
remote() { "${SSH[@]}" "cd ~/$SG_PATH && $1"; }

echo "== Environment: SiteGround demo $SG_SITE ($SG_USER@$SG_HOST:~/$SG_PATH)"

check() {
	remote 'echo "WordPress $(wp core version) · prefix $(wp config get table_prefix) · siteurl $(wp option get siteurl) · blog_public $(wp option get blog_public)"
		wp plugin list --fields=name,status,version --format=csv; wp theme list --status=active --field=name
		echo "deployed: $(cat wp-content/themes/villeda/.deployed 2>/dev/null || echo none)"'
}

code() {
	local dry=""
	[ "${1:-}" = "--dry-run" ] && dry="--dry-run"
	if [ -n "$(git status --porcelain -- app/public/wp-content/themes/villeda app/public/wp-content/plugins/villeda-core)" ]; then
		echo "The theme or plugin has uncommitted changes: commit first (deploys ship a commit)."; exit 1
	fi
	local sha tmp
	sha=$(git rev-parse --short HEAD)
	tmp=$(mktemp -d)
	git archive HEAD app/public/wp-content/themes/villeda app/public/wp-content/plugins/villeda-core | tar -x -C "$tmp"
	printf '%s %s %s\n' "$sha" "$(git rev-parse --abbrev-ref HEAD)" "$(date -u +%Y-%m-%dT%H:%MZ)" > "$tmp/app/public/wp-content/themes/villeda/.deployed"
	echo "== Code: commit $sha ${dry:+(dry run)}"
	for part in themes/villeda plugins/villeda-core; do
		rsync -az --delete $dry --itemize-changes -e "$RSYNC_SSH" "$tmp/app/public/wp-content/$part/" "$SG_USER@$SG_HOST:$SG_PATH/wp-content/$part/" | sed -n '1,40p'
	done
	rm -rf "$tmp"
	[ -n "$dry" ] && return 0
	remote 'wp plugin is-active villeda-core || wp plugin activate villeda-core; wp theme is-active villeda || wp theme activate villeda
		wp rewrite flush --quiet; wp cache flush --quiet; (wp sg purge >/dev/null 2>&1 || true); echo "deployed: $(cat wp-content/themes/villeda/.deployed)"'
	echo "$sha $(date -u +%Y-%m-%dT%H:%MZ) $SG_SITE" >> "$ROOT/.claude/deploys.log"
}

first() {
	local ts dump
	ts=$(date -u +%Y%m%d-%H%M%S)
	dump="villeda-local-$ts.sql"
	echo "== 1/7 Back up the server database to ~/backups/$SG_SITE-$ts.sql (outside public_html)"
	remote "mkdir -p ~/backups && wp db export ~/backups/$SG_SITE-$ts.sql --quiet && ls -l ~/backups/$SG_SITE-$ts.sql"
	echo "== 2/7 WooCommerce $(bin/wp plugin get woocommerce --field=version) on the server"
	remote "wp plugin is-installed woocommerce || wp plugin install woocommerce --version=$(bin/wp plugin get woocommerce --field=version) --quiet"
	echo "== 3/7 Uploads and translations"
	rsync -az -e "$RSYNC_SSH" app/public/wp-content/uploads/ "$SG_USER@$SG_HOST:$SG_PATH/wp-content/uploads/"
	rsync -az -e "$RSYNC_SSH" app/public/wp-content/languages/ "$SG_USER@$SG_HOST:$SG_PATH/wp-content/languages/"
	echo "== 4/7 Code"
	code
	echo "== 5/7 Local database -> server (tables wp_*; the server's own xys_* tables stay as they are, unused)"
	bin/wp db export "/tmp/$dump" --quiet
	rsync -az -e "$RSYNC_SSH" "/tmp/$dump" "$SG_USER@$SG_HOST:backups/$dump"
	rm -f "/tmp/$dump"
	remote "wp db import ~/backups/$dump --quiet && rm ~/backups/$dump && wp config set table_prefix wp_ --quiet"
	echo "== 6/7 URLs, search engines, hosting plugins, demo email"
	remote "wp search-replace '$LOCAL_URL' '$SG_URL' --all-tables-with-prefix --skip-columns=guid --report-changed-only
		wp search-replace '${LOCAL_URL#http://}' '${SG_URL#https://}' --all-tables-with-prefix --skip-columns=guid --report-changed-only
		wp option update blog_public 0 --quiet
		wp plugin activate sg-cachepress sg-security sg-ai-studio --quiet 2>/dev/null || true
		admin=\$(wp option get admin_email)
		for id in \$(wp post list --post_type=vl_store --post_status=any --field=ID); do wp post meta update \$id vl_notify_email \"\$admin\" --quiet; done
		echo 'store notification emails -> the site admin email (demo)'"
	echo "== 7/7 Flush"
	remote 'wp rewrite flush --quiet; wp cache flush --quiet; (wp sg purge >/dev/null 2>&1 || true)'
	check
}

# The demo guard (villeda-core includes/demo-guard.php): 403 for AI agents and scripts on pages and the API, the authorship
# notice, the view-source deterrent. Static files (CSS, JS, images) are served by SiteGround's front server without
# WordPress or .htaccess, so they cannot be guarded from here (SiteGround Site Tools → Security can block bots there).
GUARD_NOTICE='Demo © 2026 Bladimir López · Propuesta confidencial para Joyerías Villeda · Prohibida su reproducción total o parcial.'
GUARD_FOOTER='Bladimir López · Demo de propuesta para Joyerías Villeda.'
guard() {
	case "${1:-}" in
		on)
			echo "== Demo guard ON"
			remote "wp option update villeda_demo_protect 1 --quiet && wp option update villeda_demo_notice '$GUARD_NOTICE' --quiet && wp option update villeda_demo_footer '$GUARD_FOOTER' --quiet
				wp cache flush --quiet; wp sg purge 2>&1 | grep -i 'dynamic cache' || true" ;;
		off)
			echo "== Demo guard OFF"
			remote "wp option delete villeda_demo_protect --quiet; wp cache flush --quiet; wp sg purge 2>&1 | grep -i 'dynamic cache' || true" ;;
		*) echo "usage: $0 guard on|off"; exit 1 ;;
	esac
}

case "${1:-check}" in
	check) check ;;
	code) code "${2:-}" ;;
	first) first ;;
	guard) guard "${2:-}" ;;
	*) echo "usage: $0 check | code [--dry-run] | first | guard on|off"; exit 1 ;;
esac
