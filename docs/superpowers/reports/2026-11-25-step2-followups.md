# Villeda step 2 follow-ups — run report (2026-11-25)
Mode: personal. Plan: the 9 acceptance criteria listed in chat (normal-size run, built by the controller). Branch: `feat/step2-home`; PR #2. Environment: Local only.

## Result
You chose the pre-launch fixes, the weak checks and the editor/admin polish; the auditor's setup changes were left out. All of them are done, one commit each, `34bec7d..e6f9657`.
- **Home page:** loads no WooCommerce scripts, jQuery or tracking cookies, and keyboard focus never hides behind the mobile bar.
- **Titles:** pages are titled "Inicio — Joyerías Villeda".
- **Editor and admin:** the editor preview no longer replays the hero animation, and the WooCommerce admin is in Spanish.
- **Checks:** checks 02, 03, 05, 07, 09 and 10 are stricter. All 11 checks pass.

## Tasks
| # | Fix | Status | Evidence | Commit |
|---|---|---|---|---|
| 1 | #21 WooCommerce assets only on shop pages | verified | 09: 12 assets × 2 pages FAIL before, PASS after; product page keeps `woocommerce-js`; no `sbjs_` cookies | `cff7a8c` |
| 2 | #44 focus clear of the mobile dock | verified | sweep at 390: 20+ stops under the bar without padding, 0 with; selftest FAILs at `scroll-padding-bottom:0` | `7b96c63` |
| 3 | #24 titles | verified | 05: `/`, post and 404 titles FAIL before, PASS after | `62918b5` |
| 4 | #23 here-strings in checks | verified | planted early match on a 450 KB page: old form missed, new caught | `34bec7d` |
| 5 | check 09 image proof | verified | old PNGs: 5 duplicates FAIL; a changed served file FAILs | `d38d807` |
| 6 | #29 editor animations | verified | 11: 17 animated elements FAIL before, 0 after; front end still animates | `39c8843` |
| 7 | #30 WooCommerce in Spanish | verified | 07: `Productos|Pagos|Pedidos`; admin menu screenshot | `e6f9657` |
| 8 | #43 `villeda_now` clock filter | verified | 10: 09:59–21:00 boundaries through the real `render.php` | `06b6826` |

## Final verification
One verifier checked 10 criteria and all passed. The full suite (01–11) passed once at `e6f9657`.

The verifier's gaps, quoted:
- "`woocommerce-no-js` body class remains on `/`; only the wc-no-js script is gone, which matches the criterion's wording."
- "The fallback to the real clock is not distinguishable from the filter being ignored, because the real GT time (10:45) is "open" and the bad values also showed open."
- "The es_MX pack is installed in `wp-content/languages`, outside git, so it must be installed on other environments."
- "I did not re-run check 11, which regenerated the screenshots at 10:40, so I relied on the controller's PASS and my reading of the PNG. I also did not probe the canvas animation state myself."

## Owner steps
None in this run. For staging and production, add these to step 2's owner step 1 (each environment needs your OK):

```
OWNER STEP 2: Follow-up settings on a new environment (later, with your OK)
Where: terminal, WP-CLI on that environment
Do:
  1. wp language plugin install woocommerce es_MX
  2. wp eval-file bin/setup/front-page.php   (also sets the site name "Joyerías Villeda")
Checked first: nothing. Only Local was touched.
You should see: wp eval 'echo __("Products","woocommerce");' prints "Productos"; the home page <title> is "Inicio — Joyerías Villeda".
If not: the language pack is missing; repeat step 1.
Blocks: nothing.
```

## Assumptions
- **#21, order attribution:** WooCommerce's order attribution (sourcebuster) now starts on the first shop page a visitor opens, not on the Home page.
- **#24, site name:** the site name is now "Joyerías Villeda". That also changes the wp-admin title.
- **#30, translation:** WooCommerce uses the es_MX translation, because there is no es_GT pack. Core keeps es_GT, and its pack still lacks some admin strings ("Add Page", "Patterns", "Template").
- **#29, #44 location:** both fixes live in the hand-written `a11y.css`, with TODOs, next to the earlier overrides.

## Out-of-scope flags
- **#46 · core es_GT gaps · low:** core's es_GT pack leaves some admin and editor strings in English ("Add Page", "Patterns", "Template", "Revisions", "Last edited"). This is a WordPress translation gap, not the theme's.

## Process notes
- **#44's first test was wrong:** it measured the 0-height `.vl-dock` wrapper, not `.vl-dock__bar`, so it passed before any fix. It was caught by probing why the test couldn't fail, then fixed.
- **Temporary debug plugin:** it was used to find why the WooCommerce translation didn't stick (strings stored under the es_MX locale while lookups use es_GT). It was removed, and `wp-content/mu-plugins` no longer exists.
- **Test data:** the editor test's 3 revisions of "Inicio" were removed afterwards; 0 left.

## Auditor
Not needed: a clean run, with no failed checks, retries, blocks or skips. This project was audited on 2026-11-25.

## Next actions
- PR #2 is updated with these commits.
- Merging PR #2 needs your OK.
