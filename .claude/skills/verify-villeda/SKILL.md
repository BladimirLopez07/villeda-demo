---
name: verify-villeda
description: Use to verify the Villeda WordPress theme/plugin work — runs the project checks and the visual check.
---

# Verify Villeda

## Prerequisites
- Local app running with the site "villeda-demo" started.
- Site reachable at http://localhost:10003.
- `bin/wp` (from the project root) for WP-CLI.

## Run
```
bash tests/run.sh
```
All lines must be `PASS`.

## Checks
- `01-import`: canvas import integrity.
- `02-theme`: villeda theme active, theme.json equals DesignSystem §09 plus the documented `ALLOWED_ADDITIONS` and `FLUID_OVERRIDES` (font sizes md..display carry css/vl.css's own `clamp()` with `fluid: false`) in `tests/lib/themejson.py` (values checked against `css/vl.css` `:root`), preset CSS vars on the front end (incl. theme spacing-50, not the WP default scale).
- `03-fonts`: self-hosted woff2 fonts declared and served (HTTP 200), latin subset recorded in SOURCES.txt, OFL present, no Google Fonts requests.
- `04-css`: lossless CSS split of three sources (`css/vl.css`, `css/vl-pages.css` and the Home board's `<helmet><style>` in `design/Main.dc.html`, minus `BOARD_EXCLUDE`) → `base.css` + `blocks/<slug>.css`; rule counts printed per source (in → out), 0 missing/extra/duplicated, every rule in the file its owner rules say (a rule moved to another file FAILs); preset vars only from theme.json (no `--wp--preset--`/`--wp--custom--` definitions in theme CSS); every `var()` resolves; front end links base.css (200) and only the CSS of the blocks rendered on `/` (header + mega-menu, footer, and each Home block found by `data-vl-block`; linked or inlined).

- `05-parts`: header/footer blocks (template parts; on `/` the overlay header block used directly by `templates/front-page.html`) on `/`, `/?p=1`, `/tiendas/` (404) and `/marca/longines/` (404): one `data-vl-block` header/footer, two mega-menus; `.vl-site` wraps header, `main#contenido` and footer; design skip link is the first focusable element (no WP skip link); main nav labels/URLs in order and `aria-current="page"` only on the current section (never `aria-current="false"`); mega columns, brand URLs, feature images (200); logo (200), icon links, CTA, burger (`aria-expanded`, `aria-controls` → hidden `.vl-mobile-menu`); no count badges at 0; footer contact, social URLs, 4 nav columns, current year; per page only header/mega-menu/footer block CSS (plus `hero-editorial` on `/`), each printed after `villeda-base-css` (linked or inlined), the header variant (`/` overlay: no `vl-header--static`; `/?p=1`, the 404s: static), and one `blocks/header/view.js`, no footer script; no WordPress skip link (server-side `#wp-skip-link` or legacy `#skip-link-styles` + JS); hand-written `assets/css/a11y.css` (`.vl-sr:focus-visible`, shows the skip link on focus) loads after base and its `var()`s resolve; Site Editor simulation (`bin/wp --exec='define("WP_ADMIN", true);' eval` + `_wp_get_iframed_editor_assets()`): `villeda-base` registered and base, a11y and the header/mega-menu/footer block styles all print, base first (`tests/lib/style_order.py`); no prototype leftovers (`{{`, `<sc-`, `.dc.html`, `/_blob/`, Google Fonts); theme images byte-identical to `assets/img/`. Parser: `tests/lib/parts.py`.

- `06-mega-contrast`: `a11y.css` linked (200); it has a `.vl-mega__title` color rule (and no gold-deep rule on other eyebrows: the feature-card captions sit on carbon) and a `.vl-mega … :focus-visible` outline-color rule, both `gold-deep` and more specific than base.css's `.vl-on-dark` champagne rules; `gold-deep` on `ivory` (theme.json) ≥ 4.5:1. Owner decision 2026-11-23.
- `07-locale`: `WPLANG` = `es_GT`, `timezone_string` = `America/Guatemala`, `<html lang="es">` (the es_GT pack's tag) or `es-GT` on `/` and on a 404, 404 title in Spanish. These are site settings (database + `wp-content/languages/`, not in git): repeat them on every new environment.
- `09-woo`: WooCommerce active; `GT`/`GTQ`, `left_space`, `,` thousands, `.` decimal, 2 decimals; exactly the board's 6 SKUs, with title, price, `pa_marca` brand, category (`relojes` + `hombre`/`mujer`/`automaticos`) and tag (`novedades`) sets, `menu_order`, `_villeda_badge`, stock (p3 managed at qty ≤ the low-stock threshold, the rest in stock) and image alt, all parsed from `design/Main.dc.html` `renderVals()` (not from the setup script); each featured image answers 200; `wc_price(20894)` contains `Q&nbsp;20,894.00`; WooCommerce's general/layout/smallscreen CSS is not printed on `/`. Like 07, WooCommerce and its settings are database state (not in git): on a new environment run `bin/wp plugin install woocommerce --activate`, then re-seed with `bin/wp eval-file bin/setup/woocommerce.php` (idempotent: matches by SKU/slug, no duplicate attachments). The PNGs in `bin/setup/img/` come from `node bin/setup/render-images.mjs`.
- `10-home`: the page "Inicio" (slug `inicio`, published) is the static front page (`show_on_front`, `page_on_front`) and its stored content equals the canonical list `bin/setup/home-blocks.php` (each step-2 task appends its block there); rendered Home blocks = that list, in `design/Main.dc.html` order; per block, text (whitespace normalized), element/class structure, aria-labels and links equal the board's (`href="#"` mapped to `LINKS` in `tests/lib/home.py`); one `h1`; no `href="#"` in `main` (the footer's legal links are flagged, step 1); no prototype leftovers outside `<style>`; the header is a direct child of `.vl-site` (overlay, flag 6); each block's CSS is printed after `villeda-base-css` and only for blocks on the page; no script of a block that is not on the page. Page and settings are database state (not in git): `bin/wp eval-file bin/setup/front-page.php` (idempotent, matches by slug). Parser: `tests/lib/home.py`.
- `08-visual`: headless visual check, `tests/visual/diff.mjs --page parts --page home --interact` in one browser. It prints the per-block tables and the interaction results. It runs `npm ci` in `tests/visual/` only when `node_modules/` is missing.
  - **Diff.** Each page is compared with its board at 1440/834/390: `parts` is header + footer on `/?p=1` (static header; `/` uses the overlay header) against the Header/Footer boards, `home` is `/` against the Main board. Each block's pixel ratio must stay under `tests/visual/thresholds.json`.
  - **Missing blocks.** A reference block missing in WordPress FAILs, unless it is in the page's `pending` list (printed as PENDING). A pending block that WordPress already renders FAILs ("remove it from pending"). The `home` footer is skipped with a written reason (flag #19).
  - **WordPress page.** No horizontal overflow, no console errors, no axe-core `wcag2a`/`wcag2aa` violations.
  - **Header behaviour** (`interact.mjs`): on `/` (overlay header, 1440 and 390) the header is transparent and not `is-solid` before scrolling and at 20 px, `is-solid` with the carbon background after 200 px, and stays at the top; on `/?p=1`: the mega menu opens on hover and on focus, Escape closes it and returns focus to its trigger, the focus outline is visible, and the mobile menu opens, traps focus, locks scroll and closes with Escape back to the burger.

## Visual check (headless)
**Claude in Chrome (`mcp__claude-in-chrome__*`) must not be used for this project: it slows the owner's computer (owner decision 2026-11-24). Visual checks run only in headless Playwright, one browser process at a time, closed after each run.**

1. Commands, from `tests/visual/` (`npm ci` once; Playwright 1.64.1 uses the cached `chromium_headless_shell-1248`, so there is no download):
   - `node board.mjs`: builds the reference pages `out/ref/{header,footer,main}.html` from `design/*.dc.html` and fails on any prototype leftover.
   - `node diff.mjs --page parts --page home --interact`: the same run as check 08.
   - `--page parts` or `--page home` alone; `--block <slug>` limits a run to one block.
   - `node diff.mjs --page parts --selftest`: must print `PASS selftest`. It proves that a footer CSS change, a 1600 px overflow and a footer removed from the WordPress DOM ("missing in WordPress") each make the run fail.
   - `node interact.mjs [--selftest]`: header behaviour on `/?p=1` and the overlay scroll check on `/`. The selftest replaces `blocks/header/view.js` with an empty script through `context.route`; all 11 JS-driven assertions must then FAIL.
2. What it compares:
   - **Reference.** The board itself is rendered as a static page with the same fonts and images as the theme. Its `DCLogic` values are expanded and the clock is fixed at 2026-11-24 15:00 GT.
   - **Diff.** Each reference `[data-vl-block]` is screenshotted at 1440, 834 and 390 with reduced motion, and pixelmatched (`threshold: 0.1`) against the WordPress page. Each block's ratio must stay under `thresholds.json`.
   - **Overlays.** While a block is captured, every fixed/sticky element outside it (the overlay header, the dock, the chat bubble) is hidden on both pages with a temporary `visibility:hidden`, then restored. The header is still diffed on its own.
   - **Pending rule.** A reference block that WordPress doesn't render is a FAIL ("missing in WordPress"), unless it is in `thresholds.json` `pages.<page>.pending`, where it prints as PENDING.
     - When a task builds a block, it must remove that slug from `pending`. A pending block that WordPress renders FAILs.
     - Skips (`"skip": true`) need a written `reason`. Exceptions above 1 % need the owner's OK.
   - **WordPress page.** It is also checked for horizontal overflow, console errors and axe `wcag2a`/`wcag2aa` violations.
   - **Hidden blocks.** Blocks hidden in both pages (the closed mega menus) are skipped; their open state is covered by `interact.mjs`.
   - **Method.** Calibration and the sub-pixel alignment are described in `tests/visual/README.md`.
3. Output:
   - PNGs go to `tests/visual/out/<page>/<width>/<block>-{ref,wp,diff}.png`, and numbers to `out/<page>/report.json`. Open them with `open tests/visual/out/parts/1440/` or with the Read tool. In the diff images, red/yellow marks the differing pixels.
   - The selftest writes to `out/<page>-selftest/`.
4. Typical runtime: about 11 s for check 08 (parts + home + interact), about 8 s for the diff selftest, 4–5 s for the interact selftest. Afterwards `pgrep -fl 'ms-playwright/chromium_headless_shell'` must print nothing. This pattern matches only Playwright's shell, not other headless Chrome instances.
5. Not covered: the visual look of the open states (mega panel, mobile menu) is not pixel-diffed; `interact.mjs` checks their behaviour only.
