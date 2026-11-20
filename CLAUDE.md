# Joyerías Villeda — WordPress block theme + WooCommerce + custom plugin `villeda-core`

Read `HANDOFF.md` before writing code. It has the business rules, the board → page map, the data model, roles and build order.

- Design source: `design/*.dc.html` (markup inside `<x-dc>`; the `DCLogic` scripts show the intended behavior) and the canvas https://claude.ai/artifact/RjMXdYJyFDeNp54BJKFQ1K
- CSS to port: `css/vl.css`, `css/vl-pages.css` (BEM `.vl-`, variables already named like `theme.json` presets)
- No CSS frameworks, no React, no complex build. Vanilla JS per block, initialized by `data-vl-block`.
- Site copy in Spanish (Guatemala). Prices in quetzales (`Q 20,894.00`, tabular numbers).
- Only watches are sold online. Jewelry and wedding pieces = showcase + WhatsApp with a prefilled message.
- Clients don't choose an advisor. Managers see all stores; advisors only see theirs.
