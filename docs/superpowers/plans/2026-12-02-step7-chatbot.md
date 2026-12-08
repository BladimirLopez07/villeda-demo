# Step 7: chatbot — criteria

HANDOFF §2 (Chatbot, guided, no AI), §5 (`/products/search`, `/leads`, source `chatbot`, events `chatbot_step` / `chatbot_handoff`), §8 step 7. Boards: `design/Chatbot.dc.html` (8 states, every option and every WhatsApp message) and `design/ChatMobile.dc.html` (mobile). The Chatbot board has no behaviour script; its 8 screens are the spec.

**Run:** one task, built by one builder and checked by one Sonnet verifier. Then the final Opus verifier, because it creates leads, which are customer data. Mode: personal, branch `feat/step7-chatbot` (on `feat/demo-guard`).

**Pattern to follow:**
- the bubble and hint already exist in `blocks/dock-movil/` (`render.php`, `view.js`), with styles in `assets/css/blocks/chatbot.css` (ported from the board);
- product cards: `inc/product-card.php`;
- the catalog model and its `/villeda/v1/sugerencias` endpoint: `inc/catalog.php`;
- leads: `plugins/villeda-core/includes/rest.php`;
- how the forms post: `blocks/faq/view.js`;
- editable copy uses `vlLabel` fields (`assets/js/block-fields.js`).

Every criterion below names the command that proves it. "Proved" means that command ran and passed. Judged at 1920, 1440, 1024, 834, 600 and 390 wherever layout is involved, not only at 1440/834/390.

## Criteria
- **C1 · Widget (Chatbot states 1–2, ChatMobile):**
  - the bubble opens the assistant on every page; it no longer opens WhatsApp directly;
  - on desktop a floating panel as on the board, on phones (≤640) the ChatMobile layout;
  - `role="dialog"` with a label; focus moves into it; Esc and the close button close it, and focus returns to the bubble;
  - bot messages are announced (a polite live region); reduced motion is respected.
  - The hint "¿Buscas un reloj? Te ayudo a encontrarlo." keeps working and can be dismissed.

  Proof: `node tests/visual/page.mjs chatbot`.
- **C2 · Welcome:** the board's greeting and its 6 options, in its order: Busco un reloj, Joyería, Anillos de compromiso, Tiendas y horarios, Agendar visita, Hablar con un asesor. Proof: page.mjs chatbot.
- **C3 · Watches (states 3, 4, 6):**
  - questions: Hombre / Mujer / Es un regalo → brand (the brands that have published watches, plus "Sin preferencia") → the board's 4 price ranges;
  - up to 3 real watches (published, catalog-visible, category relojes) through the shared product data, each with "Me interesa este", "Ver ficha" (its product page) and "Verlo en tienda";
  - "Ver más opciones" shows the next ones, or the catalog with the same filters;
  - no exact match: the board's "No encontré exacto lo que buscas, pero estos están cerca:" with near matches (loosen the brand, then the price), "Avísame cuando llegue uno así" and "Hablar con un asesor".

  Proof: page.mjs chatbot, comparing with the products from WP-CLI.
- **C4 · Chosen watch (state 5):** "Me interesa el <Marca> <SKU>" → Probármelo en tienda / Comprarlo en línea / Preguntar por WhatsApp.
  - **Store:** only the stores where the watch is available (its `_vl_store_availability` map; no map = all). Then the board's text, an "Agendar" link to `/agendar-cita/?producto=<SKU>&tienda=<slug>`, and "Confirmar por WhatsApp" with exactly the board's message: "Hola, vengo del asistente del sitio. Me interesa el <Marca> <SKU> (Q <precio>). Quisiera probármelo en <tienda>."
  - **Buy online:** only when the watch is purchasable; it adds it to the cart and goes to `/carrito/`.

  Proof: page.mjs chatbot.
- **C5 · Joyería (state 7):** the board's 3 questions and options, then the message built exactly in the board's form, e.g. "Hola, vengo del asistente del sitio. Busco joyería: cadena o dije en oro, para regalo, presupuesto de Q2,500 a Q10,000." Proof: page.mjs chatbot, for every option path that changes the text.
- **C6 · Boda (state 8):** the 2 questions, then the board's message, e.g. "Hola, vengo del asistente del sitio. Busco anillo de compromiso, para los próximos 3 meses. Me gustaría una cita privada." Proof: page.mjs chatbot.
- **C7 · Other options:**
  - Tiendas y horarios: the 7 stores with "Abierto ahora" or "Cerrado" (same rule as `/tiendas/`) and a link to `/tiendas/`;
  - Agendar visita: `/agendar-cita/`;
  - Hablar con un asesor: asks the topic (reloj, joyería, boda, servicio), then WhatsApp naming it.

  Proof: page.mjs chatbot.
- **C8 · Typed messages ("Escribe tu mensaje"):** a keyword reader, no AI.
  - It picks out brand, gender, a price ("menos de Q8,000", "Q5,000 a Q15,000") and the words reloj, joyería, anillo, compromiso, argollas, tienda and cita, then answers like the guided flow (state 6 is the board's example).
  - Anything it can't read gets a short apology and the menu.
  - Typed text is sent to no server except as a lead's answers.

  Proof: page.mjs chatbot with the board's sentence.
- **C9 · Leads (HANDOFF §5):**
  - every WhatsApp handoff first posts a lead: topic `chatbot`, source `chatbot`, the answers, and the product if any. WhatsApp opens even if that post fails.
  - The leads API allows topic `chatbot` without a name or contact (they continue in WhatsApp). It is still nonce, honeypot and rate-limited, and answers are required.
  - Managers see these leads in `/portal/` as coming from the assistant.
  - Each step and each handoff also fires `villeda:chatbot` DOM events (`chatbot_step`, `chatbot_handoff`) for later analytics. No tracking is loaded (consent rules from step 6).

  Proof: `bash tests/checks/13-core.sh` for the API rule, page.mjs chatbot for the posts.
- **C10 · "Avísame cuando llegue uno así":** it asks for an email or WhatsApp in the chat, then posts a lead (topic `notify_search`, the search answers, the contact; the contact is required) with success and Spanish errors. Proof: 13-core and page.mjs chatbot.
- **C11 · Conversation memory:** the conversation survives moving to another page in the same tab (sessionStorage), and "Empezar de nuevo" clears it. Proof: page.mjs chatbot.
- **C12 · Quality:** axe clean, no overflow and no console errors in every state at 1440/834/390. The layout sweep (`node tests/visual/page.mjs layout`) still passes, with the panel open on at least one page. Proof: page.mjs chatbot and layout.
- **C13 · Editable copy:** the greeting, questions, options and message templates are block fields with Spanish labels, editable in the Site Editor. Proof: `node tests/visual/editor.mjs` (check 11).
- **C14 · No regressions:** `bash tests/run.sh` 01–13 pass once, in full, after the build.

## Owner steps
None expected on Local. Demo: `bin/deploy/siteground.sh code`, then `guard on` if needed (it purges the cache).

## Status (2026-12-08)
- [x] Task 1 verified (see the report; no independent re-check after the last two fixes). Report: `docs/superpowers/reports/2026-12-08-step7-chatbot.md`.
