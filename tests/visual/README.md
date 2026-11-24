# Headless visual harness

Dev-only. It compares WordPress with the design boards block by block, in headless Chromium. It never uses
Claude in Chrome (owner decision 2026-11-24).

## Setup
- Node 22. `npm ci` in this folder (check 08 does it when `node_modules/` is missing).
- `playwright` is pinned to **1.64.1**. Its `playwright-core/browsers.json` asks for `chromium-headless-shell`
  revision **1248**, which is already in `~/Library/Caches/ms-playwright`, so no browser download is needed.
  1.65.x wants 1254/1255, which are not cached. If you bump Playwright, run `npx playwright install chromium-headless-shell`.
- WordPress at `http://localhost:10003` (override with `VL_WP_URL`).

## Commands
```
node board.mjs [Header Footer Main …]                      # reference pages → out/ref/<board>.html
node diff.mjs --page parts --page home --interact          # what check 08 runs (one browser for all of it)
node diff.mjs --page parts                                 # header + footer on /?p=1 (static header) vs the Header/Footer boards
node diff.mjs --page home                                  # every block on / vs the Main board
node diff.mjs --page parts --block footer                  # one block only
node diff.mjs --page parts --selftest                      # proves the diff can fail
node interact.mjs                                          # header behaviour on /?p=1
node interact.mjs --selftest                               # proves the interaction check can fail
```
Output: `out/<page>/<width>/<block>-{ref,wp,diff}.png` and `out/<page>/report.json`. The selftest writes to
`out/<page>-selftest/`. Open the PNGs with `open tests/visual/out/parts/1440/` (Finder) or any image viewer.
In the `-diff.png` images, red/yellow pixels are the ones that differ.

Typical run time, warm: check 08 (parts + home + interact) takes about 11 s, `--page parts` 5 s, `--page home`
4 s, `interact.mjs` 2–3 s, the diff selftest 8 s and the interact selftest 4–5 s. The first run after the site has
been idle can take longer while PHP warms up.

Afterwards no browser may be left running: `pgrep -fl 'ms-playwright/chromium_headless_shell'` must print nothing.
This pattern matches only Playwright's cached shell, not other headless Chrome instances on the machine.

## board.mjs: reference pages
From `design/<Board>.dc.html`:
- It takes the `<x-dc>` markup and keeps the board's own stylesheets: the `<head>` links (`css/vl.css`, plus
  `css/vl-pages.css` where the board links it, as Header and Footer do but Main does not) and the `<helmet>` styles.
- The Google Fonts `<link>`/preconnect is dropped. In its place go the theme's `@font-face` rules, built from
  `theme.json` `fontFace` with the same descriptors WordPress prints (`font-display:fallback`). The theme's woff2
  files are inlined as `data:` URIs, because Chromium blocks `file://` fonts on a `file://` page.
  These are the same font files WordPress serves.
- `/_blob/<id>` maps to the local file named in `assets/img/MANIFEST.tsv`, as an absolute `file://` URL.
  Those are the same bytes as the theme copies (check 05 verifies that).
- The board's `DCLogic` class runs in a Node `vm` against a stub (`props` from `data-props` defaults, a
  `setState` that just merges). The clock is fixed at 2026-11-24 15:00 America/Guatemala, so the stores show
  "Abierto ahora". `renderVals()` then expands `<sc-for>`, `<sc-if>` and `{{holes}}`:
  - holes take dotted paths or literals;
  - an attribute whose whole value is a function or undefined hole is dropped;
  - every `on*="{{…}}"` attribute is dropped;
  - booleans and strings are written as text.
- It exits 1 if any `{{`, `<sc-`, `<dc-`, `/_blob/` or Google Fonts URL is left, or if a hole is not defined
  by `renderVals()`.

## diff.mjs: what is compared
- **Browser.** One headless Chromium for the whole run, closed in `finally`.
- **Contexts.** One per width (1440, 834, 390), with:
  - viewport height 1000 and `deviceScaleFactor` 1;
  - `reducedMotion: 'reduce'`, timezone `America/Guatemala`, locale `es-GT`;
  - `page.clock.setFixedTime(2026-11-24 15:00 GT)` before navigation, the same for the board and WordPress.
- **Loading.** After load it waits for `document.fonts.ready` and every `<img>`. Lazy images are switched to
  eager first; this changes loading only, not looks.
  Then `img.decode()` on every image (Task 8): a large PNG can be `complete` but not yet decoded, and the screenshot would miss it.
- **Screenshots.** Every `[data-vl-block]` of the reference board that WordPress also renders (the first match)
  gets an element screenshot on both pages, with `animations: 'disabled'`.
- **Overlays hidden.** Sticky and fixed elements outside the block would be painted over its screenshot: the
  overlay header, the mobile dock and the chat bubble.
  - Before each block screenshot, both pages mark every element with computed `position: fixed|sticky` that is
    not the block, not inside it and not one of its ancestors, with `data-vl-overlay-hidden`.
  - A temporary style gives those elements `visibility:hidden!important; transition:none!important`. Layout does
    not change.
  - Both are removed right after the screenshot.
  - The header block itself is still diffed on its own: when the header is the block, it is not hidden.
  - Proof: at 390 in the Main reference, `carrusel-productos` showed the header's count badge and the dock bar
    before the change (`out/proof/carrusel-productos-390-before.png`) and neither after
    (`out/proof/carrusel-productos-390-after.png`).
- **Capture box.** Each block is captured with its integer inner box (top/left `ceil`, bottom/right `floor` of its fractional box, document coordinates), the same rule on both pages, so a neighbour's edge row never enters a capture.
- **Comparison.** Both images are padded to the same size with transparent pixels, so a size mismatch counts.
  Then pixelmatch with `threshold: 0.1` gives `ratio = diff pixels / total pixels`. The width/height delta is
  reported as `size Δ`.
- **Sub-pixel phase.** On `/` the footer starts at y = 113.59 px, because of the post list above it, which is
  not under test. In the board it starts at y = 0. Chromium rounds each text line differently at a different
  fractional y, so a byte-identical footer measured 0.70 % / 0.52 % (1440/834).
  - Before the screenshots, the reference page gets an invisible spacer before the block, of the fractional
    difference (< 1 px). In a flex/grid parent it gets extra `margin-top` instead.
  - After that both blocks start at the same fractional y and the footer measures 0.000 %.
  - WordPress is never modified.
  - `refPhasePx` in `report.json` records the shift.
- **Missing blocks.** A reference block that WordPress does not render is a FAIL ("missing in WordPress"),
  unless the page lists it as `pending` in `thresholds.json` (see below).
- **Hidden blocks.** A block hidden in both pages is reported as `skip`. Example: the mega menus
  (`[data-vl-block="mega-menu"]`, `visibility:hidden` until hover/focus). A block visible in only one page is a
  FAIL. The open state of the mega menus is not diffed here; `interact.mjs` checks it.
- **WordPress page only:**
  - `document.documentElement.scrollWidth <= innerWidth` at each width;
  - console errors and page errors;
  - axe-core with `runOnly: ['wcag2a','wcag2aa']`, on the whole document, or on the block with `--block`.
- **Exit code.** It is 1 on any of these:
  - a ratio over its threshold;
  - a block missing in WordPress, or pending but already rendered;
  - overflow, a console error or an axe violation;
  - a block visible on one side only;
  - an `interact.mjs` assertion failing;
  - a harness error.

  The table shows every block × width, with PASS / FAIL / PENDING / SKIP / skip.

## thresholds.json
```
{
  "default": <ratio>,
  "blocks": { "<slug>": { "max": <ratio>, "reason": "…" } },              // all pages
  "pages": {
    "<page>": {
      "pending": ["<slug>", …],                                          // not built yet
      "blocks": { "<slug>": { "max": <ratio> | "skip": true, "reason": "…" } }  // this page only
    }
  }
}
```
- A per-block exception must carry a written reason, and none may exceed 0.01 (1 %) without the owner's OK.
  Page-scoped entries override the global ones.
- **`pending`** lists the reference blocks that WordPress does not render yet. They print as `PENDING` instead
  of failing as missing. Each later task removes its slugs from the list when it builds the block.
  - A pending block that WordPress already renders FAILs ("remove it from pending").
  - A pending slug that no reference board has FAILs too.

  So the list can't go stale. Today `home` lists all 14 Home blocks.
- **`skip`** must carry a reason. Today only `home` → `footer` uses it: the Home board's footer is an older
  variant than the Footer board (flag #19). The footer template part is judged against the Footer board in
  `--page parts`, where it measures 0.000 %. Without the skip it would measure 14.1 / 6.0 / 7.6 % against the
  Main board.

### Calibration (Task 1, 2026-11-24)
Measured with `--page parts` on step 1 (known good): `/` against the Header and Footer boards. The results were
identical over 4 runs.

| block  | 1440    | 834     | 390     | what differs |
|--------|---------|---------|---------|--------------|
| header | 0.277 % | 0.293 % | 0.616 % | only the count badges: the board shows sample counts "3" (wishlist) and "2" (cart); WordPress hides counts at 0 (step 1 rule, check 05). At 390 only the cart badge shows, on a much smaller bar, hence the higher ratio. |
| footer | 0.000 % | 0.000 % | 0.000 % | nothing (after the sub-pixel phase alignment; 0.704 / 0.520 / 0.216 % without it) |

Rendering noise is therefore 0. The only diff is a known, intended content difference. The default is
**0.0075 (0.75 %)**:
- it is the smallest round value above the highest measurement (0.616 %), with about 20 % margin;
- it is below the 1 % cap;
- no per-block exception is needed.

For scale, the selftest's `padding-top:200px` change scores 9.6–12 %.

Note for later tasks: once `templates/front-page.html` renders the overlay header on `/`, `--page parts` will
compare an overlay header with the static Header board. It will then need a URL with the static header (for
example `/?p=1`) or another board mapping. `--page home` already compares `/` with the Main board's overlay header.

### Selftest
`--selftest` modifies only the WordPress page in the browser, never theme files:
- **(a)** `page.addStyleTag('.vl-footer{padding-top:200px}')`. The footer must go over its threshold at all
  3 widths. It is not 120px: `--wp--preset--spacing--70` already resolves to 120px at 1440, so a 120px change
  would be invisible there.
- **(b)** a 1600 px wide `<div>` appended to `<body>`. The overflow check must fail at all 3 widths.
- **(c)** the footer removed from the WordPress DOM (`element.remove()` in the page). The footer must FAIL as
  "missing in WordPress" at all 3 widths.

It exits 0 only if all three mutations are detected.

## interact.mjs: header behaviour
It runs on `/?p=1`, which has the static header, with the same context settings. Each assertion prints
PASS/FAIL:
- **1440:**
  - the "Relojes" mega menu opens on hover and closes when the pointer leaves;
  - it opens on keyboard focus (Tab until the "Relojes" link is focused);
  - that link has `:focus-visible` with a non-zero outline;
  - Tab moves focus into the panel, and Escape then hides it and returns focus to "Relojes".
- **390:**
  - the burger opens `.vl-mobile-menu` (`aria-expanded="true"`, `body` overflow `hidden`), and focus lands on
    its first focusable element;
  - Shift+Tab wraps to the last element, and Tab wraps back to the first;
  - Escape closes the menu (`aria-expanded="false"`, overflow released), and focus returns to the burger.

`--selftest` replaces `blocks/header/view.js` with an empty script, through `context.route`; no theme file is
touched. All 7 JS-driven assertions must then FAIL: the mega-menu Escape assertions and every mobile-menu
assertion. The CSS-driven ones (hover, focus, outline) still pass. Check 08 runs these assertions through
`diff.mjs --interact`, in the same browser.
