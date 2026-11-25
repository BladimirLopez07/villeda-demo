# Step 1 — Theme foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import the Claude Design canvas into the repo and build HANDOFF.md §8 step 1: a `villeda` block theme with `theme.json` from DesignSystem §09, self-hosted fonts, the design CSS ported and split per block, and header/footer template parts that match their boards.

**Architecture:** Block theme at `app/public/wp-content/themes/villeda`. Tokens live in `theme.json` (copied exactly from DesignSystem §09). `css/vl.css` becomes the theme's `assets/css/base.css` (minus `:root` preset vars). `css/vl-pages.css` plus any block-owned rules from `vl.css` are split into `assets/css/blocks/<slug>.css`, one per Inventario component; only base + header + mega-menu + footer are enqueued in step 1. Header and footer are custom dynamic blocks (`villeda/header`, `villeda/footer`) placed in `parts/header.html` / `parts/footer.html`, each with its own vanilla `view.js` initialised by `[data-vl-block]`.

**Tech Stack:** WordPress 7.1.5 (Local, PHP 8.2, MySQL 8.4, site URL `http://localhost:10003`), WP-CLI (`bin/wp` wrapper), bash + python3 checks, curl. No build step, no npm deps.

**Mode / rules:** Ticket-mode scope (owner's `~/.claude/CLAUDE.md`), with the owner's decision of 2026-11-20 that commits are allowed and the repo lives at `github.com/BladimirLopez07/villeda-demo` (private). No AI attribution in commits.

---

## File map

| Path | Responsibility |
|---|---|
| `.gitignore` | Track only project files: CLAUDE.md, HANDOFF.md, design/, css/, assets/, docs/, tests/, bin/, .claude/skills/, `app/public/wp-content/themes/villeda/` (later `plugins/villeda-core/`) |
| `css/vl.css`, `css/vl-pages.css` | Original design CSS, pulled from canvas blobs `1ce67bdde6c672cd998188e0737fca01` / `82ac8e6f44a3b41a7609416312c40f61` — reference copy, never edited |
| `assets/img/` | Canvas images (logo PNGs + SVG illustrations), named by role, plus `assets/img/MANIFEST.tsv` (blob id → file → sha256) |
| `bin/wp` | WP-CLI wrapper using Local's PHP 8.2.29 + this site's MySQL socket |
| `tests/run.sh` | Runs every `tests/checks/*.sh` in order, prints `PASS`/`FAIL` per check, exits non-zero on any failure |
| `tests/checks/NN-*.sh`, `tests/lib/*.py` | One check file per task |
| `.claude/skills/verify-villeda/SKILL.md` | Project verify skill: how to run `tests/run.sh` + the visual check |
| `app/public/wp-content/themes/villeda/style.css` | Theme header only |
| `…/villeda/theme.json` | §09 JSON verbatim + `templateParts` registration |
| `…/villeda/functions.php` | Enqueue base.css, register blocks from `blocks/*`, `wp_enqueue_block_style` for block CSS |
| `…/villeda/templates/index.html` | Minimal template: header part, `main.vl-site` with post content, footer part |
| `…/villeda/parts/header.html`, `parts/footer.html` | One block each: `<!-- wp:villeda/header /-->`, `<!-- wp:villeda/footer /-->` |
| `…/villeda/assets/fonts/*.woff2` | `cormorant-garamond.woff2`, `cormorant-garamond-italic.woff2`, `manrope.woff2`, `jost.woff2` (variable, latin subset) |
| `…/villeda/assets/css/base.css` | `vl.css` minus `:root` preset vars and minus block-owned rules |
| `…/villeda/assets/css/blocks/<slug>.css` | One file per Inventario component that has rules |
| `…/villeda/assets/img/logo-ivory.png`, `logo-carbon.png` | Logos used by header/footer |
| `…/villeda/blocks/header/{block.json,render.php,view.js}` | Header + mega menu + mobile menu |
| `…/villeda/blocks/footer/{block.json,render.php}` | Footer |

**Amendment (2026-11-20, after Task 2) — supersedes the slug map below for Tasks 4–5.** The boards already name their blocks with `data-vl-block` (57 Spanish slugs, e.g. `header`, `mega-menu`, `footer`, `hero-pagina`, `tarjeta-joya`, `portal-asesores`), and CLAUDE.md says blocks are initialised by `data-vl-block`, so those slugs are the block names. CSS split rule: (1) a root class (`.vl-x`, ignoring `__`/`--` suffixes) used inside exactly one `data-vl-block` across all boards → `blocks/<that slug>.css`; (2) override table for multi-owner components and classes outside any `data-vl-block`: `vl-mega`→`mega-menu`, `vl-mobile-menu`→`header`, `vl-chat`/`vl-chat-card`/`vl-chat-bubble`/`vl-chat-hint`→`chatbot`, `vl-dock`→`dock-movil`, `vl-drawer`/`vl-drawer-backdrop`/`vl-filter`/`vl-range`/`vl-shop`→`catalogo`, `vl-specs-empty`→`especificaciones`, `vl-product-card`/`vl-product-grid`→`tarjeta-producto`, `vl-booking`/`vl-radio-card`/`vl-radio-cards`→`agendar-cita`, `vl-pdp`→`ficha-producto`, `vl-page-hero`→`hero-pagina`, `vl-search`→`buscador`, `vl-store-row`→`tarjetas-tiendas`, `vl-state`/`vl-state-label`/`vl-state-panel`/`vl-skeleton`→`estados`, `vl-table`→`mi-cuenta`, `vl-inv`→`_design-docs` (Inventario board only); (3) everything else (shared typography, buttons, forms, layout utilities, motion utilities, `.vl-site`, `.vl-on-dark`, element selectors, WooCommerce notice selectors) → `base.css`. Keyframes go with the file whose rules use them; keyframes used by several files stay in base. A rule nested in `@container`/`@media`/`@supports` goes to its owner's file inside the same at-rule wrapper. `functions.php` enqueues base globally and `header`, `mega-menu`, `footer` via `wp_enqueue_block_style`. Task 5: `.vl-site` must wrap header + main + footer (as on the boards — the header's `@container site` rules need it), so `templates/index.html` moves `vl-site` from `<main>` to a wrapping group.

**Amendment (2026-11-23, run decisions that change what step 1 produces):**
- `theme.json` = §09 **plus** five additions, with values from `css/vl.css` `:root`, enforced by `ALLOWED_ADDITIONS` in `tests/lib/themejson.py`: `settings.spacing.defaultSpacingSizes: false`, `settings.custom.shadow.{soft,lift}` and `settings.custom.layout.{content,wide}`. §09 omits them; without them containers have no max width, shadows vanish, and WP 6.6+ replaces spacing 20–80 with its defaults.
- Block styles depend on `villeda-base`. `villeda-base` is registered on `init` so the dependency also resolves in the Site Editor iframe, and base + a11y are enqueued there on `enqueue_block_assets` (admin only).
- `assets/css/a11y.css` is hand-written, not from the design: `a.vl-sr:focus-visible` makes the design's skip link visible (WCAG 2.4.7, HANDOFF §4). It should move into the design CSS source. WordPress's own skip link is removed (both core hooks).
- The header block has a `variant` attribute (`static` default; `overlay` for the step-2 home hero). In step 1, `overlay` is untested and no page uses it.

Original slug map (superseded): block slugs for the CSS split (from `design/Inventario.dc.html`, root class → slug): `.vl-header`→`header`, `.vl-mega`→`mega-menu`, `.vl-footer`→`footer`, `.vl-dock`/`.vl-chat-bubble`→`dock`, `.vl-hero`→`hero`, `.vl-page-hero`→`page-hero`, `.vl-category-card`→`category-card`, `.vl-brands`→`brands`, `.vl-product-grid`/`.vl-tabs`→`product-carousel`, `.vl-product-card`→`product-card`, `.vl-cta-visit`/`.vl-cta-band`/`.vl-shop__banner`→`cta-visit`, `.vl-material-card`→`material-card`, `.vl-wedding`→`wedding`, `.vl-gifts`→`gift-guide`, `.vl-history`→`history`, `.vl-trust`/`.vl-trust-mini`→`trust`, `.vl-store-card`/`.vl-store-row`→`store-cards`, `.vl-map`→`store-map`, `.vl-booking`→`booking`, `.vl-search`→`search`, `.vl-filters`/`.vl-drawer`→`catalog-filters`, `.vl-pdp`/`.vl-gallery`→`product-detail`, `.vl-specs`→`specs`, `.vl-timeline`→`timeline`, `.vl-values`→`values`, `.vl-team`→`team`, `.vl-brand-hero`→`brand-hero`, `.vl-collections`→`collections`, `.vl-services`→`services`, `.vl-feature-list`→`feature-list`, `.vl-guide`→`guide-4c`, `.vl-faq`→`faq`, `.vl-contact`→`contact`, `.vl-newsletter`→`newsletter`, `.vl-social-feed`→`social-feed`, `.vl-cart`→`cart`, `.vl-checkout`→`checkout`, `.vl-account`→`account`, `.vl-chat`→`chat`, `.vl-state`/`.vl-cookie`/`.vl-demo-bar`/`.vl-notify`→`states`, `.vl-mobile-menu`→`header` (it is the header's mobile menu). Rules whose root class isn't in this list (shared: `.vl-btn`, `.vl-container`, `.vl-eyebrow`, `.vl-icon-btn`, `.vl-input`, …, plus page-section classes not in the inventory) stay in `base.css` (from vl.css) or go to `assets/css/blocks/_unassigned.css` (from vl-pages.css) and are listed in the report.

---

### Task 1: Repo, import completion, GitHub

**Files:** Create `.gitignore`, `css/vl.css`, `css/vl-pages.css`, `assets/img/*`, `assets/img/MANIFEST.tsv`, `bin/wp`, `tests/run.sh`, `tests/checks/01-import.sh`.

- [x] **Step 1: Pull canvas blobs.** With `mcp__claude-artifacts__read_asset` (slug `c8453792-17b3-4f6a-9429-0e925a223b3e`) read the 2 CSS blobs above and every image blob referenced by `design/*.dc.html` (`grep -ohE '/_blob/[0-9a-f]{32}' design/*.html | sort -u`). Save text assets exactly as returned; copy binary ones from the saved tool-results path. Name images by role (open each: `logo-ivory.png`, `logo-carbon.png`, `watch-*.svg`, `jewel-*.svg`, …). Write `assets/img/MANIFEST.tsv`: `blob_id<TAB>file<TAB>sha256`.
- [x] **Step 2: Write `tests/checks/01-import.sh`** — asserts: 40 `design/*.dc.html` + `design/canvas.json` exist; `shasum -a 256 css/vl.css` = `2329b00bd97a1a06a4b7917334d1c89a1cec7b3acdd99126565f15c3c3d7a655`; `css/vl-pages.css` = `f8ff38eb1fcbe40e010568c67824377e0dfe477fb25711500d174a1d79ff8ad7`; every MANIFEST row's sha256 matches `list_assets`' `sha256` for that blob (hard-code the expected values from `list_assets`); every `/_blob/<id>` referenced by design/ appears in MANIFEST.
- [x] **Step 3: Write `tests/run.sh`** (runs `tests/checks/*.sh` in sort order, prints `PASS <name>` / `FAIL <name>`, exits 1 if any fail) and `bin/wp`:

```bash
#!/usr/bin/env bash
# WP-CLI for the Local site "villeda-demo" (Local must have the site started).
L="$HOME/Library/Application Support/Local"
PHP="$L/lightning-services/php-8.2.29+0/bin/darwin/bin/php"
SOCK="$L/run/zaukZg6hf/mysql/mysqld.sock"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
exec "$PHP" -d mysqli.default_socket="$SOCK" -d pdo_mysql.default_socket="$SOCK" \
  /Applications/Local.app/Contents/Resources/extraResources/bin/wp-cli/wp-cli.phar --path="$ROOT/app/public" "$@"
```

- [x] **Step 4: Run** `bash tests/run.sh` → `PASS 01-import`.
- [x] **Step 5: Git.** `.gitignore` ignores everything under `app/` except `app/public/wp-content/themes/villeda/` (and later `plugins/villeda-core/`), plus `conf/`, `logs/`, `.DS_Store`. `git init -b main`; commit "Import Claude Design canvas and handoff docs" (CLAUDE.md, HANDOFF.md, design/, css/, assets/, docs/, tests/, bin/, .gitignore). `gh repo create BladimirLopez07/villeda-demo --private --source . --push`. Check: `git ls-files app | wc -l` = 0, `gh repo view BladimirLopez07/villeda-demo --json visibility -q .visibility` = `PRIVATE`.

**Acceptance:** `PASS 01-import`; repo exists, private, `main` pushed; no WP core/uploads/logs/conf tracked.

### Task 2: Theme skeleton + theme.json + verify skill

**Files:** Create theme `style.css`, `theme.json`, `functions.php`, `templates/index.html`, `parts/header.html`, `parts/footer.html` (placeholder group blocks until Task 5), `tests/checks/02-theme.sh`, `tests/lib/themejson.py`, `.claude/skills/verify-villeda/SKILL.md`.

- [x] **Step 1: Write `tests/checks/02-theme.sh` first** (fails now): `bin/wp theme list --status=active --field=name` = `villeda`; `tests/lib/themejson.py` loads the theme's `theme.json` and the §09 JSON extracted from `design/DesignSystem.dc.html` (the `<pre>` after `09 · THEME.JSON`, HTML-unescaped) and asserts `settings` and `styles` are deep-equal; `curl -s http://localhost:10003/` contains `--wp--preset--color--gold-deep: #8A6544` (case-insensitive) and `--wp--custom--layout--gutter`; `bin/wp eval 'echo count(wp_get_global_settings(["color","palette","theme"]));'` = `12`.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement.** `style.css` header (Theme Name: Villeda, Text Domain: villeda, Requires at least: 6.6, Requires PHP: 8.1, Version: 0.1.0). `theme.json` = §09 verbatim + `"templateParts": [{"name":"header","area":"header"},{"name":"footer","area":"footer"}]`. `templates/index.html`: header part, `<!-- wp:group {"tagName":"main","className":"vl-site"} -->` with `wp:post-content`, footer part. `functions.php`: `add_theme_support('editor-styles')`, enqueue `assets/css/base.css` (file may be empty until Task 4). `bin/wp theme activate villeda`.
- [x] **Step 4: Run** → `PASS 02-theme`.
- [x] **Step 5: Verify skill** `.claude/skills/verify-villeda/SKILL.md`: prerequisites (Local site started, `http://localhost:10003`), command `bash tests/run.sh`, visual check procedure (Task 5), list of checks with one line each. Commit "Add villeda block theme with design tokens".

**Acceptance:** active theme `villeda`; theme.json settings/styles deep-equal §09; preset CSS vars on the front end.

### Task 3: Self-hosted fonts

**Files:** Create `assets/fonts/{cormorant-garamond,cormorant-garamond-italic,manrope,jost}.woff2`, `assets/fonts/LICENSE-OFL.txt`, `tests/checks/03-fonts.sh`.

- [x] **Step 1: Check first:** front page HTML has `@font-face` for the 4 families/styles with `src` under `/wp-content/themes/villeda/assets/fonts/`; each URL returns 200 with `content-type` `font/woff2` and `file` reports `Web Open Font Format (Version 2)`; front page and `base.css` contain no `fonts.googleapis.com` / `fonts.gstatic.com`.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Download** variable latin-subset woff2 from the Google Fonts CSS2 API (request with a modern Chrome User-Agent): `Cormorant+Garamond:ital,wght@0,400..600;1,400..500`, `Manrope:wght@400..600`, `Jost:wght@400..500`; take the `/* latin */` block's URL for each face. Add OFL license text.
- [x] **Step 4: Run** → `PASS 03-fonts`. Commit "Self-host theme fonts".

**Acceptance:** 4 woff2 served locally via theme.json `fontFace`; no Google Fonts requests.

### Task 4: CSS port and per-block split

**Files:** Create `assets/css/base.css`, `assets/css/blocks/*.css`, `tests/lib/css_split.py`, `tests/checks/04-css.sh`; modify `functions.php`.

- [x] **Step 1: Write `tests/lib/css_split.py` checks first:** parse rules (brace-matched, at-rules keep their wrapper: a rule inside `@container site (max-width:640px)` is compared as `@container site (max-width:640px) > selector{decls}`; whitespace/comments normalised). Assert: (a) multiset of rules in `base.css` + `blocks/*.css` == multiset of rules in `css/vl.css` (minus `:root` declarations of `--wp--preset--*` / `--wp--custom--*`) + `css/vl-pages.css` — nothing lost, nothing duplicated, nothing invented; (b) `base.css` has no `--wp--preset--`/`--wp--custom--` definitions; (c) every `var(--name)` used in base+blocks is defined either in theme.json output (`curl` front page, collect `--wp--*` definitions) or in a remaining `:root` in base.css; (d) every rule in `blocks/<slug>.css` has a selector rooted at that slug's classes per the map in this plan; (e) prints the `_unassigned.css` selector list.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Split** (scripted, `tests/lib/css_split.py --write` or a sibling script — never hand-retype CSS). Keep non-preset custom properties from `:root` (if any) in a `:root` block in base.css. `functions.php`: enqueue base.css globally; `wp_enqueue_block_style('villeda/header', …)` for `header.css` + `mega-menu.css`, `wp_enqueue_block_style('villeda/footer', …)` for `footer.css`. Other block files are not enqueued (their blocks are built in later steps).
- [x] **Step 4: Run** → `PASS 04-css`; front page loads base.css (200). Commit "Port design CSS split per block".

**Acceptance:** lossless split proven by (a); no duplicated preset vars; all vars resolve; only base/header/mega-menu/footer CSS on the page.

### Task 5: Header and footer blocks + template parts

**Files:** Create `blocks/header/{block.json,render.php,view.js}`, `blocks/footer/{block.json,render.php}`, theme `assets/img/logo-ivory.png`, `logo-carbon.png`; modify `parts/header.html`, `parts/footer.html`, `functions.php`; create `tests/checks/05-parts.sh`.

- [x] **Step 1: Check first** (`tests/checks/05-parts.sh`, curl front page): exactly one `data-vl-block="header"` and one `data-vl-block="footer"`; header has nav `aria-label="Principal"` with links Relojes, Joyería, Boda, Tiendas, Historia pointing to `/relojes/`, `/joyeria/`, `/boda-y-compromiso/`, `/tiendas/`, `/nuestra-historia/`; two `.vl-mega` panels with the Header board's columns and copy; logo `<img>` with `alt="Villeda Joyerías"` resolving 200; CTA "Agendar visita" → `/agendar-cita/`; search, account (`/mi-cuenta/`), cart (`/carrito/`) icon links with Spanish `aria-label`s; burger button `aria-label="Abrir menú"` + `aria-expanded`; footer contains `Lun – Dom 10:00 – 20:00`, `PBX (+502) 6671-9200`, `mailto:info@joyeriasvilleda.com`, the 3 social URLs from HANDOFF §2, the 4 nav columns from the Footer board, legal line with current year; `view.js` of header is loaded once, footer loads no JS; no `{{`, `<sc-`, `.dc.html` or `/_blob/` strings in the output.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement** from `design/Header.dc.html` / `Footer.dc.html` markup (`<x-dc>` content), board links mapped to the HANDOFF URL map, blob images replaced by theme assets. Counts on cart/wishlist badges are omitted until WooCommerce (step 3). `view.js`: `document.querySelectorAll('[data-vl-block="header"]')` → burger toggles `.vl-mobile-menu` (render it hidden with `hidden`, set `aria-expanded`, Escape closes, focus returns to burger), mega menus open on hover and on keyboard focus-within, close on Escape. Respect `prefers-reduced-motion` (no JS animation).
- [x] **Step 4: Run** → `PASS 05-parts`; `bash tests/run.sh` all PASS.
- [x] **Step 5: Visual check** (Claude in Chrome): screenshots of `http://localhost:10003/` at 1440, 834, 390 px wide (header + footer), compared with the Header and Footer boards in the canvas; mobile menu open at 390 px; keyboard Tab through the header shows visible focus. Save screenshots under `docs/superpowers/reports/step1/`. Commit "Add header and footer template parts".

**Acceptance:** checks pass; header/footer visually match the boards at 1440/834/390; mobile menu and mega menu work by mouse and keyboard.

---

## Owner steps
None for step 1 beyond the GitHub repo the owner asked for (created in Task 1 with the active `gh` account `BladimirLopez07`).
Needed later (not blocking step 1): `generator/` and `brief/` folders from the Claude Design handoff bundle (HANDOFF §3) — not in the canvas; required by steps 3 (product/store data) and 7 (chatbot flows).
