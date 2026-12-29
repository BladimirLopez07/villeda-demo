# Joyerías Villeda: WordPress demo

> **This is a practice demo.** It is a portfolio and practice project, not Joyerías Villeda's official website, and it is not affiliated with or endorsed by them. Products, most prices and the jewelry pieces are samples. Please don't place real orders or book real visits on the live demo.

A WordPress build of a proposed redesign for Joyerías Villeda, a jewelry and watch retailer with 7 stores in Guatemala. It turns their current catalog site into a **digital showroom that converts**: every page leads to one of three actions.

1. **Book a visit to try on a watch.** This is the main goal, because higher-priced watches sell after a try-on.
2. **Buy online.** For lower-priced watches, through the WooCommerce cart and checkout.
3. **WhatsApp with context.** Every WhatsApp button sends a prefilled message (product, reference, price, store, the chatbot's answers), so staff receive qualified leads instead of a bare "hola".

Every booking and lead records where it came from, so the business can see which pages and channels bring visits and sales.

**Live demo:** https://propuesta.bladimirlopez.com (sample products, hidden from search engines). Site copy is in Spanish (Guatemala) and prices are in quetzales.

## Stack

- **WordPress block theme** [`villeda`](app/public/wp-content/themes/villeda/): `theme.json` design tokens, 33 custom blocks, self-hosted fonts.
- **WooCommerce** for the watch catalog, cart, checkout and customer accounts.
- **Custom plugin** [`villeda-core`](app/public/wp-content/plugins/villeda-core/): stores, appointments, leads, roles, a REST API, notifications and the "Visa link" payment method.
- **No CSS framework, no React, no build step.** Vanilla JavaScript per block, started by `[data-vl-block]`, so a page loads only its own blocks' scripts.
- Requires WordPress 6.6+ and PHP 8.1+ (`style.css`). Developed on WordPress 7.1 with WooCommerce 11.3.

## What's in the site

| Area | Pages and features |
|---|---|
| Home | Editorial hero, brand carousel, product carousels, store cards that show open or closed from each store's hours |
| Catalog | `/relojes/` with brand, gender, price and category filters plus search; product pages with specs; brand pages |
| Shop | Restyled cart, checkout and My Account, plus a "Mis citas" (my appointments) tab |
| Booking | `/agendar-cita/`: store → date → time → product (optional) → details. Free slots come from store hours, slot capacity and minimum notice |
| Showcase | Jewelry and wedding pages without prices or cart: each piece has a prefilled WhatsApp button |
| Stores | `/tiendas/`: the 7 stores, hours, phones, Waze links |
| Staff portal | `/portal/`: day and week views, top-line numbers, claim an appointment, confirm by WhatsApp, mark arrived / sold / no-show, reschedule |
| Assistant | A guided chatbot (no AI): asks gender → brand → budget and shows matching watches, or hands off to WhatsApp or an advisor with the answers |
| Content | Gifts, history, services, FAQ, contact, 404, empty states, cookie banner |

**Roles:** `vl_manager` sees every store; `vl_advisor` sees only the stores assigned to them. The rule is enforced server side in `map_meta_cap` ([roles.php](app/public/wp-content/plugins/villeda-core/includes/roles.php)). Clients never choose an advisor: an advisor claims a new appointment from the portal.

**Notifications:** client confirmation, a notice to the store, a reminder 24 hours before (hourly WP-Cron job), cancel and reschedule links ([notifications.php](app/public/wp-content/plugins/villeda-core/includes/notifications.php)).

## REST API

Namespace `/wp-json/villeda/v1` ([rest.php](app/public/wp-content/plugins/villeda-core/includes/rest.php)):

| Method | Route | Access |
|---|---|---|
| GET | `/stores`, `/slots`, `/products/search`, `/nonce` | Public |
| POST | `/appointments`, `/leads` | Public, nonce + honeypot + rate limit |
| POST | `/appointments/{id}/cancel`, `/appointments/{id}/reschedule` | Client, with the appointment's private token |
| GET / PATCH | `/staff/appointments`, `/staff/appointments/{id}` | Staff only, limited to their stores |

## Repository layout

```
app/public/wp-content/themes/villeda/        theme: theme.json, blocks/, templates/, parts/, inc/, assets/
app/public/wp-content/plugins/villeda-core/  plugin: post types, availability, REST, roles, notifications
design/                                      the design boards (*.dc.html), desktop and mobile, incl. DesignSystem
css/                                         the design's source CSS (BEM, .vl- prefix), split into per-block CSS
HANDOFF.md                                   the spec: business rules, page map, data model, roles, build order
bin/setup/                                   idempotent WP-CLI setup scripts (pages, stores, sample catalog)
bin/deploy/siteground.sh                     deploy to the demo server from a clean commit over SSH
tests/                                       shell checks (tests/checks/) and the headless visual harness (tests/visual/)
docs/superpowers/                            per-step implementation plans and verification reports
```

WordPress core, uploads and the database are not in the repository; only the theme and plugin are.

## How it was built

I used Claude Code as the implementation team and spent my own time on what makes AI agents reliable: the context they work from, the instructions they get, and the harness that checks their work. I followed the build order in [HANDOFF.md](HANDOFF.md), one step and one pull request at a time, in a plan → build → verify → review loop. I made the product and design decisions and reviewed every step before it merged.

**Context engineering: what the agents know.**
- [HANDOFF.md](HANDOFF.md) is the single spec: business rules, page map, data model, roles and build order.
- The design boards, source CSS and design tokens live in the repo ([`design/`](design/), [`css/`](css/)), so agents build from the source of truth instead of a description of it.
- [`CLAUDE.md`](CLAUDE.md) gives every session the project's fixed rules: no frameworks, vanilla JS per block, Spanish copy, prices in quetzales, what is sold online.
- Each step's report records the decisions I made, with dates, so the next session starts from them instead of reopening them.

**Prompt engineering: what the agents are asked to do.**
- Each step starts as a written plan in [`docs/superpowers/plans/`](docs/superpowers/plans/): goal, files, numbered tasks and acceptance criteria. Builder agents receive it as their brief.
- Scope rules (change only what the task needs, flag the rest, report every assumption) and a "verify before you claim" rule keep the output reviewable.

**Harness engineering: how their work is checked.**
- **Automated checks:** a step isn't done until [`tests/run.sh`](tests/run.sh) passes. Tasks add or extend checks, so the suite grows with the site.
- **Visual harness:** [`tests/visual/`](tests/visual/) pixel-diffs each block against its design board at three widths and runs accessibility (axe) and behavior checks. A self-test proves the harness catches a broken block.
- **Verify skill:** [`.claude/skills/verify-villeda/`](.claude/skills/verify-villeda/) tells any agent how to run all of the above.
- **Separate verifiers:** a different agent from the builder checks the acceptance criteria with its own evidence. The results, retries and open issues go in [`docs/superpowers/reports/`](docs/superpowers/reports/).

| PR | Step |
|---|---|
| [#1](https://github.com/BladimirLopez07/villeda-demo/pull/1) | Theme foundation: `theme.json`, fonts, CSS split per block, header and footer |
| [#2](https://github.com/BladimirLopez07/villeda-demo/pull/2) | Home blocks |
| [#3](https://github.com/BladimirLopez07/villeda-demo/pull/3) | WooCommerce pages |
| [#4](https://github.com/BladimirLopez07/villeda-demo/pull/4) | Booking, stores, Mis citas, staff portal |
| [#5](https://github.com/BladimirLopez07/villeda-demo/pull/5) | Remaining pages, global states, the SiteGround deploy |
| [#6](https://github.com/BladimirLopez07/villeda-demo/pull/6) | Layout corrections from the owner's review |
| [#7](https://github.com/BladimirLopez07/villeda-demo/pull/7) | Demo guard: blocks AI crawlers and scripted fetchers on the demo server |
| [#8](https://github.com/BladimirLopez07/villeda-demo/pull/8) | The guided assistant (chatbot) |

**Not done yet:** GA4 / dataLayer events, the GSAP and Lenis motion pass, a Lighthouse pass, and a more conversational (still non-AI) assistant, which is in design.

## Tests

- **`bash tests/run.sh`** runs the 13 checks in [`tests/checks/`](tests/checks/): canvas import, `theme.json` against the design system, fonts, a lossless CSS split, template parts, contrast, locale, WooCommerce settings and catalog, the Home page, the block editor, pages, and the plugin (REST, roles, availability, notifications, demo guard).
- **The visual harness** in [`tests/visual/`](tests/visual/) (Playwright, headless Chromium) compares each block with its design board at 1440, 834 and 390 px. `page.mjs` holds 280 page checks for layout and behavior.

The checks expect the local site described below. The harness needs Node 22 (`npm ci` in `tests/visual/`).

## Running it locally

The project runs on [Local](https://localwp.com/) as the site `villeda-demo` at `http://localhost:10003`. [`bin/wp`](bin/wp) wraps WP-CLI with Local's PHP and MySQL socket; on another setup, use your own `wp` with `--path=app/public`.

1. Install WordPress (site language `es_GT`, timezone `America/Guatemala`) and WooCommerce (WooCommerce has no `es_GT` pack: `bin/wp language plugin install woocommerce es_MX`). Copy in the theme and plugin, or clone this repo over the site folder.
2. Activate the theme and plugin: `bin/wp theme activate villeda`, `bin/wp plugin activate villeda-core`.
3. Run the setup scripts. Each one is idempotent and its header comment explains it:
   ```
   bin/wp eval-file bin/setup/woocommerce.php      # store settings + 6 sample watches
   bin/wp eval-file bin/setup/shop.php             # Spanish shop URLs, account settings
   bin/wp eval-file bin/setup/stores.php           # the 7 stores
   bin/wp eval-file bin/setup/pages.php            # booking, portal, stores and content pages
   bin/wp eval-file bin/setup/front-page.php       # the Home page
   bin/wp eval-file bin/setup/sample-showcase.php  # sample jewelry pieces (local only)
   ```

## Data note

Products, prices for most brands and the jewelry pieces are samples. Store names, addresses, phones and policies follow the design handoff, which took them from Villeda's current site; store hours, two addresses and some FAQ answers are placeholders (see HANDOFF.md §7).
