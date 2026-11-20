# Joyerías Villeda — Design → WordPress handoff

Canvas (visual source of truth, view-only link): https://claude.ai/artifact/RjMXdYJyFDeNp54BJKFQ1K
This folder holds everything the canvas is built from, so it can be implemented without access to the canvas.

---

## 1. Goal (read this first)

The new site is a **digital showroom that converts**, not a prettier catalog. Every page should end in one of three actions:

1. **Book a visit to try on a watch** (primary conversion). Watches from roughly Q15,000 to Q54,000 sell after the client tries them on.
2. **Buy online**: lower-ticket watches (Fossil, Guess, Skagen and others under about Q10,000) through the WooCommerce cart and checkout.
3. **WhatsApp with context**: every WhatsApp button sends a prefilled message (product, reference, price, store, answers from the bot), so sales staff receive qualified leads instead of a bare "hola".

Every booking and lead stores its **source** (product page, chatbot, Boda page, gift guide…), so the client can see "the site produced X visits and Y sales per store".

## 2. Confirmed business rules

- **Only watches have an online catalog** (about 800 products, today exported from Wix Stores).
- **Jewelry (gold, silver, diamonds) and wedding pieces have NO online inventory.** They are shown as an informational showcase. No prices, no cart. Each piece and each area has a "Me interesa / Consultar por WhatsApp" button with a prefilled message naming the piece or area.
  - Phase 2 (follow-up task): an online jewelry catalog that reuses the same product cards as the watches.
- **Booking:** the client picks **store → date → time → product (optional) → details**. The client does **not** pick an advisor; any available advisor at that store attends.
- **Staff roles:**
  - **Manager** sees all 7 stores.
  - **Advisor** sees only their own store(s).
  - New appointments arrive unassigned. An advisor taps "Tomar esta cita" to claim one.
- **Chatbot (guided, no AI):**
  - **Watches:** asks gender → brand → price range and shows matching cards. "Me interesa este" leads to try in store (choose a store), buy online, or WhatsApp, and the chosen watch goes into the message.
  - **Jewelry:** asks piece → material → budget, then hands off to WhatsApp with those answers.
  - **Wedding:** asks engagement ring / bands / both → when, then hands off to WhatsApp and asks for a private appointment.
  - **"Hablar con un asesor":** first asks the topic (watch, jewelry, wedding, service).
- **WhatsApp:** +502 5344-4405 (`https://wa.me/50253444405?text=...`).
- **Contact:** PBX (+502) 6671-9200 · info@joyeriasvilleda.com · Mon–Sun 10:00–20:00 (standard hours for now; editable per store).
- **Socials:** instagram.com/joyeriasvilleda · facebook.com/JoyeriaVilleda · tiktok.com/@joyeriasvilleda
- **Policies (from their current site):**
  - Shipping: free in Guatemala City (24–48 h). To other departments by Cargo Expreso or Guatex (48–72 h, usually Q40–Q60, paid at the carrier's rate).
  - Exchanges: within 30 days with invoice or gift receipt, unused, no sale items, refunds as store credit.
  - Payment: Visa link, bank transfer, cash deposit.
  - Watch service at any store.

### Stores (data for the Stores post type; open in Waze by mall name)
| Store | Address | PBX |
|---|---|---|
| Oakland Place | Diagonal 6 13-01, Zona 10 | 2336-5696 |
| Galerías La Pradera | Blvd. Los Próceres / 20 Calle 25-85, Zona 10 | 2385-4109 · 2367-3544 |
| C.C. Próceres | [16 Calle 2-00 — confirm], Zona 10 | 2332-8396 |
| C.C. Miraflores | 21 Avenida 4-32, Zona 11 | 2474-2671 · 2470-3407 |
| C.C. Peri Roosevelt | Calzada Roosevelt, Zona 7 [number to confirm] | 2464-9969 |
| C.C. Portales | Km 4.5 Carretera al Atlántico 3-20, Zona 17 | 2256-2860 · 2256-2800 |
| C.C. Pradera Concepción | Km 15.5 Carretera a El Salvador, Sta. Catarina Pinula | 6633-9512 · 6634-7205 |

## 3. What's in this folder

```
design/      One .dc.html per canvas board (the markup and copy are final; the <script data-dc-script> block is prototype logic)
css/         vl.css (tokens + base components) · vl-pages.css (section styles) — the real CSS to port
assets/img/  Logo (ivory/carbon PNG) and the placeholder watch/jewelry illustrations (SVG)
generator/   Python that generated the boards: product, store and chatbot data live here (common.py, chat.py, staff.py)
brief/       Original client brief
```

**About the `.dc.html` files:** they are canvas components, not WordPress templates. Use the HTML inside `<x-dc>…</x-dc>` as the markup reference.
- `{{holes}}`, `<sc-for>`, `<sc-if>` and `<dc-import>` are prototype templating. In WordPress they become PHP render callbacks, block attributes, `foreach` loops and template parts.
- The `class Component extends DCLogic` script shows the intended behavior (filters, booking steps, chatbot state machine, staff portal) and should be rewritten as vanilla JS modules.

### Board → page / URL map
| Board | WordPress |
|---|---|
| DesignSystem | `theme.json` presets (section 09 of that board has the full JSON) + style guide |
| Header / Footer | `parts/header.html`, `parts/footer.html` (template parts) |
| Main (+HomeMobile) | `/` front-page |
| Catalogo | `/relojes/` (WC product archive, `archive-product`) |
| Producto | `single-product` |
| Marca | `/marca/<marca>/` (`pa_marca` or `product_brand` taxonomy archive) |
| Joyeria | `/joyeria/` (+ `/joyeria/oro/`, `/plata/`, `/diamantes/` anchors or child pages) — showcase only |
| Boda | `/boda-y-compromiso/` |
| Regalos | `/regalos/` |
| Historia | `/nuestra-historia/` |
| Servicios | `/servicios/` |
| FAQ | `/preguntas-frecuentes/` + `/contacto/` |
| Tiendas | `/tiendas/` |
| Agendar | `/agendar-cita/` |
| Chatbot / ChatMobile | global widget |
| Carrito / Checkout / Cuenta | WC cart, checkout, my-account (+ "Mis citas" endpoint) |
| Staff / StaffTablet / StaffMobile | `/portal/` staff front-end (login required) |
| Estados | 404, empty search, skeletons, out of stock + notify me, cookies banner, demo bar |
| Inventario | component inventory: 41 blocks with BEM class, editable fields and script (`design/Inventario.dc.html`) |

**Mobile:** each `*Mobile` board imports the desktop page into a 390 px frame. Responsiveness is done with **container queries on `.vl-site`** (`@container site (max-width: 1080px | 640px)`); keep that approach.

## 4. Theme (frontend)

- **Theme:** WordPress block theme + WooCommerce. No CSS framework, no React, no complex build step.
- **Tokens:** `theme.json` presets copied from the DesignSystem board. `vl.css` already uses the same variable names (`--wp--preset--color--*`, `--wp--preset--font-family--*`, `--wp--preset--font-size--*`, `--wp--preset--spacing--*`, `--wp--custom--*`); delete its `:root` block once `theme.json` generates them.
- **Fonts:** Cormorant Garamond, Manrope and Jost, self-hosted (woff2), declared in `theme.json` `fontFace`.
- **Classes:** BEM with the `.vl-` prefix. One component = one custom block (`/blocks/<name>/block.json`, `render.php`, `style.css`, `view.js`), with editable content kept separate from layout.
- **JavaScript:** vanilla modules per block, initialized by `[data-vl-block="..."]`, so each block enqueues only its own script.
- **Motion:**
  - GSAP + ScrollTrigger and Lenis smooth scroll, with the CSS scroll-driven animations already in `vl.css` as the default.
  - Hero: line-by-line split text, slow zoom, and the watch's second hand and bezel turning.
  - Timeline: pinned horizontal scroll in production.
  - View Transitions API between pages.
  - Animate only transform and opacity, and respect `prefers-reduced-motion`.
- **Images:** fixed aspect ratios (1:1 product, 4:5 editorial, 16:9 banners) to match the WP image sizes and `srcset`.
- **Accessibility:** WCAG AA. `gold-deep` was adjusted to #8A6544 for contrast. Visible focus, 44 px touch targets, one `h1` per page.
- **WooCommerce markup:** product cards keep its structure (`li.product`, `.woocommerce-loop-product__title`, `.price`, add-to-cart, stock notices) so the theme styles it without rebuilding it.

## 5. Custom plugin `villeda-core` (backend)

Build one small custom plugin instead of adapting a generic booking plugin.

### Data model
- **Stores** (post type `vl_store`)
  - Fields: name, zone, address, phones, Waze query, lat/lng, opening hours per weekday, slot length (30 min), capacity per slot (number of advisors), active.
- **Appointments** (post type `vl_appointment`, private)
  - **Booking details:** store, date, time, interest (watches | jewelry | wedding | service), linked WC product (optional) or free-text reference.
  - **Client:** name, WhatsApp, email, notes.
  - **Tracking:**
    - `source` (product page | chatbot | Boda page | gift guide | booking form | WhatsApp), plus UTM parameters.
    - `status`: pending → confirmed → arrived → purchased | no-show | cancelled | rescheduled.
    - `assigned_advisor` (empty = any advisor), `order_id` when a sale is recorded, and timestamps.
- **Leads** (post type `vl_lead`)
  - One record per WhatsApp handoff, contact or wedding form, and "notify me when it arrives" request.
  - Fields: topic, answers (JSON), product, source page, status.
- **Product meta:**
  - `_vl_buy_online` (bool; default true when the price is under a configurable threshold, about Q10,000).
  - `_vl_store_availability` (store → in stock | ask | by order; phase 2 from inventory).
  - Specs as WC attributes: diameter, movement, case material, strap, water resistance. The specs block only renders when they are filled.

### Roles and permissions
- `vl_manager`: all stores, reports, settings.
- `vl_advisor`: only the stores assigned in user meta. Can view, take, confirm, mark arrived/sold/no-show and reschedule. Cannot see other stores.
- Admins keep everything.

### Availability
- Free slots = store hours − existing appointments, respecting the capacity per slot.
- Block holidays and closed days per store, and set a minimum notice (e.g. 2 h).

### REST API (`/wp-json/villeda/v1`)
| Method | Route | Purpose |
|---|---|---|
| GET | `/stores` | Store list |
| GET | `/slots?store=&date=` | Free slots |
| POST | `/appointments` | Public. Nonce + honeypot + rate limit |
| GET | `/staff/appointments?date=&store=&view=day\|week` | Staff only |
| PATCH | `/staff/appointments/{id}` | Status, assign, reschedule, `order_id` |
| GET | `/products/search?q=` | Search autocomplete + chatbot results |
| POST | `/leads` | Chatbot/WhatsApp handoffs, notify-me, forms |

### Notifications
- **Client:**
  - Confirmation email and WhatsApp link.
  - Reminder 24 h before, by cron (`wp_schedule_event`).
  - Reschedule and cancel links, also listed under My Account → "Mis citas".
- **Store:** email to the store's team when a new appointment arrives (phase 1).
- **Phase 2:** WhatsApp Cloud API for automatic confirmations and reminders.

### Staff portal (`/portal/`, design: the Staff boards)
- Login required, responsive for desktop, tablet and phone (some advisors only use their phone).
- **Day view:** appointments by hour with status colors.
- **Week view:** count per day and store.
- **Numbers at the top:** today's appointments, to confirm, arrived/no-show, sales, and visits that ended in a sale.
- **Appointment detail:** client, piece to prepare, source, notes.
  - "Tomar esta cita" (claim), a "Confirmar por WhatsApp" link with the message already written, and buttons for confirmed / arrived / sold / no-show / reschedule.
  - "Sold" can link a WC order.
- **Daily lists:** pieces to prepare today, and the WhatsApp leads inbox.

### Analytics
Send these GA4 / dataLayer events, each with the page, product and source:
- `book_visit_start`, `book_visit_complete`
- `whatsapp_click` (with topic)
- `add_to_cart`, `begin_checkout`, `purchase`
- `chatbot_step`, `chatbot_handoff`
- `notify_me`

## 6. Catalog data

- Import the products from Wix Stores' CSV export (the client provides it) into WooCommerce.
- **Clean up names:** "RELOJ RAYMOND WEIL 2239-PC5-00509" becomes brand + model + reference, with the reference as the SKU.
- **Attributes:**
  - Brand (`pa_marca`), gender, category, price.
  - Ready to add later: diameter, movement, material. The client provides specs in a template keyed by reference.
- **Real data already used in the design:** Raymond Weil and Versace references and prices taken from their site. The prices of other brands are placeholders.
- **Photos:** the client's catalog photos, or official brand photos. The SVG illustrations are placeholders only.

## 7. Still to confirm with the client

- Founding year and history milestones.
- Team photos.
- Official distributor status per brand.
- Installments.
- Warranty terms.
- Service times and prices.
- Engraving.
- Exact addresses for Próceres and Peri Roosevelt.
- Real hours per store.
- Gift wrapping.

## 8. Suggested build order

1. **Theme foundation:** `theme.json`, fonts, `vl.css` / `vl-pages.css` split per block, header and footer parts.
2. **Home** blocks.
3. **WooCommerce:**
   - Product import.
   - Catalog with filters and search.
   - Single product.
   - Cart, checkout and My Account restyled.
4. **`villeda-core`:**
   - Stores post type.
   - Appointments post type.
   - Slots API.
   - Booking flow page.
   - Notifications.
5. **Staff portal** and roles.
6. **Remaining pages:** Tiendas, Boda, Joyería showcase, Regalos, Historia, Marca, Servicios, FAQ / Contacto, global states.
7. **Chatbot widget** (guided state machine as in `generator/chat.py`, results from `/products/search`, leads to `/leads`).
8. **Motion pass**, analytics, accessibility and performance QA (Lighthouse, reduced-motion).

**Acceptance:**
- Each page matches its board at 1440, 834 and 390 px.
- Every WhatsApp button carries a prefilled message.
- Every booking and lead saves its source.
- An advisor only sees their own store.
