# Villeda step 3: WooCommerce pages — run report (2026-11-26)
Mode: personal. There is no plan file: you said "build away and test after a whole page is completed", so the criteria were listed in my chat reply before the build, and I built the pages myself. Branch `feat/step3-woocommerce` (on `feat/step2-home`, PR #2 open), 13 commits `d344268..984908b`. Environment: Local only.

## Result
The shop now works end to end on the 6 sample watches.
- **Shop pages:** `/relojes/` lists the watches with the board's filters, sorting, search with suggestions and a mobile filter drawer. Each watch has a product page with a gallery, add to cart, "Reservar para ver en tienda" and WhatsApp with the watch.
- **Buying:** the cart and checkout take a real order with Guatemala delivery (city free, departments by carrier, store pickup) and offline payment (Visa link, bank transfer, cash deposit), then show a confirmation.
- **My Account:** `/mi-cuenta/` has sign-in and registration, the panel, orders, "Mis citas" (an empty state until step 4) and the wishlist.
- **Look:** each page matches its board's layout at 1440, 834 and 390, with WooCommerce's own CSS and select2 removed.
- **Checks:** all 12 pass. The new check 12 tests the five pages (60 assertions).

## Tasks
| # | Page | Status | Evidence | Commit |
|---|---|---|---|---|
| 1 | `/relojes/` catalog (Catalogo board) | verified | check 12, 15 assertions: filters, chip, sort, header-link presets, search and SKU search, suggestions, empty state, drawer. Screenshots match the board's layout | `36ee8c6` (+ `d344268`, `bf201bb`) |
| 2 | Product page (Producto board) | verified | 10 assertions: WhatsApp link identical to the board's, reserve link, gallery, specs only when present, add to cart | `c88f43e` (+ `f30f842`) |
| 3 | Cart (Carrito board) | verified | 9 assertions: board's add message, quantity, coupon error, WhatsApp listing the cart, empty state | `4d4b47c` |
| 4 | Checkout (Checkout board) | verified | 7 assertions: errors, pickup without an address, a real order checked through WP-CLI (on hold, Visa link, NIT, delivery, total), test orders deleted | `4c1ef6b` |
| 5 | My Account (Cuenta board) | verified; final-check C1 blocked after 3 attempts, see below | 19 assertions: panel, nav, orders, order view, addresses and account forms, the saves, "Mis citas", wishlist signed out, wrong password, registration, logout | `c112717`, `d0c0441`, `7aaac46`, `984908b` |

## Final verification
An independent verifier (Opus, because this touches money, logins and customer data) checked 7 criteria and 5 probe areas.
- **Attempt 1:** everything passed except the account pages.
  - **Passed:** the catalog, product, cart and checkout pages (C2–C5); the regression check (C7); and these probes:
    - **checkout and money:** a missing or forged nonce places no order; tampered delivery or payment values are rejected; totals match the cart; a wrong order key is refused; another customer's order can't be viewed.
    - **accounts:** nonces are present; the card and suggestion endpoints show published products only.
    - **escaping:** search and filter values from the URL are escaped.
    - **keyboard:** every Tab stop is visible, and the radio cards work with the arrow keys and Space.
  - **Failed:**
    - **C1/C6:** WooCommerce's account sub-pages (order view, addresses, account details) were unstyled, and the select2 "Departamento" dropdown failed axe.
    - **P5:** select2 loaded on the cart, checkout and account pages.
- **Attempt 2:** C6, P5 and the minor copy items passed. C1 still had polish gaps.
- **Attempt 3:** C1 failed on the addresses overview: the intro touched the heading and the "Editar" link was unstyled. Under the run-task rule, **C1 is marked blocked after 3 attempts**. I then fixed those last gaps test-first (`984908b`). They pass in check 12 (60/60), but **no independent verifier re-checked them**.

The verifier's gaps from the last attempt that still stand, quoted:
- "`date_format` … Other places that follow the site format, not checked in the browser: WooCommerce order emails, order notes and downloads, the product review date (`review-meta.php`), post dates (`get_the_date` gives "20 de noviembre de 2026" for post 1), and wp-admin." (The checkout confirmation now uses the site format too.)
- "`date_format` is database state set by `bin/setup/front-page.php`, so other environments need it too."
- "Gaps under 12 px that I'm treating as part of the design: 8 px between each label and its input (`.vl-label`) on every form, and 0 px between the address lines (phone to email). I didn't compare these against the board."
- From attempt 1: "Check 12's catalog test covers only the price chip. The pmin/pmax fields were tested by URL (curl) only, not the auto-submit." and "`/tarjetas` returns any published product, including ones hidden from the catalog (not tested)."

## Owner steps
None in this run. For staging and production, add to the step-2 environment steps, each with your OK per environment:
```
OWNER STEP: Step-3 settings on a new environment (later)
Where: terminal, WP-CLI on that environment
Do:
  1. wp eval-file bin/setup/woocommerce.php
  2. wp eval-file bin/setup/shop.php        (pages /relojes/ /carrito/ /finalizar-compra/ /mi-cuenta/, /producto/ URLs, style categories, the Guatemala zone and its 3 delivery methods, the 3 payment methods, registration)
  3. wp eval-file bin/setup/front-page.php  (site name, date format, "Inicio")
  4. wp language plugin install woocommerce es_MX
  5. wp rewrite flush
You should see: /relojes/ lists the watches; a test order reaches "¡Gracias por tu pedido!".
```

## Your decisions in this run
- **"ok build, dont do a lot of verification, verify each page after building it completly":** one check per page, when complete (check 12). No per-task verifiers.
- **"you dont need to plan …, just build away and test after a whole page is completed":** no plan file; a normal-size run built by me.

## Assumptions (yours to overrule)
1. **Sample data:** the boards' sample data is a placeholder (HANDOFF §6), and the Home and Catalogo boards disagree on some names and gender. The 6 seeded watches keep the Home board's data; the catalog adds the board's style categories by SKU.
2. **Catalog URLs:** filters are URL parameters, using the scheme of the step-1 header links (`genero`, `categoria`, `precio`, `orden`), plus `marca`, `pmin`, `pmax` and `q`.
3. **Product page:** availability per store shows "Consultar" until per-store inventory exists in step 4 (flag 48). The stock chip says "Disponible", "Últimas piezas" or "Agotado".
4. **After "Agregar al carrito":** the shopper goes to the cart, where the board's "Agregaste … a tu carrito." message shows.
5. **Delivery to departments:** Q0 on the order; the carrier's Q40–Q60 is paid on delivery (HANDOFF §2). City delivery isn't limited to Guatemala City (flag 51, needs your call).
6. **Payments:** Visa link is a small offline method in the theme until `villeda-core` exists (flag 50). Bank transfer and cash deposit are WooCommerce's own offline methods, renamed. Cash on delivery is off.
7. **Checkout terms:** the checkbox is required; its link goes to `/terminos-y-condiciones/`, which doesn't exist yet (flag 52).
8. **The wishlist** lives in the browser, so `/mi-cuenta/lista-de-deseos/` works without an account.
9. **WooCommerce's stylesheets, select2/selectWoo and its cart and checkout scripts** are dropped. The theme styles WooCommerce's markup itself (HANDOFF §4), and WooCommerce's own account templates get the design's classes.
10. **Site settings:**
    - the date format is now "26 de noviembre de 2026";
    - WooCommerce is in Spanish through the es_MX pack;
    - registration is open on `/mi-cuenta/` with the client's own password.

## Out-of-scope flags
New: #47–#55 in `.claude/flags.md`. None are critical. The ones that need someone:
- **#51 · checkout · medium · needs your call:** should free city delivery be limited to Guatemala City, and should the departments' carrier fee be charged online?
- **#48 · product page · medium · step 4:** per-store availability is a placeholder.
- **#47, #49 · designer:** the boards disagree with each other on some watches, and "Reservar para ver en tienda" is cut off in its button at 1440 (the board has the same problem).
- **#50 · step 4:** move the Visa link method into `villeda-core`.
- **#53–#55 · low:**
  - WooCommerce's show-password toggles are hidden;
  - the account address form has a postcode and no NIT;
  - some WordPress core login messages are in English.

## Extra fixes (personal mode)
Each in its own commit:
- **`d344268` · CSS port:** mixed selector lists are split per owner for every source. Without this, the catalog grid stayed at 3 columns on mobile. The 04 check is lossless, and step-1 assignments only moved by splitting.
- **`f30f842` · CSS port:** the port now reads a list of boards, and the Producto board's two inline gallery rules are added.
- **`43aeb6a` · CSS port:** the Home board's copies of the product grid moved to the carousel. They overrode `.vl-product-grid--3` on every page.
- **`0a41785` · check 05:** it now accepts variables defined in `base.css`. A planted undefined variable still fails it.
- **`bf201bb` · shared code:** the product card markup and its script are shared by the carousel and the catalog. The carousel's HTML is byte-identical before and after.

## Auditor
Log: `~/.claude/setup-audit/log.md`, "## 2026-11-26 · villeda-demo · Villeda step 3: WooCommerce pages". No false passes: it re-ran check 12 twice (60/60) and curled the six shop pages.
- **Coverage (high):** the per-page check tested what each board shows. WooCommerce's own account sub-views (order view, addresses, account details, lost password) are on no board and went untested until the final check found them, one round at a time.
  - That final loop took about 47 min, against about 55 min to build all five pages.
  - The criteria were listed in my chat reply before the build, but they didn't name those sub-views.
  - **Suggested fix:** give each page in `page.mjs` the list of all its views, from WooCommerce's endpoints, and run the axe, overflow and screenshot sweep on each.
- **Check 12 as a regression check (medium):**
  - "matches the board" is a screenshot to review, not an assertion, so a layout regression still passes;
  - account sub-views are measured at 1440 only;
  - each run leaves about 10 WooCommerce guest sessions, which I cleared at the end.
  - **Suggested fix:** compare against saved screenshots of the accepted pages, and clean up sessions inside the check.
- **Reporting (medium):**
  - The site-wide `date_format` change went in inside a polish commit (`7aaac46`); it is listed above, with the places it reaches that weren't checked.
  - The notices change also removed "Seguir comprando" from the checkout's success messages, which wasn't tested.
  - Flag 53 records this run's own decision to hide the show-password toggle.
- **Speed:** each page took 7–15 min, inside the skill's 20–40 min aim. The run was about 1 h 50 min active; the rest of the wall time was an API network stall waiting for "continue" (the 6th time across these runs).

## Next actions (each needs your OK)
1. **Merge PR #2** (step 2) into `main`.
2. **Push `feat/step3-woocommerce` and open PR #3**, "Step 3: WooCommerce pages". Base it on `main` after #2 merges, or on `feat/step2-home` before.
3. **Decide flag #51.**
