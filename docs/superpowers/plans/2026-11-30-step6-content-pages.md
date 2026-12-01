# Step 6: remaining pages — criteria

HANDOFF §8 step 6. Owner: "build away and test after a whole page is completed", so there's no step-by-step plan. Each page is built from its board, then checked once it's complete.

**Run size:** 8 pages, so this is a big run. It is built in 3 batches; one builder builds each batch, one page after another, and one verifier checks each batch. A final Opus verifier checks everything, because the forms collect customer data. Mode: personal, branch `feat/step6-content-pages`.

**Pattern to follow:** the `/tiendas/` page (commit `2172aa6`).
- Each page is a dynamic block `villeda/<name>` (`block.json` with Spanish `vlLabel` fields, `render.php`, `view.js` initialized by `data-vl-block`) and a template `templates/page-<slug>.html`.
- The page is created by `bin/setup/pages.php` (idempotent).
- CSS goes in the block's stylesheet, ported from the board's `<style>` and inline rules.
- Checks: an entry in `tests/visual/page.mjs`, with screenshots next to the board at 1440/834/390, axe, overflow, console errors and behaviour assertions.

## Criteria for every page (P*)
- **P1:** the URL answers 200 with one `<h1>`. The `<title>` and copy are the board's Spanish text. Bracketed placeholders like `[por confirmar]` stay as on the board (HANDOFF §7).
- **P2:** layout matches the board at 1440, 834 and 390 (screenshots side by side in check 12). The responsive rules are container queries on `.vl-site`.
- **P3:** axe clean, no horizontal overflow, no console errors at all 3 widths. Every view and state of the page is swept, not only the default one: accordion open, tabs, form errors, success.
- **P4:** every WhatsApp link's `text=` equals the board's message exactly, or its DCLogic message with the real values filled in.
- **P5:** every internal link goes to a page that exists, or is listed as a flag.
- **P6:** the board's copy is editable in the editor through the block's fields, like the existing blocks.
- **P7:** check 12 has behaviour assertions for each interaction: tabs, accordion, filters, forms.

## Tasks
### Batch A: showcase pages
1. **`/joyeria/` (Joyeria board):**
   - Oro, Plata and Diamantes areas, each with its WhatsApp message;
   - `/joyeria/oro/`, `/joyeria/plata/` and `/joyeria/diamantes/` open the page at that area: the header already links them; child pages or a redirect to an anchor both work, and the link mustn't 404;
   - "Algunas de nuestras piezas" uses the real showcase pieces (category `joyeria` and its children, "search only" visibility, no price) with "Me interesa" WhatsApp per piece. The sample pieces on Local count.
   - The "¿No ves lo que buscas?" and "Míralas y pruébatelas en persona" CTAs.
2. **`/boda-y-compromiso/` (Boda board):**
   - the sections and WhatsApp messages as on the board, with wedding pieces from category `boda-y-compromiso`;
   - the board's private-appointment form posts to the existing booking API or leads API (`villeda/v1`), whichever the board's DCLogic matches; a link to `/agendar-cita/` with the interest preset is fine if the form is only a summary;
   - a success state and Spanish errors.
3. **`/regalos/` (Regalos board):**
   - the "¿Para quién es?" guide builds the WhatsApp message with the client's answers (the board's `Es para: ___ · Presupuesto …` pattern);
   - "Relojes para regalar" uses real watches through the shared product cards (`inc/product-card.php`).

### Batch B: brand and service pages
4. **`/nuestra-historia/` (Historia board).**
5. **`/servicios/` (Servicios board):** services, steps, prices "[por confirmar]" as on the board, and the WhatsApp message. Checks 05 and 07 use `/servicios/` as their 404 probe; move it to a URL that never exists.
6. **`/preguntas-frecuentes/` and `/contacto/` (FAQ board):**
   - the FAQ accordion uses the policies from HANDOFF §2 where the board has them;
   - the contact form posts to `POST /wp-json/villeda/v1/leads` (nonce, honeypot, rate limit as the plugin already does) and shows success and Spanish errors;
   - the lead reaches the leads inbox in `/portal/` for managers;
   - `/contacto/` is the FAQ page's contact section, or its own page from the same block.

### Batch C: brand archive and global states
7. **`/marca/<marca>/` (Marca board):** a template for the `pa_marca` term archive (all 10 brands linked from the header work), with the brand hero, "Encuentra tu <Marca>" filters or links, the brand's watches (shared product cards), and the brand's stores and WhatsApp. A brand with no watches shows an empty state.
8. **Global states (Estados board):**
   - a 404 template;
   - the catalog's empty search, compared with the board and with WhatsApp "busqué <q>…";
   - loading skeletons where the board shows them;
   - out of stock + "Avísame": the product page form posts a lead (topic stock, product_id) with success and errors;
   - a cookie banner that appears once and remembers the choice (localStorage), with no tracking loaded before it is accepted, if any exists;
   - the board's demo bar is not built (design-review only).

## Owner steps
None expected on Local. For staging and production: re-run `wp eval-file bin/setup/pages.php` and `wp rewrite flush`.

## Status (2026-12-01)
- [x] Tasks 1–8 verified (batch verifiers + final Opus attempt 2). Report: `docs/superpowers/reports/2026-12-01-step6-content-pages.md`.
