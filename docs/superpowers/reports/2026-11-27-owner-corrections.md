# Owner corrections after step 3 — run report (2026-11-27)
Mode: personal. Normal-size run built by me. Criteria: your five corrections, listed in chat. Branch `feat/step3-woocommerce` (PR #3), commit `086aa6f`. Environment: Local only.

## Result
| # | Your correction | What changed | Evidence |
|---|---|---|---|
| 1 | `/relojes/`: the search results went under the next section | The page hero no longer clips its content when it holds the search box; the suggestions sit above the catalog | Check 12: the suggestions are on top. Verifier: hit-tested at 1440/834/390 |
| 2 | Home: the "Relojería · Oro · Diamantes · Boda" line didn't align with the content above | Its left padding is dropped; it starts at the title's and buttons' left edge | interact: 51/51/51 px at 1440, 33/33/33 at 834; check 08 passes (hero 0.06–0.10 %) |
| 3 | Product: "Reservar para ver en tienda" overflowed its button | The three CTAs stack in one column, full width | Check 12: equal widths, every label fits |
| 4 | Product: "Consultar" per store did nothing, and availability should start closed | "Disponibilidad por tienda" is closed by default. Each "Consultar" opens WhatsApp: "Hola, ¿tienen disponible el <marca> <ref> en <tienda>? Lo vi en el sitio web." It has a store-specific accessible name | Check 12: 7 links. Verifier: keyboard and labels |
| 5 | Product: a watch details section | A "Detalles del reloj" panel (closed): brand, reference, gender, category, and any specs. The board's separate "Especificaciones" section is gone, so specs aren't shown twice | Check 12, with a temporary product with specs |

Also: the browser's built-in "×" in the search field is hidden; the board has its own clear button.

**Your questions, answered:**
- The "Disponible" and "Compra en línea" chips next to the price are labels, not buttons.
- Jewelry isn't sold online (HANDOFF §2). Its showcase pages come in step 6.

## Final verification
An independent verifier passed all 6 items. Its gaps, quoted:
- "Page hero background ends where it did" was not compared with the pre-change code (no git stash allowed). I only checked that the hero box height and bottom are sane. The overflow change itself does not alter the box height.
- The built-in search clear button was verified from the screenshot (one ×). getComputedStyle on the pseudo-element reports "auto", so the computed style is not proof.
- Home 08 diff ran at 1440/834/390 as part of check 08. I did not separately review the home screenshots at 1440 and 834. Only the 390 home screenshot was read.

## Your decisions
- Specs move from the board's separate section into "Detalles del reloj", and the product CTAs stack in one column.
- Both changes depart from the boards, on your instruction. The rules are in `a11y.css` with TODOs to move them into the design CSS.

## Flags
- **#48 updated:** "Consultar" is now a WhatsApp link per store. Real per-store inventory still comes in step 4.
- **#49 resolved.**

## Auditor
Not needed. This was a clean run: no failed checks or retries. This project was audited on 2026-11-26.
