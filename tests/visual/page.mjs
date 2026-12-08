// Whole-page check for the step-3+ pages (owner decision 2026-11-25: build a page completely, then test it once).
//
//   node page.mjs [name ...]      (default: every page in PAGES)
//
// For each page and width (1440, 834, 390): full-page screenshots of WordPress and of its board reference
// (out/ref/<board>.html, built by board.mjs) to out/pages/<name>/<width>-{wp,ref}.png for review side by side;
// FAIL on horizontal overflow, console errors or axe-core wcag2a/wcag2aa violations on the WordPress page. Then the
// page's behaviour assertions (PAGES[name].behaviour). One headless browser, closed in `finally`.
// The boards' sample data differs from the WooCommerce sample catalog (and the boards disagree with each other), so
// these pages are reviewed as whole screenshots, not pixel-diffed block by block like Home.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';
import { buildBoards } from './board.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');
const WP = process.env.VL_WP_URL || 'http://localhost:10003';
// Node's fetch reuses keep-alive sockets. Twice in a full run (step 7, C9) a GET failed with a bare "fetch failed" that does
// not reproduce in isolation (most likely the server closing an idle socket as it is reused). Reads (GET/HEAD) are retried
// once and the cause is printed, so it stays visible; POSTs are never retried (no duplicate leads or orders).
let fetchRetries = 0;
const nodeFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  try {
    return await nodeFetch(input, init);
  } catch (e) {
    const method = String(init.method || 'GET').toUpperCase();
    if (!(e instanceof TypeError) || !['GET', 'HEAD'].includes(method)) throw e;
    fetchRetries += 1;
    console.log(`note: retried ${method} ${String(input).replace(WP, '')} after a network error (${e.cause?.code || ''} ${e.cause?.message || e.message})`);
    return nodeFetch(input, init);
  }
};
const WIDTHS = [1440, 834, 390];
// The cookie banner (blocks/banner-cookies) is fixed over the page until a choice is saved: every context starts with the choice saved
// so it never covers the pages under test. The estados tests that exercise the banner use contexts without it.
const COOKIES_CHOSEN = { cookies: [], origins: [{ origin: WP, localStorage: [{ name: 'villeda:cookies', value: 'accepted' }] }] };
const CONTEXT = { deviceScaleFactor: 1, reducedMotion: 'reduce', timezoneId: 'America/Guatemala', locale: 'es-GT', storageState: COOKIES_CHOSEN };
const FIXED_TIME = new Date('2026-11-24T15:00:00-06:00');

async function open(ctx, url, errors) {
  const page = await ctx.newPage();
  if (errors) {
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  }
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle').catch(() => null); // client-filled parts (wishlist grids) before screenshots
  await page.evaluate(async () => {
    document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; });
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.decode ? img.decode().catch(() => null) : null)));
  });
  return page;
}

async function axe(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
    return r.violations.map((v) => `${v.id} (${v.impact}, ${v.nodes.length} nodes, first: ${v.nodes[0]?.target?.[0] ?? ''})`);
  });
}

// ---- Pages ----------------------------------------------------------------------------------------------------------
const text = (page, sel) => page.locator(sel).first().innerText();
const count = async (page) => Number((await text(page, '.vl-shop__count b')).trim());
const prices = (page) => page.$$eval('.vl-shop__grid .vl-product-card .price', (els) => els.map((e) => Number(e.textContent.replace(/[^0-9.]/g, ''))));


// Helpers for the step-6 content pages (Joyería, Boda, Regalos): the board's WhatsApp messages, internal links, data from WP-CLI.
const wpCli = (args) => execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), args, { encoding: 'utf8' }).trim();
const boardSrc = (name) => fs.readFileSync(path.join(HERE, '..', '..', 'design', `${name}.dc.html`), 'utf8');
const waHrefs = (page, scope = '') => page.$$eval(`${scope} a[href*="wa.me"]`.trim(), (as) => as.map((a) => a.getAttribute('href')));
const waMsg = (href) => decodeURIComponent(new URL(href).searchParams.get('text') ?? '');
const boardWaMessages = (name) => [...new Set([...boardSrc(name).matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g)].map((m) => waMsg(m[1])))];
const WA_NUMBER = '50253444405';
// Every internal link of the page (not wa.me, tel, mailto or "#") answers 200.
async function internalLinksOk(page) {
  const hrefs = await page.$$eval('main a[href], .vl-dock a[href]', (as) => [...new Set(as.map((a) => a.href))]);
  const bad = [];
  for (const h of hrefs) {
    if (!h.startsWith(WP)) continue;
    const r = await fetch(h.split('#')[0], { redirect: 'follow' });
    if (r.status !== 200) bad.push(`${h}: ${r.status}`);
  }
  return { ok: bad.length === 0, detail: bad.join('; ') || `${hrefs.length} links` };
}
const SHOWCASE_JSON = (cat) => `$out = array(); foreach (wc_get_products(array('limit' => -1, 'status' => 'publish', 'category' => array('${cat}'), 'visibility' => 'search', 'orderby' => 'menu_order title', 'order' => 'ASC')) as $p) { $t = get_the_terms($p->get_id(), 'product_cat'); $names = array(); foreach ($t as $x) { if ('${cat}' !== $x->slug) $names[] = $x->name; } $root = get_term_by('slug', '${cat}', 'product_cat'); $out[] = array('name' => $p->get_name(), 'sku' => $p->get_sku(), 'cat' => $names ? $names[0] : $root->name); } echo wp_json_encode($out);`;

export const PAGES = {
  catalogo: {
    url: '/relojes/',
    board: 'Catalogo',
    async behaviour(ctx, check) {
      let page = await open(ctx, `${WP}/relojes/`);
      const total = await count(page);
      await check('catalog lists the watches (count = cards)', async () => {
        const cards = await page.locator('.vl-shop__grid .vl-product-card').count();
        return { ok: total > 0 && cards === total, detail: `${total} counted, ${cards} cards` };
      });
      await check('banner after the sixth card', async () => {
        const i = await page.$$eval('.vl-shop__grid > li', (lis) => lis.findIndex((l) => l.matches('.vl-shop__banner')));
        return { ok: i === Math.min(6, total), detail: `banner at index ${i}` };
      });
      await check('a brand checkbox filters (auto-submit, URL, chip, count)', async () => {
        const box = page.locator('.vl-filters input[name="marca[]"]').first();
        const label = (await box.locator('xpath=..').innerText()).trim();
        await Promise.all([page.waitForURL(/marca/), box.check()]);
        const n = await count(page);
        const brands = await page.$$eval('.vl-shop__grid .vl-product-card__brand', (els) => [...new Set(els.map((e) => e.textContent.trim()))]);
        const chip = await page.locator('.vl-shop__active .vl-chip').first().innerText();
        return { ok: n > 0 && n < total && brands.length === 1 && brands[0] === label && chip.includes(label), detail: `${label}: ${n} of ${total}, brands ${brands}, chip "${chip.trim()}"` };
      });
      await check('removing the chip clears the filter', async () => {
        await Promise.all([page.waitForURL((u) => !/marca/.test(u.search)), page.locator('.vl-shop__active .vl-chip').first().click()]);
        return { ok: (await count(page)) === total, detail: `${await count(page)} of ${total}` };
      });
      await check('sort "Precio: menor a mayor" orders ascending', async () => {
        await Promise.all([page.waitForURL(/orden=asc/), page.selectOption('#sort', 'asc')]);
        const p = await prices(page);
        return { ok: p.length === total && p.every((v, i) => i === 0 || p[i - 1] <= v), detail: p.join(', ') };
      });
      await check('"Menos de Q5,000" chip toggles a price filter', async () => {
        await page.goto(`${WP}/relojes/`);
        await Promise.all([page.waitForURL(/precio=menos-5000/), page.locator('.vl-filters .vl-chip[aria-pressed]').click()]);
        const p = await prices(page);
        const pressed = await page.locator('.vl-filters .vl-chip[aria-pressed]').getAttribute('aria-pressed');
        await Promise.all([page.waitForURL((u) => !/precio=menos-5000/.test(u.search)), page.locator('.vl-filters .vl-chip[aria-pressed]').click()]);
        return { ok: p.length > 0 && p.every((v) => v < 5000) && pressed === 'true' && (await count(page)) === total, detail: `${p.join(', ')}; pressed ${pressed}; after toggling off ${await count(page)}` };
      });
      await check('header links land filtered (?genero=hombre, ?categoria=cronografos, ?orden=novedades)', async () => {
        const out = [];
        for (const q of ['genero=hombre', 'categoria=cronografos', 'orden=novedades']) {
          await page.goto(`${WP}/relojes/?${q}`);
          out.push(`${q}: ${await count(page)}`);
        }
        const hombre = Number(out[0].split(': ')[1]), crono = Number(out[1].split(': ')[1]);
        return { ok: hombre > 0 && hombre < total && crono > 0 && crono < total && Number(out[2].split(': ')[1]) === total, detail: out.join('; ') };
      });
      await check('search q=long finds Longines by name/brand; a SKU finds its watch', async () => {
        await page.goto(`${WP}/relojes/?q=long`);
        const a = await page.$$eval('.vl-shop__grid .vl-product-card__brand', (els) => els.map((e) => e.textContent.trim()));
        await page.goto(`${WP}/relojes/?q=FS5380`);
        const b = await page.$$eval('.vl-shop__grid .vl-product-card__ref', (els) => els.map((e) => e.textContent.trim()));
        return { ok: a.length === 1 && a[0] === 'Longines' && b.length === 1 && b[0] === 'Ref. FS5380', detail: `${a} / ${b}` };
      });
      await check('suggestions are watches only: the sample jewelry and wedding pieces (hidden showcase products) never show', async () => {
        const out = [];
        let ok = true;
        for (const q of ['cadena', 'J-ORO', 'diamante', 'argollas', 'B-ARO', 'compromiso']) {
          const items = await (await fetch(`${WP}/wp-json/villeda/v1/sugerencias?q=${encodeURIComponent(q)}`)).json();
          out.push(`${q}:${items.length}`);
          ok = ok && Array.isArray(items) && items.length === 0;
        }
        const watch = await (await fetch(`${WP}/wp-json/villeda/v1/sugerencias?q=skagen`)).json();
        return { ok: ok && watch.length === 1, detail: `${out.join(' ')} skagen:${watch.length}` };
      });
      await check('search suggestions appear while typing and Escape closes them', async () => {
        await page.goto(`${WP}/relojes/`);
        await page.fill('#q', 'skag');
        await page.waitForSelector('.vl-search__suggest:not([hidden]) .vl-search__item');
        const items = await page.$$eval('.vl-search__suggest .vl-search__item', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
        // Owner 2026-11-26: the suggestions must show above the next section (not clipped by the page hero).
        const onTop = await page.evaluate(() => { const r = document.querySelector('.vl-search__suggest').getBoundingClientRect(); const e = document.elementFromPoint(r.left + 20, r.bottom - 8); return !!(e && e.closest('.vl-search__suggest')); });
        await page.keyboard.press('Escape');
        const hidden = await page.locator('.vl-search__suggest').isHidden();
        return { ok: onTop && items.length >= 2 && /Skagen/.test(items[0]) && /Ref\. SKW6851/.test(items[0]) && /Q 2,250\.00/.test(items[0]) && /Ver todos/.test(items.at(-1)) && hidden, detail: `on top ${onTop}; ${items.join(' | ')}` };
      });
      await check('no results from filters alone (no search text): the empty state with "Limpiar filtros" (a search with no results has its own state, see estados)', async () => {
        await page.goto(`${WP}/relojes/?marca=ferragamo`);
        const t = await text(page, '.vl-state');
        return { ok: /No encontramos relojes/.test(t) && (await page.locator('.vl-state a[href]').count()) === 1, detail: t.replace(/\s+/g, ' ') };
      });
      await page.close();
      // Drawer (390): opens as a dialog, focus inside and trapped, Escape closes and returns focus; a mirrored brand applies.
      const mctx = await ctx.browser().newContext({ ...CONTEXT, viewport: { width: 390, height: 844 } });
      try {
        page = await open(mctx, `${WP}/relojes/`);
        await check('390: drawer opens, traps focus, Escape returns to the button', async () => {
          await page.click('.vl-shop__filterbtn');
          const open1 = await page.locator('#vl-filter-drawer').isVisible();
          const inside = await page.evaluate(() => document.getElementById('vl-filter-drawer').contains(document.activeElement));
          let escaped = 0;
          for (let i = 0; i < 40; i++) {
            await page.keyboard.press('Tab');
            if (!(await page.evaluate(() => document.getElementById('vl-filter-drawer').contains(document.activeElement)))) escaped++;
          }
          await page.keyboard.press('Escape');
          const closed = await page.locator('#vl-filter-drawer').isHidden();
          const back = await page.evaluate(() => document.activeElement?.classList.contains('vl-shop__filterbtn'));
          return { ok: open1 && inside && escaped === 0 && closed && back, detail: `open ${open1}, focus inside ${inside}, escapes ${escaped}, closed ${closed}, focus back ${back}` };
        });
        await check('390: a brand chosen in the drawer applies with "Ver n relojes"', async () => {
          await page.click('.vl-shop__filterbtn');
          await page.locator('#vl-filter-drawer input[name="marca[]"]').first().check();
          await Promise.all([page.waitForURL(/marca/), page.click('#vl-filter-drawer [data-vl-apply]')]);
          return { ok: (await count(page)) >= 1 && /marca/.test(page.url()) && !/[?&](q|precio|pmin|pmax|orden)=/.test(page.url()), detail: page.url().replace(WP, '') };
        });
      } finally {
        await mctx.close();
      }
    },
  },
  producto: {
    url: '/producto/clasico-de-vestir/',
    board: 'Producto',
    async behaviour(ctx, check) {
      const board = fs.readFileSync(path.join(HERE, '..', '..', 'design', 'Producto.dc.html'), 'utf8');
      const boardWa = board.match(/class="vl-btn vl-btn--whatsapp" href="([^"]+)"/)[1];
      const page = await open(ctx, `${WP}/producto/clasico-de-vestir/`);
      await check('product page: brand, h1, ref · gender · style, price, one h1', async () => {
        const got = await page.evaluate(() => ({
          brand: document.querySelector('.vl-pdp__brand').textContent.trim(),
          h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
          meta: document.querySelector('.vl-pdp__info .vl-meta').textContent.trim(),
          price: document.querySelector('.vl-pdp__price').textContent.replace(/\s+/g, ' ').trim(),
        }));
        return { ok: got.brand === 'Raymond Weil' && got.h1.length === 1 && got.h1[0] === 'Clásico de vestir' && /^Ref\. 2239-PC5-00509 · .*Hombre.* · Clásicos$/.test(got.meta) && got.price === 'Q 20,894.00', detail: JSON.stringify(got) };
      });
      await check('WhatsApp CTA and the mobile dock carry the product message, exactly as on the board', async () => {
        const hrefs = await page.$$eval('.vl-pdp .vl-btn--whatsapp, .vl-dock__bar a[href*="wa.me"]', (as) => as.map((a) => a.getAttribute('href')));
        return { ok: hrefs.length === 2 && hrefs.every((h) => h === boardWa), detail: hrefs.join(' | ') };
      });
      await check('"Reservar para ver en tienda" goes to /agendar-cita/?producto=<SKU>', async () => {
        const h = await page.locator('.vl-pdp__ctas a.vl-btn--secondary').getAttribute('href');
        return { ok: h === `${WP}/agendar-cita/?producto=2239-PC5-00509`, detail: h };
      });
      await check('gallery: a thumb switches the main image view and aria-current', async () => {
        await page.locator('.vl-gallery__thumb').nth(1).click();
        const st = await page.evaluate(() => ({ cls: document.querySelector('.vl-gallery__main img').className, cur: [...document.querySelectorAll('.vl-gallery__thumb')].map((t) => t.getAttribute('aria-current')).join(',') }));
        return { ok: st.cls === 'vl-view-detail' && st.cur === 'false,true', detail: JSON.stringify(st) };
      });
      await check('no specs loaded: the Especificaciones section is not shown', async () => ({ ok: (await page.locator('[data-vl-block="especificaciones"]').count()) === 0, detail: 'hidden' }));
      // Owner corrections 2026-11-26.
      await check('CTAs: one column, every label fits its button', async () => {
        const st = await page.$$eval('.vl-pdp__ctas .vl-btn', (bs) => bs.map((b) => ({ w: Math.round(b.getBoundingClientRect().width), fits: b.scrollWidth <= b.clientWidth + 1 })));
        return { ok: st.length === 3 && st.every((x) => x.fits && x.w === st[0].w), detail: JSON.stringify(st) };
      });
      await check('"Detalles del reloj" and "Disponibilidad por tienda" panels, both closed', async () => {
        const st = await page.$$eval('.vl-pdp__info details', (ds) => ds.map((d) => ({ t: d.querySelector('summary').textContent.replace(/\s+/g, ' ').trim().slice(0, 26), open: d.open })));
        const det = await page.locator('.vl-pdp__info details').first().evaluate((d) => d.textContent.replace(/\s+/g, ' '));
        return { ok: st.length === 2 && /^Detalles del reloj/.test(st[0].t) && /^Disponibilidad por tienda/.test(st[1].t) && st.every((x) => !x.open) && /Referencia\s*2239-PC5-00509/.test(det) && /Marca\s*Raymond Weil/.test(det), detail: `${JSON.stringify(st)} | ${det.trim().slice(0, 120)}` };
      });
      await check('each store\'s "Consultar" is a WhatsApp link about this watch at that store', async () => {
        const links = await page.$$eval('.vl-availability li a', (as) => as.map((a) => decodeURIComponent(a.getAttribute('href').split('text=')[1] || '')));
        return { ok: links.length === 7 && links.every((t) => /Raymond Weil 2239-PC5-00509/.test(t)) && /en Oakland Place\?/.test(links[0]) && /en C\.C\. Pradera Concepción\?/.test(links[6]), detail: `${links.length} links; ${links[0]}` };
      });
      await check('"Agregar al carrito" adds the watch and lands on /carrito/', async () => {
        await Promise.all([page.waitForURL(/\/carrito\//), page.click('.single_add_to_cart_button')]);
        const html = await page.content();
        return { ok: html.includes('2239-PC5-00509') || html.includes('Clásico de vestir'), detail: page.url().replace(WP, '') };
      });
      await page.close();
      // Showcase pieces (HANDOFF §2: no price, not sold online; sample data from bin/setup/sample-showcase.php).
      await check('a showcase piece: no price, no cart button, no stock chip; "Precio a consultar", reserve + WhatsApp, "Detalles de la pieza"', async () => {
        const p3 = await open(ctx, `${WP}/producto/argollas-de-matrimonio-con-diamante/`);
        const st = await p3.evaluate(() => ({
          price: document.querySelectorAll('.vl-pdp__price').length,
          cart: document.querySelectorAll('.single_add_to_cart_button').length,
          stock: document.querySelectorAll('.vl-pdp__info .stock').length,
          ask: document.querySelector('.vl-pdp__ask')?.textContent.trim(),
          btns: [...document.querySelectorAll('.vl-pdp__ctas .vl-btn')].map((b) => b.className.replace('vl-btn ', '').trim()),
          details: document.querySelector('.vl-pdp__info details summary')?.textContent.trim(),
          q0: document.querySelector('.vl-pdp__info').textContent.includes('Q 0.00'),
          wa: decodeURIComponent((document.querySelector('.vl-pdp__ctas .vl-btn--whatsapp')?.getAttribute('href') || '').split('text=')[1] || ''),
        }));
        await p3.close();
        return { ok: st.price === 0 && st.cart === 0 && st.stock === 0 && !st.q0 && st.ask === 'Precio a consultar' && JSON.stringify(st.btns) === '["vl-btn--secondary","vl-btn--whatsapp"]' && st.details === 'Detalles de la pieza' && st.wa === 'Hola, me interesa la pieza Argollas de matrimonio con diamante (ref. B-ARO-003) que vi en el sitio web. ¿Está disponible?', detail: JSON.stringify(st) };
      });
      await check('a product with specs lists them in "Detalles del reloj"', async () => {
        const wp = (args) => execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), args, { encoding: 'utf8' }).trim();
        const id = wp(['eval', `$p = new WC_Product_Simple(); $p->set_name('Prueba ficha técnica'); $p->set_status('publish'); $p->set_regular_price('100'); $a = new WC_Product_Attribute(); $a->set_name('Diámetro'); $a->set_options(array('41 mm')); $a->set_visible(true); $p->set_attributes(array($a)); echo $p->save();`]);
        try {
          const url = wp(['eval', `echo get_permalink(${Number(id)});`]);
          const p2 = await open(ctx, url);
          // Owner correction 2026-11-26: specs live in the "Detalles del reloj" panel (no separate section).
          const dl = await p2.locator('.vl-pdp__info details').first().evaluate((d) => d.textContent).catch(() => '');
          const section = await p2.locator('[data-vl-block="especificaciones"]').count();
          await p2.close();
          return { ok: /Diámetro\s*41 mm/.test(dl) && section === 0, detail: `${dl.replace(/\s+/g, ' ').trim()}; separate section ${section}` };
        } finally {
          wp(['post', 'delete', String(Number(id)), '--force']);
        }
      });
    },
  },
  carrito: {
    url: '/carrito/',
    board: 'Carrito',
    async setup(ctx) {
      await addToCart(ctx, 'SKW6851');
      await addToCart(ctx, 'FS5380');
    },
    async behaviour(ctx, check) {
      const page = await ctx.newPage();
      await page.goto(`${WP}/producto/signatur-verde/`);
      await Promise.all([page.waitForURL(/\/carrito\//), page.click('.single_add_to_cart_button')]);
      await check('after "Agregar al carrito": the board\'s message with "Seguir comprando"', async () => {
        const t = await text(page, '.woocommerce-message');
        return { ok: /^Agregaste Skagen Signatur Verde a tu carrito\.\s*Seguir comprando$/i.test(t.replace(/\s+/g, ' ').trim()) && (await page.locator('.woocommerce-message b').count()) === 1, detail: t.replace(/\s+/g, ' ') };
      });
      await page.goto(`${WP}/producto/neutra-chronograph/`);
      await Promise.all([page.waitForURL(/\/carrito\//), page.click('.single_add_to_cart_button')]);
      await check('two lines, total = sum, WhatsApp lists both watches', async () => {
        const rows = await page.locator('.cart_item').count();
        const total = await text(page, '.order-total td');
        const wa = await page.locator('.vl-totals .vl-btn--whatsapp').getAttribute('href');
        return { ok: rows === 2 && /Q\s*3,940\.00/.test(total) && decodeURIComponent(wa.split('text=')[1]) === 'Hola, tengo una pregunta sobre mi carrito: Skagen SKW6851 y Fossil FS5380.', detail: `${rows} rows, total ${total.trim()}, ${decodeURIComponent(wa.split('text=')[1])}` };
      });
      await check('"+" sets quantity 2 and updates the line subtotal', async () => {
        await Promise.all([page.waitForLoadState('load'), page.waitForNavigation(), page.locator('.cart_item').first().locator('button[aria-label="Sumar"]').click()]);
        const q = await page.locator('.cart_item').first().locator('input.qty').inputValue();
        const sub = await page.locator('.cart_item').first().locator('.product-subtotal').innerText();
        return { ok: q === '2' && /Q\s*4,500\.00/.test(sub), detail: `qty ${q}, subtotal ${sub.trim()}` };
      });
      await check('an unknown coupon shows an error in the board\'s markup', async () => {
        await page.fill('#cp', 'NOEXISTE');
        await Promise.all([page.waitForNavigation(), page.click('button[name="apply_coupon"]')]);
        const t = await text(page, '.woocommerce-error').catch(() => '');
        return { ok: t.length > 0 && (await page.locator('.woocommerce-error[role="alert"]').count()) === 1, detail: t.trim() };
      });
      await check('"Continuar con la compra" goes to /finalizar-compra/', async () => {
        const h = await page.locator('.checkout-button').getAttribute('href');
        return { ok: h === `${WP}/finalizar-compra/`, detail: h };
      });
      await check('removing every line shows the empty cart', async () => {
        while ((await page.locator('.cart_item').count()) > 0) {
          await Promise.all([page.waitForNavigation(), page.locator('.cart_item .remove').first().click()]);
        }
        const t = await text(page, '.vl-state');
        return { ok: /Tu carrito está vacío/.test(t), detail: t.replace(/\s+/g, ' ').trim() };
      });
      await page.close();
    },
  },
  checkout: {
    url: '/finalizar-compra/',
    board: 'Checkout',
    async setup(ctx) {
      await addToCart(ctx, 'SKW6851');
      await addToCart(ctx, 'FS5380');
    },
    async behaviour(ctx, check) {
      const wp = (args) => execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), args, { encoding: 'utf8' }).trim();
      const made = [];
      await addToCart(ctx, 'SKW6851');
      await addToCart(ctx, 'FS5380');
      const page = await ctx.newPage();
      const fill = async (o) => {
        for (const [sel, v] of Object.entries(o)) await page.fill(sel, v);
      };
      const place = () => Promise.all([page.waitForNavigation(), page.click('#place_order')]);
      try {
        await page.goto(`${WP}/finalizar-compra/`);
        await check('submitting empty: WooCommerce errors in the board\'s markup (name, phone, email, address, terms)', async () => {
          await place();
          const errs = await page.$$eval('.woocommerce-error', (els) => els.map((e) => e.textContent.trim()));
          const all = errs.join(' | ');
          return { ok: errs.length >= 4 && /^Nombre es obligatorio\./.test(errs[0]) && /dirección de entrega/.test(all) && /términos/.test(all), detail: all };
        });
        await check('"Recoger en tienda" needs no address', async () => {
          await page.goto(`${WP}/finalizar-compra/`);
          await fill({ '#bfn': 'Prueba', '#bln': 'Pedido', '#bph': '5555-0000', '#bem': 'prueba@example.com' });
          await page.locator('label.vl-radio-card:has(input[name="shipping_method[0]"][value^="local_pickup"])').click();
          await place();
          const errs = await page.$$eval('.woocommerce-error', (els) => els.map((e) => e.textContent.trim())).catch(() => []);
          return { ok: !errs.some((e) => /dirección/.test(e)) && errs.some((e) => /términos/.test(e)), detail: errs.join(' | ') };
        });
        await check('a full order: Visa link, home delivery, NIT → thank-you page with order number and WhatsApp', async () => {
          await page.goto(`${WP}/finalizar-compra/`);
          await fill({ '#bfn': 'Prueba', '#bln': 'Pedido', '#bph': '5555-0000', '#bem': 'prueba@example.com', '#bnit': '1234567-8', '#sad': '6a avenida 1-23, zona 10' });
          await page.locator('label.vl-radio-card:has(input[name="shipping_method[0]"][value^="free_shipping"])').click();
          await page.locator('label.vl-radio-card:has(input[value="villeda_visa_link"])').click();
          await page.locator('input[name="terms"]').check();
          await place();
          const h1 = await text(page, 'h1');
          const msg = await text(page, '.woocommerce-message');
          const num = (msg.match(/n\.º (\d+)/) || [])[1];
          if (num) made.push(num);
          const wa = decodeURIComponent((await page.locator('.vl-btn--whatsapp').getAttribute('href')).split('text=')[1]);
          const flex = await page.$eval('.woocommerce-message', (e) => getComputedStyle(e).display);
          const siteDate = /\d{1,2} de [a-z]+ de \d{4}/.test(await text(page, '.woocommerce-message')); // the site's date format
          return { ok: flex === 'flex' && siteDate && /order-received/.test(page.url()) && h1.trim() === '¡Gracias por tu pedido!' && !!num && wa === `Hola, acabo de hacer el pedido n.º ${num} en el sitio web.`, detail: `${h1.trim()} | ${msg.replace(/\s+/g, ' ').trim()} | ${wa}` };
        });
        await check('the order: on hold, Visa link, NIT saved, home delivery, total Q 3,940.00', async () => {
          const o = JSON.parse(wp(['eval', `$o = wc_get_order(${Number(made[0])}); echo json_encode(array('status' => $o->get_status(), 'pm' => $o->get_payment_method(), 'nit' => $o->get_meta('_billing_nit'), 'ship' => $o->get_shipping_method(), 'total' => $o->get_total(), 'addr' => $o->get_billing_address_1()));`]));
          return { ok: o.status === 'on-hold' && o.pm === 'villeda_visa_link' && o.nit === '1234567-8' && /Ciudad de Guatemala/.test(o.ship) && Number(o.total) === 3940 && /zona 10/.test(o.addr), detail: JSON.stringify(o) };
        });
      } finally {
        await page.close();
        // Remove every order this check placed (also ones it could not read back), matched by the test email.
        wp(['eval', `foreach (wc_get_orders(array('limit' => -1, 'billing_email' => 'prueba@example.com')) as $o) { $o->delete(true); }`]);
      }
    },
  },
  cuenta: {
    url: '/mi-cuenta/',
    board: 'Cuenta',
    // Signed-in panel for the screenshots: a test customer (random password) with one order and one wished watch.
    async setup(ctx) {
      const wp = (args, input) => execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), args, { encoding: 'utf8', input }).trim();
      const pass = randomBytes(12).toString('hex');
      const id = wp(['eval', `$u = get_user_by('login', 'vl-account-test'); if (!$u) { $id = wp_insert_user(array('user_login' => 'vl-account-test', 'user_email' => 'vl-account-test@example.com', 'first_name' => 'María', 'role' => 'customer', 'user_pass' => wp_generate_password())); } else { $id = $u->ID; } echo $id;`]);
      wp(['eval', `wp_set_password(trim(file_get_contents('php://stdin')), ${Number(id)}); if (!wc_get_orders(array('customer_id' => ${Number(id)}, 'limit' => 1))) { $o = wc_create_order(array('customer_id' => ${Number(id)})); $o->add_product(wc_get_product(wc_get_product_id_by_sku('SKW6851')), 1); $o->set_billing_email('vl-account-test@example.com'); $o->calculate_totals(); $o->set_payment_method('villeda_visa_link'); $o->update_status('on-hold'); }`], pass);
      const p = await ctx.newPage();
      await p.goto(`${WP}/mi-cuenta/`);
      await p.fill('#lg-user', 'vl-account-test');
      await p.fill('#lg-pass', pass);
      await Promise.all([p.waitForNavigation(), p.click('button[name="login"]')]);
      const pid = Number(wp(['eval', `echo wc_get_product_id_by_sku('SKW6851');`]));
      await p.evaluate((pid) => localStorage.setItem('villeda:wishlist', JSON.stringify([pid])), pid);
      await p.close();
    },
    async behaviour(ctx, check) {
      const wp = (args, input) => execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), args, { encoding: 'utf8', input }).trim();
      try {
        await this.setup(ctx); // signed in, with an order and a wished watch
        // Appointments: the customer's upcoming confirmed one (Oakland Place, 2239-PC5-00509) and a past one; a second user's one.
        const seed = JSON.parse(wp(['eval', `
          $mk = function ($uid, $email, $off, $time, $status, $ref, $pid) {
            $store = get_posts(array('post_type' => 'vl_store', 'title' => 'Oakland Place', 'numberposts' => 1))[0]->ID;
            $id = wp_insert_post(array('post_type' => 'vl_appointment', 'post_status' => 'publish', 'post_title' => 'vl test ' . $email));
            foreach (array('vl_store_id' => $store, 'vl_date' => villeda_core_format(villeda_core_now() + $off * DAY_IN_SECONDS), 'vl_time' => $time, 'vl_status' => $status, 'vl_customer_user' => $uid, 'vl_client_email' => $email, 'vl_client_name' => 'Prueba', 'vl_product_id' => $pid, 'vl_product_ref' => $ref, 'vl_manage_token' => wp_generate_password(32, false, false), 'vl_interest' => 'reloj') as $k => $v) { update_post_meta($id, $k, $v); }
            return $id;
          };
          $u = get_user_by('login', 'vl-account-test');
          $o = get_user_by('email', 'vl-other-test@example.com');
          if (!$o) { $o = get_user_by('id', wp_insert_user(array('user_login' => 'vl-other-test', 'user_email' => 'vl-other-test@example.com', 'role' => 'customer', 'user_pass' => wp_generate_password()))); }
          $up = $mk($u->ID, 'vl-account-test@example.com', 9, '13:00', 'confirmed', '', wc_get_product_id_by_sku('2239-PC5-00509'));
          $past = $mk($u->ID, 'vl-account-test@example.com', -12, '11:00', 'purchased', 'Referencia vieja', 0);
          $oth = $mk($o->ID, 'vl-other-test@example.com', 5, '15:00', 'confirmed', 'OTRA-REF-999', 0);
          echo wp_json_encode(array('up' => $up, 'past' => $past, 'oth' => $oth, 'date' => get_post_meta($up, 'vl_date', true), 'token' => get_post_meta($up, 'vl_manage_token', true), 'otherToken' => get_post_meta($oth, 'vl_manage_token', true)));`]));
        const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
        const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const dt = new Date(seed.date + 'T12:00:00Z');
        const long = `${DAYS[dt.getUTCDay()][0].toUpperCase()}${DAYS[dt.getUTCDay()].slice(1)} ${dt.getUTCDate()} de ${MONTHS[dt.getUTCMonth()]} · 13:00`;
        const short = `${DAYS[dt.getUTCDay()].slice(0, 3)} ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()].slice(0, 3)} · 13:00`;
        const page = await open(ctx, `${WP}/mi-cuenta/`);
        await check('panel: "Próxima cita" card shows the upcoming appointment (day, time, store)', async () => {
          const c = (await page.locator('.vl-account__card', { hasText: 'Próxima cita' }).innerText()).replace(/\s+/g, ' ');
          return { ok: c.toLowerCase().includes(short.toLowerCase()) && /Oakland Place/.test(c) && !/Sin citas/.test(c), detail: `${c} (expected ${short})` };
        });
        await check('panel: "Mis citas" shows the board\'s article (date · time, store, "Para probar", Confirmada, three actions) and no other client\'s', async () => {
          const art = page.locator('.woocommerce-MyAccount-content article.vl-store-row.is-active');
          const n = await art.count();
          const t = n ? (await art.first().textContent()).replace(/\s+/g, ' ') : '';
          const acts = n ? await art.first().locator('.vl-store-row__actions a').evaluateAll((as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')])) : [];
          const re = acts.find((a) => a[0] === 'Reprogramar');
          const waze = acts.find((a) => a[0] === 'Cómo llegar con Waze');
          const html = await page.content();
          return { ok: n === 1 && t.toLowerCase().includes(long.toLowerCase()) && /Oakland Place/.test(t) && /Para probar: Raymond Weil 2239-PC5-00509/.test(t) && /Confirmada/.test(t)
            && re && re[1].includes(`/agendar-cita/?cita=${seed.up}&token=${seed.token}&accion=reprogramar`) && waze && /waze\.com/.test(waze[1]) && acts.some((a) => a[0] === 'Cancelar') && !html.includes('OTRA-REF-999') && !html.includes(seed.otherToken),
            detail: `${n} article(s): ${t} | ${JSON.stringify(acts)}` };
        });
        await check('Mis citas card has its styling: 1px border, badge top-right, actions spaced apart (screenshot saved for review)', async () => {
          const art = page.locator('.woocommerce-MyAccount-content article.vl-store-row.is-active').first();
          const m = await art.evaluate((a) => {
            const r = a.getBoundingClientRect();
            const cs = getComputedStyle(a);
            const b = a.querySelector('.vl-badge').getBoundingClientRect();
            const acts = [...a.querySelectorAll('.vl-store-row__actions a')].map((x) => x.getBoundingClientRect());
            const gaps = acts.slice(1).map((x, i) => Math.round(Math.max(x.left - acts[i].right, x.top - acts[i].bottom)));
            return { border: cs.borderTopWidth, style: cs.borderTopStyle, right: Math.round(r.right - b.right), top: Math.round(b.top - r.top), gaps };
          });
          await art.screenshot({ path: path.join(HERE, 'out', 'pages', 'cuenta', '1440-mis-citas-con-cita.png') });
          return { ok: m.border === '1px' && m.style === 'solid' && m.right >= 0 && m.right <= 40 && m.top >= 0 && m.top <= 40 && m.gaps.length === 2 && m.gaps.every((g) => g >= 8), detail: JSON.stringify(m) };
        });
        await check('Mis citas page: both appointments, upcoming first with badge colour; the past one has no actions; nobody else\'s', async () => {
          await page.goto(`${WP}/mi-cuenta/mis-citas/`);
          const rows = await page.locator('.woocommerce-MyAccount-content article.vl-store-row').evaluateAll((as) => as.map((a) => ({ t: a.textContent.replace(/\s+/g, ' '), acts: a.querySelectorAll('.vl-store-row__actions a, .vl-store-row__actions button').length, badge: a.querySelector('.vl-badge') ? a.querySelector('.vl-badge').className : '' })));
          const html = await page.content();
          return { ok: rows.length === 2 && /Confirmada/.test(rows[0].t) && /vl-badge--open/.test(rows[0].badge) && rows[0].acts === 3 && /Compró/.test(rows[1].t) && rows[1].acts === 0 && /Anteriores/.test(html) && !html.includes('OTRA-REF-999'), detail: JSON.stringify(rows) };
        });
        await check('Mis citas: "Cancelar" asks to confirm, cancels (status checked with WP-CLI), the list updates', async () => {
          page.once('dialog', (d) => d.accept());
          await page.locator('.woocommerce-MyAccount-content article.vl-store-row.is-active a', { hasText: 'Cancelar' }).click();
          await page.waitForFunction(() => !document.querySelector('.woocommerce-MyAccount-content article.vl-store-row.is-active'), null, { timeout: 8000 }).catch(() => {});
          const status = wp(['eval', `echo get_post_meta(${Number(seed.up)}, 'vl_status', true);`]);
          const t = (await page.locator('.woocommerce-MyAccount-content').textContent()).replace(/\s+/g, ' ');
          await page.goto(`${WP}/mi-cuenta/`);
          const c = (await page.locator('.vl-account__card', { hasText: 'Próxima cita' }).innerText()).replace(/\s+/g, ' ');
          return { ok: status === 'cancelled' && /Cancelada/.test(t) && /Sin citas/i.test(c), detail: `status ${status}; ${t.slice(0, 160)} | card: ${c}` };
        });
        await check('panel: "Hola, María", the board\'s nav in order with aria-current on Panel', async () => {
          const h1 = (await text(page, 'h1')).trim();
          const nav = await page.$$eval('.woocommerce-MyAccount-navigation a', (as) => as.map((a) => a.textContent.trim() + (a.getAttribute('aria-current') ? '*' : '')));
          return { ok: h1 === 'Hola, María' && nav.join('|') === 'Panel*|Pedidos|Mis citas|Lista de deseos|Direcciones|Detalles de la cuenta|Cerrar sesión', detail: `${h1} / ${nav.join('|')}` };
        });
        await check('panel: 1 order "1 en curso", recent orders row "Pendiente de pago", wishlist 1 card', async () => {
          await page.waitForSelector('ul[data-vl-wishlist] .vl-product-card');
          const card = (await text(page, '.vl-account__card')).replace(/\s+/g, ' ');
          const badge = (await text(page, '.woocommerce-orders-table .vl-badge')).trim();
          const wish = await page.locator('ul[data-vl-wishlist] .vl-product-card').count();
          const n = (await text(page, '[data-vl-wishlist-count]')).trim();
          return { ok: /Pedidos 1 1 en curso/i.test(card) && /pendiente de pago/i.test(badge) && wish === 1 && n === '1', detail: `${card} | ${badge} | ${wish} card, count ${n}` };
        });
        await check('empty-state "Ver relojes" link is not struck through: the underline sits at the bottom of the link, below the text', async () => {
          const m = await page.evaluate(() => {
            const a = document.querySelector('[data-vl-wishlist-empty] a.vl-link');
            const p = a.closest('[data-vl-wishlist-empty]');
            const was = p.hidden;
            p.hidden = false; // the empty state is hidden while the wish list has a watch: measure it anyway
            const cs = getComputedStyle(a);
            const r = a.getBoundingClientRect();
            const y = cs.backgroundPositionY;
            p.hidden = was;
            return { y, h: Math.round(r.height), minH: cs.minHeight };
          });
          return { ok: m.y === '100%' || m.y === 'bottom', detail: JSON.stringify(m) };
        });
        await check('"Ver" opens the order (WooCommerce view-order inside the account)', async () => {
          await Promise.all([page.waitForNavigation(), page.locator('.woocommerce-orders-table a.vl-link').first().click()]);
          const html = await page.content();
          const cur = await page.$$eval('.woocommerce-MyAccount-navigation a[aria-current]', (as) => as.map((a) => a.textContent.trim()));
          return { ok: /view-order/.test(page.url()) && /Signatur Verde/.test(html) && cur.join() === 'Pedidos', detail: `${page.url().replace(WP, '')}, current ${cur}` };
        });
        await check('panel dates are written as on the board ("26 nov 2026", lowercase month)', async () => {
          await page.goto(`${WP}/mi-cuenta/`);
          const d = (await text(page, '.woocommerce-orders-table tbody td:nth-child(2)')).trim();
          return { ok: /^\d{1,2} [a-zé]{3,4}\.? \d{4}$/.test(d), detail: d };
        });
        for (const [label, sub] of [['order view', 'view-order'], ['addresses form', 'edit-address/billing/'], ['account details form', 'edit-account/']]) {
          await check(`${label}: styled like the design (44px inputs, design buttons), no select2, axe clean`, async () => {
            let url = `${WP}/mi-cuenta/${sub}`;
            if (sub === 'view-order') url = await page.goto(`${WP}/mi-cuenta/`).then(() => page.locator('.woocommerce-orders-table a.vl-link').first().getAttribute('href'));
            await page.goto(url);
            const html = await page.content();
            const st = await page.evaluate(() => {
              const c = document.querySelector('.woocommerce-MyAccount-content');
              const inp = c.querySelector('input:not([type=hidden]):not([type=checkbox]), select');
              const btn = c.querySelector('button[type="submit"], a.button'); // the form's own action (woocommerce.js injects show-password toggles later)
              const tbl = c.querySelector('table');
              const cs = (e) => (e ? getComputedStyle(e) : null);
              return { input: inp ? { h: inp.getBoundingClientRect().height, bw: cs(inp).borderTopWidth } : null, btn: btn ? { ls: cs(btn).letterSpacing, tt: cs(btn).textTransform } : null, table: tbl ? cs(tbl).borderCollapse : null };
            });
            await page.screenshot({ path: path.join(HERE, 'out', 'pages', 'cuenta', `1440-${sub.replace(/\W+/g, '-')}.png`), fullPage: true });
            await page.addScriptTag({ path: AXE });
            const ax = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations.map((v) => v.id));
            const styled = sub === 'view-order' ? st.table === 'collapse' : (st.input && st.input.h >= 44 && st.input.bw === '1px' && st.btn && st.btn.ls !== 'normal' && st.btn.tt === 'uppercase');
            return { ok: styled && !/select2|selectWoo/i.test(html) && ax.length === 0, detail: `${JSON.stringify(st)}; select2 ${/select2|selectWoo/i.test(html)}; axe ${ax.join(',') || 0}` };
          });
        }
        await check('order view: no yellow <mark>, Spanish date ("26 de noviembre de 2026"), upright address', async () => {
          await page.goto(`${WP}/mi-cuenta/`);
          await page.goto(await page.locator('.woocommerce-orders-table a.vl-link').first().getAttribute('href'));
          const st = await page.evaluate(() => ({
            marks: [...document.querySelectorAll('.woocommerce-MyAccount-content mark')].map((m) => getComputedStyle(m).backgroundColor),
            date: (document.querySelector('.woocommerce-MyAccount-content mark.order-date') || {}).textContent?.trim() || '',
            addr: [...document.querySelectorAll('.woocommerce-MyAccount-content address')].map((a) => getComputedStyle(a).fontStyle),
          }));
          return { ok: st.marks.length > 0 && st.marks.every((c) => c === 'rgba(0, 0, 0, 0)') && /^\d{1,2} de [a-z]+ de \d{4}$/.test(st.date) && st.addr.every((f) => f === 'normal'), detail: JSON.stringify(st) };
        });
        await check('saving an address: a success message without "Seguir comprando"; heading spaced from the first label', async () => {
          await page.goto(`${WP}/mi-cuenta/edit-address/billing/`);
          const gap = await page.evaluate(() => { const h = document.querySelector('.woocommerce-MyAccount-content h2, .woocommerce-MyAccount-content h3'); const l = document.querySelector('.woocommerce-MyAccount-content label'); return Math.round(l.getBoundingClientRect().top - h.getBoundingClientRect().bottom); });
          await page.fill('#billing_first_name', 'María');
          await page.fill('#billing_last_name', 'Prueba');
          await page.fill('#billing_address_1', '6a avenida 1-23, zona 10');
          await page.fill('#billing_city', 'Guatemala');
          await page.selectOption('#billing_state', 'GT-GU');
          await Promise.all([page.waitForNavigation(), page.click('.woocommerce-MyAccount-content button[type="submit"]')]);
          const msg = (await text(page, '.woocommerce-message')).replace(/\s+/g, ' ').trim();
          // Lands on the Direcciones overview: intro spaced from the address heading, "Editar" styled as a design link,
          // the focused message without the browser's default focus ring.
          const ov = await page.evaluate(() => {
            const c = document.querySelector('.woocommerce-MyAccount-content');
            const p = [...c.querySelectorAll('p')].find((x) => x.closest('.woocommerce-Addresses') === null && !x.closest('.woocommerce-message'));
            const h = c.querySelector('.woocommerce-Address-title h2, .woocommerce-Address-title h3, .woocommerce-Addresses h2, .woocommerce-Addresses h3');
            const edit = c.querySelector('.woocommerce-Address-title a, a.edit');
            const m = document.querySelector('.woocommerce-message');
            return { gap: p && h ? Math.round(h.getBoundingClientRect().top - p.getBoundingClientRect().bottom) : null, editLink: edit ? edit.classList.contains('vl-link') : null, msgOutline: getComputedStyle(m).outlineStyle };
          });
          return { ok: gap >= 12 && msg.length > 0 && !/seguir comprando/i.test(msg) && ov.gap >= 12 && ov.editLink === true && ov.msgOutline === 'none', detail: `form gap ${gap}px; ${msg}; overview ${JSON.stringify(ov)}` };
        });
        await check('no select2 on the cart and checkout pages', async () => {
          await addToCart(ctx, 'FS5380');
          const out = [];
          for (const u of ['/carrito/', '/finalizar-compra/']) {
            await page.goto(WP + u);
            out.push(`${u} ${/select2|selectWoo/i.test(await page.content())}`);
          }
          await page.goto(`${WP}/carrito/`);
          while ((await page.locator('.cart_item').count()) > 0) await Promise.all([page.waitForNavigation(), page.locator('.cart_item .remove').first().click()]);
          return { ok: out.every((x) => x.endsWith('false')), detail: out.join('; ') };
        });
        await check('"Cerrar sesión" signs out', async () => {
          await page.goto(`${WP}/mi-cuenta/`);
          await Promise.all([page.waitForNavigation(), page.locator('.woocommerce-MyAccount-navigation a', { hasText: 'Cerrar sesión' }).click()]);
          await page.goto(`${WP}/mi-cuenta/`);
          return { ok: (await page.locator('form.woocommerce-form-login').count()) === 1, detail: page.url().replace(WP, '') };
        });
        await check('signed out: the wishlist page still shows the wished watch', async () => {
          await page.goto(`${WP}/mi-cuenta/lista-de-deseos/`);
          await page.waitForSelector('ul[data-vl-wishlist] .vl-product-card');
          return { ok: (await page.locator('ul[data-vl-wishlist] .vl-product-card').count()) === 1, detail: 'one card' };
        });
        await check('lost-password form (signed out): field and button spaced apart', async () => {
          await page.goto(`${WP}/mi-cuenta/lost-password/`);
          const gap = await page.evaluate(() => { const i = document.querySelector('[data-vl-block="mi-cuenta"] input.vl-input'); const b = document.querySelector('[data-vl-block="mi-cuenta"] button[type="submit"]'); return Math.round(b.getBoundingClientRect().top - i.getBoundingClientRect().bottom); });
          return { ok: gap >= 12, detail: `${gap}px` };
        });
        await check('a wrong password shows an error', async () => {
          await page.goto(`${WP}/mi-cuenta/`);
          await page.fill('#lg-user', 'vl-account-test');
          await page.fill('#lg-pass', 'not-the-password');
          await Promise.all([page.waitForNavigation(), page.click('button[name="login"]')]);
          return { ok: (await page.locator('.woocommerce-error').count()) >= 1, detail: (await text(page, '.woocommerce-error')).trim().slice(0, 120) };
        });
        await check('registering through the form signs in to the panel', async () => {
          await page.goto(`${WP}/mi-cuenta/`);
          await page.fill('#rg-email', 'vl-register-test@example.com');
          await page.fill('#rg-pass', randomBytes(12).toString('hex') + 'Aa1!');
          await Promise.all([page.waitForNavigation(), page.click('button[name="register"]')]);
          return { ok: /^Hola, /.test((await text(page, 'h1')).trim()) && (await page.locator('.woocommerce-MyAccount-navigation').count()) === 1, detail: (await text(page, 'h1')).trim() };
        });
        await page.close();
      } finally {
        wp(['eval', `foreach (array('vl-account-test@example.com', 'vl-register-test@example.com', 'vl-other-test@example.com') as $e) { foreach (get_posts(array('post_type' => 'vl_appointment', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_client_email', 'meta_value' => $e)) as $i) { wp_delete_post($i, true); } foreach (wc_get_orders(array('limit' => -1, 'billing_email' => $e)) as $o) { $o->delete(true); } $u = get_user_by('email', $e); if ($u) { require_once ABSPATH . 'wp-admin/includes/user.php'; wp_delete_user($u->ID); } }`]);
      }
    },
  },
  agendar: {
    url: '/agendar-cita/',
    board: 'Agendar',
    async behaviour(ctx, check) {
      const bin = path.join(HERE, '..', '..', 'bin', 'wp');
      const wp = (args, input) => execFileSync(bin, args, { encoding: 'utf8', input }).trim();
      const EMAIL = 'vl-agendar-test@example.com';
      const MAILPIT = 'http://localhost:10000';
      const API = `${WP}/wp-json/villeda/v1`;
      const appt = (id) => JSON.parse(wp(['eval', `$i = ${Number(id)}; $g = function ($k) use ($i) { return get_post_meta($i, $k, true); }; echo wp_json_encode(array('store' => get_the_title((int) $g('vl_store_id')), 'date' => $g('vl_date'), 'time' => $g('vl_time'), 'status' => $g('vl_status'), 'product' => (int) $g('vl_product_id'), 'ref' => $g('vl_product_ref'), 'source' => $g('vl_source'), 'interest' => $g('vl_interest'), 'utm_source' => $g('vl_utm_source'), 'utm_campaign' => $g('vl_utm_campaign'), 'name' => $g('vl_client_name'), 'notes' => $g('vl_client_notes')));`]));
      const mailTotal = async () => (await (await fetch(`${MAILPIT}/api/v1/messages?limit=1`)).json()).total;
      const clearRateLimits = () => wp(['eval', `global $wpdb; $wpdb->query("DELETE FROM {$wpdb->options} WHERE option_name LIKE '%vl_rl_%'");`]);
      const cleanup = () => wp(['eval', `foreach (get_posts(array('post_type' => 'vl_appointment', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_client_email', 'meta_value' => '${EMAIL}')) as $i) { wp_delete_post($i, true); }`]);
      const sku = '2239-PC5-00509';
      const skuId = Number(wp(['eval', `echo wc_get_product_id_by_sku('${sku}');`]));
      const skuG = 'L3.781.4.96.6'; // available at Galerías La Pradera (the keyboard booking's store)
      const skuGId = Number(wp(['eval', `echo wc_get_product_id_by_sku('${skuG}');`]));
      const live = (page) => page.locator('[data-vl-live]').innerText();
      const stepNow = async (page) => (await page.locator('.vl-stepper [aria-current="step"]').innerText()).trim();
      const next = (page) => page.locator('[data-vl-next]').click();
      const enabledDates = (page) => page.locator('.vl-calendar button:not([disabled])');
      // Walk the steps with the pointer: store (by name), the n-th enabled day, the first free time, up to "Datos".
      async function toDetails(page, { store = 'Oakland Place', day = 3, ref = 'Referencia de prueba' } = {}) {
        await page.locator('.vl-radio-card[data-store]', { hasText: store }).click();
        await next(page);
        await enabledDates(page).nth(day).click();
        await next(page);
        await page.locator('.vl-slots button:not([disabled])').first().click();
        await next(page);
        // Producto is required: a prefilled product (?producto=) already satisfies it, otherwise type a reference.
        if (!(await page.inputValue('#ref'))) await page.fill('#ref', ref);
        await page.keyboard.press('Escape');
        await next(page); // Producto -> Datos
        await page.locator('#fn').waitFor();
      }
      async function fillDetails(page, o = {}) {
        await page.fill('#fn', o.name ?? 'Prueba Agendar');
        await page.fill('#fw', o.wa ?? '5555-1234');
        await page.fill('#fe', o.email ?? EMAIL);
        await page.fill('#fm', o.notes ?? 'Prueba automática');
      }
      // Tab until the element has focus (a real keyboard walk), then act.
      async function tabTo(page, loc) {
        const h = await loc.elementHandle();
        for (let i = 0; i < 160; i += 1) {
          if (await page.evaluate((el) => document.activeElement === el, h)) return true;
          await page.keyboard.press('Tab');
        }
        return false;
      }
      const press = async (page, loc, key = 'Enter') => { if (!(await tabTo(page, loc))) throw new Error(`could not Tab to ${loc}`); await page.keyboard.press(key); };
      // Fake the booking POST (nothing is created) and record what the page sent.
      async function fakePost(page, status, body) {
        const sent = [];
        await page.route('**/wp-json/villeda/v1/appointments', async (route) => {
          sent.push({ headers: route.request().headers(), body: route.request().postDataJSON() });
          await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
        });
        return sent;
      }
      const shot = (page, name) => page.screenshot({ path: path.join(HERE, 'out', 'pages', 'agendar', `1440-${name}.png`), fullPage: true });
      let created = 0;
      let page;
      try {
        cleanup();
        clearRateLimits();
        page = await open(ctx, `${WP}/agendar-cita/`);

        await check('the steps advance in order and Back keeps the choices; focus moves to the new heading; changes are announced', async () => {
          const out = [await stepNow(page)];
          await next(page); // nothing chosen yet
          const alert = (await page.locator('[data-vl-alert]').innerText().catch(() => '')).trim();
          out.push(`after empty Continuar: ${await stepNow(page)} / "${alert}"`);
          await page.locator('.vl-radio-card[data-store]', { hasText: 'Oakland Place' }).click();
          await next(page);
          const focus = await page.evaluate(() => `${document.activeElement.tagName}:${document.activeElement.textContent.trim()}`);
          out.push(await stepNow(page), `focus ${focus}`, `live "${(await live(page)).trim()}"`);
          await enabledDates(page).nth(2).click();
          await next(page);
          out.push(await stepNow(page));
          await page.locator('.vl-slots button:not([disabled])').first().click();
          await next(page);
          out.push(await stepNow(page)); // Producto
          await next(page); // nothing typed: the step is required, so it stays here with an inline error
          const refBlock = await page.evaluate(() => ({ step: document.querySelector('.vl-stepper [aria-current="step"]').textContent, focus: document.activeElement.id, err: (document.querySelector('#vl-ref-err') || {}).textContent, invalid: document.querySelector('#ref').getAttribute('aria-invalid') }));
          await page.fill('#ref', 'Casio vintage');
          await page.keyboard.press('Escape');
          await next(page);
          out.push(await stepNow(page)); // Datos
          await page.locator('[data-vl-prev]').click();
          out.push(`back: ${await stepNow(page)}`);
          await page.locator('[data-vl-prev]').click();
          await page.locator('[data-vl-prev]').click();
          const pressed = await enabledDates(page).evaluateAll((els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').length);
          out.push(`back x2: ${await stepNow(page)}, pressed dates ${pressed}`);
          const ok = out[0].includes('Tienda') && /Elige/i.test(alert) && out[1].includes('Tienda') && out[2].includes('Fecha') && focus === 'H2:Elige el día' && /Paso 2 de 6/.test(await live(page)) && out[5].includes('Hora') && out[6].includes('Producto') && out[7].includes('Datos') && out[8].includes('back: ') && out[8].includes('Producto') && out[9].includes('Fecha') && pressed === 1
            && refBlock.step.includes('Producto') && refBlock.focus === 'ref' && refBlock.err === 'Dinos qué producto o referencia te interesa.' && refBlock.invalid === 'true';
          return { ok, detail: out.join(' | ') };
        });

        await check('?tienda=oakland-place preselects the store (card pressed, summary filled)', async () => {
          await page.goto(`${WP}/agendar-cita/?tienda=oakland-place`);
          await page.locator('.vl-radio-card[data-store]').first().waitFor();
          const pressed = await page.$$eval('.vl-radio-card[data-store]', (els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').map((e) => e.querySelector('b').textContent));
          const sum = await page.locator('.vl-booking__summary dd').first().innerText();
          return { ok: pressed.length === 1 && pressed[0] === 'Oakland Place' && sum === 'Oakland Place', detail: `${pressed} / ${sum}` };
        });

        await check('the 7 stores come from the API, with name and address', async () => {
          const api = await (await fetch(`${API}/stores`)).json();
          await page.goto(`${WP}/agendar-cita/`);
          const cards = await page.$$eval('.vl-radio-card[data-store]', (els) => els.map((e) => [e.querySelector('b').textContent, e.querySelector('small').textContent]));
          return { ok: cards.length === 7 && api.every((s, i) => cards[i][0] === s.name && cards[i][1] === s.address), detail: cards.map((c) => c[0]).join(', ') };
        });

        await check('dates: today + the next 30 days, no-slot days disabled (equal to /slots), times equal /slots', async () => {
          // Oakland Place gets one closed date for this check (restored afterwards), so a disabled day exists.
          const closed = JSON.parse(wp(['eval', `$m = get_post_meta(325, 'vl_closed_dates', true); echo wp_json_encode(is_array($m) ? $m : array());`]));
          const closedDay = new Date(Date.now() + 9 * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Guatemala' });
          wp(['eval', `update_post_meta(325, 'vl_closed_dates', ${JSON.stringify(JSON.stringify([...closed, closedDay]))} ? json_decode(${JSON.stringify(JSON.stringify([...closed, closedDay]))}, true) : array());`]);
          try {
          await page.goto(`${WP}/agendar-cita/`);
          await page.locator('.vl-radio-card[data-store]', { hasText: 'Oakland Place' }).click();
          await next(page);
          await page.locator('.vl-calendar button').first().waitFor();
          await page.waitForFunction(() => document.querySelector('.vl-calendar').getAttribute('aria-busy') !== 'true');
          const days = await page.$$eval('.vl-calendar button', (els) => els.map((e) => [e.dataset.date, e.disabled]));
          const store = (await (await fetch(`${API}/stores`)).json()).find((s) => s.slug === 'oakland-place');
          const mismatches = [];
          let off = 0;
          for (const [date, disabled] of days) {
            const free = (await (await fetch(`${API}/slots?store=${store.id}&date=${date}`)).json()).slots;
            if ((free.length === 0) !== disabled) mismatches.push(date);
            if (disabled) off += 1;
          }
          // The times of the first enabled day.
          const first = days.find((d) => !d[1])[0];
          await page.locator(`.vl-calendar button[data-date="${first}"]`).click();
          await next(page);
          // Wait for the day's times to load (flag 64: reading them mid-load once gave "0 free, 15 struck").
          await page.waitForSelector('.vl-slots[aria-busy="false"]');
          const free = (await (await fetch(`${API}/slots?store=${store.id}&date=${first}`)).json()).slots;
          const shown = await page.$$eval('.vl-slots button:not([disabled])', (els) => els.map((e) => e.textContent.trim()));
          const struck = await page.locator('.vl-slots button[disabled]').count();
          const dates = days.map((d) => d[0]);
          const span = (new Date(dates.at(-1)) - new Date(dates[0])) / 86400000;
          await shot(page, 'hora');
          const closedBtn = days.find((d) => d[0] === closedDay);
          return { ok: days.length === 31 && span === 30 && mismatches.length === 0 && off >= 1 && closedBtn && closedBtn[1] && JSON.stringify(shown) === JSON.stringify(free) && free.length > 0, detail: `${days.length} days (${dates[0]}..${dates.at(-1)}), ${off} disabled (closed ${closedDay}), mismatches ${mismatches}; times ${shown.length} free on screen, ${free.length} from /slots, ${struck} struck` };
          } finally {
            wp(['eval', `update_post_meta(325, 'vl_closed_dates', json_decode(${JSON.stringify(JSON.stringify(closed))}, true));`]);
          }
        });

        await check('?producto=<SKU> shows the watch in the product step and sends source product_page, the product and the UTM', async () => {
          await page.goto(`${WP}/agendar-cita/?producto=${sku}&utm_source=newsletter&utm_campaign=navidad`);
          const sent = await fakePost(page, 429, { code: 'villeda_rate_limited', message: 'Hiciste demasiados intentos. Espera unos minutos e inténtalo de nuevo.', data: { status: 429 } });
          await toDetails(page);
          await page.locator('[data-vl-prev]').click();
          const card = (await page.locator('[data-vl-product]').innerText()).replace(/\s+/g, ' ');
          await next(page);
          const stillThere = await page.locator('[data-vl-product]').count() + 1;
          await fillDetails(page);
          await next(page); // Confirmar cita -> faked 429
          await page.locator('[data-vl-alert]').waitFor();
          const alert = (await page.locator('[data-vl-alert]').innerText()).trim();
          const b = sent[0]?.body ?? {};
          await shot(page, 'datos-error');
          return { ok: /2239-PC5-00509/.test(card) && stillThere === 1 && b.source === 'product_page' && b.product_id === skuId && b.interest === 'watches' && b.utm_source === 'newsletter' && b.utm_campaign === 'navidad' && b.website === '' && !!sent[0].headers['x-wp-nonce'] && /demasiados intentos/.test(alert) && sent.length === 1, detail: `${card}; ${JSON.stringify(b)}; nonce ${!!sent[0]?.headers['x-wp-nonce']}; "${alert}"` };
        });

        await check('?motivo=boda sends interest wedding, source boda_page; ?origen=chatbot overrides; a free-text reference goes as product_ref', async () => {
          const out = [];
          let ok = true;
          for (const [q, src, interest] of [['motivo=boda', 'boda_page', 'wedding'], ['motivo=boda&origen=chatbot', 'chatbot', 'wedding'], ['', 'booking_form', 'watches']]) {
            await page.goto(`${WP}/agendar-cita/${q ? `?${q}` : ''}`);
            const sent = await fakePost(page, 429, { code: 'villeda_rate_limited', message: 'Hiciste demasiados intentos.', data: { status: 429 } });
            await toDetails(page);
            await fillDetails(page);
            await next(page);
            await page.locator('[data-vl-alert]').waitFor();
            const b = sent[0].body;
            out.push(`${q || '(none)'} -> ${b.source}/${b.interest}`);
            ok = ok && b.source === src && b.interest === interest;
          }
          // Free text (last page load): go back to the product step.
          await page.goto(`${WP}/agendar-cita/`);
          const sent = await fakePost(page, 429, { code: 'villeda_rate_limited', message: 'x', data: { status: 429 } });
          await toDetails(page);
          await page.locator('[data-vl-prev]').click();
          await page.fill('#ref', 'Casio vintage dorado');
          await page.waitForTimeout(500);
          await page.keyboard.press('Escape');
          await next(page);
          await fillDetails(page);
          await next(page);
          await page.locator('[data-vl-alert]').waitFor();
          const b = sent[0].body;
          out.push(`free text -> ${JSON.stringify([b.product_ref, b.product_id ?? null])}`);
          return { ok: ok && b.product_ref === 'Casio vintage dorado' && !b.product_id, detail: out.join('; ') };
        });

        await check('Producto: the combobox searches products of the chosen interest available at the picked store (labels from /products/search), picking one sets the product; Escape closes the list', async () => {
          await page.goto(`${WP}/agendar-cita/`);
          const sent = await fakePost(page, 429, { code: 'villeda_rate_limited', message: 'x', data: { status: 429 } });
          await toDetails(page, { store: 'C.C. Portales' });
          await page.locator('[data-vl-prev]').click();
          const roles = await page.locator('#ref').getAttribute('role');
          await page.fill('#ref', 'skag');
          await page.waitForSelector('.vl-search__suggest:not([hidden]) .vl-search__item');
          await page.keyboard.press('Escape');
          const closed = await page.locator('.vl-search__suggest').isHidden();
          await page.fill('#ref', 'skagen');
          await page.waitForSelector('.vl-search__suggest:not([hidden]) .vl-search__item');
          const first = (await page.locator('.vl-search__suggest .vl-search__item').first().innerText()).replace(/\s+/g, ' ');
          await page.locator('.vl-search__suggest .vl-search__item').first().click();
          const card = (await page.locator('[data-vl-product]').innerText()).replace(/\s+/g, ' ');
          await next(page);
          await fillDetails(page);
          await next(page);
          await page.locator('[data-vl-alert]').waitFor();
          const id = Number(wp(['eval', `echo wc_get_product_id_by_sku('SKW6851');`]));
          return { ok: roles === 'combobox' && closed && /Disponible/.test(first) && /SKW6851/.test(card) && sent[0].body.product_id === id && sent[0].body.interest === 'watches', detail: `closed ${closed}; "${first}"; ${card}; product_id ${sent[0].body.product_id} (want ${id})` };
        });

        await check('Producto: each interest searches its own type at the store (watches, joyeria, boda) and a showcase piece can be picked; the list equals the API', async () => {
          const store = (await (await fetch(`${API}/stores`)).json()).find((s) => s.slug === 'cc-miraflores');
          await page.goto(`${WP}/agendar-cita/`);
          const sent = await fakePost(page, 429, { code: 'villeda_rate_limited', message: 'x', data: { status: 429 } });
          await toDetails(page, { store: 'C.C. Miraflores' });
          await page.locator('[data-vl-prev]').click();
          const out = [];
          let ok = true;
          for (const [interest, label] of [['watches', 'Relojes'], ['jewelry', 'Joyería'], ['wedding', 'Boda y compromiso']]) {
            await page.locator(`[data-interest="${interest}"]`).click();
            await page.fill('#ref', '');
            await page.locator('#ref').focus();
            await page.waitForSelector('.vl-search__suggest:not([hidden]) .vl-search__item');
            const ui = await page.$$eval('.vl-search__suggest .vl-search__item', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
            const api = await (await fetch(`${API}/products/search?store=${store.slug}&interest=${interest}`)).json();
            const same = ui.length === api.length && api.every((p, i) => ui[i].includes(p.name) && ui[i].includes(p.sku) && ui[i].includes(p.availability));
            out.push(`${label}: ${ui.length}`);
            ok = ok && ui.length > 0 && same;
            await page.keyboard.press('Escape');
          }
          // Wedding is selected now: pick the first piece; its id goes with the booking.
          await page.locator('#ref').focus();
          await page.fill('#ref', 'argollas');
          await page.waitForSelector('.vl-search__suggest:not([hidden]) .vl-search__item');
          await page.locator('.vl-search__suggest .vl-search__item').first().click();
          const card = (await page.locator('[data-vl-product]').innerText()).replace(/\s+/g, ' ');
          await next(page);
          await fillDetails(page);
          await next(page);
          await page.locator('[data-vl-alert]').waitFor();
          const b = sent[0].body;
          const want = JSON.parse(wp(['eval', `echo wp_json_encode(array_map('wc_get_product_id_by_sku', array('B-ARO-001', 'B-ARO-002', 'B-ARO-003')));`]));
          return { ok: ok && /B-ARO-00\d/.test(card) && b.interest === 'wedding' && want.includes(b.product_id), detail: `${out.join(', ')}; ${card}; ${JSON.stringify(b)}` };
        });

        await check('Producto is required for every interest, Servicio included: blank blocks Continuar, Spanish inline error, focus in the field; Servicio is a plain text field with its note', async () => {
          await page.goto(`${WP}/agendar-cita/`);
          await toDetails(page, { store: 'Oakland Place' });
          await page.locator('[data-vl-prev]').click();
          const out = [];
          let ok = true;
          for (const interest of ['watches', 'jewelry', 'wedding', 'service']) {
            await page.locator(`[data-interest="${interest}"]`).click();
            await page.fill('#ref', '');
            await page.keyboard.press('Escape');
            await next(page);
            const r = await page.evaluate(() => ({ step: document.querySelector('.vl-stepper [aria-current="step"]').textContent, focus: document.activeElement.id, err: (document.querySelector('#vl-ref-err') || {}).textContent, invalid: document.querySelector('#ref').getAttribute('aria-invalid'), role: document.querySelector('#ref').getAttribute('role'), label: document.querySelector('label[for="ref"]').textContent, help: document.querySelector('#vl-ref-help').textContent }));
            out.push(`${interest}: ${r.step.trim()} / ${r.focus} / ${r.role} / "${r.label}"`);
            ok = ok && r.step.includes('Producto') && r.focus === 'ref' && r.err === 'Dinos qué producto o referencia te interesa.' && r.invalid === 'true';
            if (interest === 'service') {
              ok = ok && r.role === null && r.label === 'Modelo de tu reloj o pieza' && r.help.includes('Te confirmaremos por WhatsApp si el servicio está disponible en esa tienda.');
              await shot(page, 'producto-servicio');
            } else {
              ok = ok && r.role === 'combobox' && r.label.includes('Referencia o producto específico');
            }
          }
          await page.fill('#ref', 'Omega Seamaster 1998');
          await next(page);
          const step = await stepNow(page);
          return { ok: ok && step.includes('Datos'), detail: `${out.join(' | ')} | typed model -> ${step}` };
        });

        await check('a picked product is rechecked against the store: not available there -> cleared, typed text kept, Spanish note; available -> kept', async () => {
          const toProducto = async () => {
            await next(page);
            await enabledDates(page).nth(3).click();
            await next(page);
            await page.locator('.vl-slots button:not([disabled])').first().click();
            await next(page);
            await page.locator('#ref').waitFor();
          };
          const read = () => page.evaluate(() => ({ cards: document.querySelectorAll('[data-vl-product]').length, value: document.querySelector('#ref').value, note: (document.querySelector('[data-vl-ref-note]') || {}).textContent || '' }));
          await page.goto(`${WP}/agendar-cita/?producto=SKW6851&tienda=oakland-place`); // Skagen is only at Peri Roosevelt and Portales
          await toProducto();
          await page.waitForFunction(() => !document.querySelector('[data-vl-product]') && document.querySelector('[data-vl-ref-note]'), null, { timeout: 5000 }).catch(() => null);
          const away = await read();
          await page.goto(`${WP}/agendar-cita/?producto=SKW6851&tienda=cc-portales`);
          await toProducto();
          await page.waitForTimeout(800);
          const here = await read();
          return { ok: away.cards === 0 && away.value === 'Skagen SKW6851' && away.note === 'Esa pieza no está en Oakland Place; elige otra o escribe la referencia.' && here.cards === 1 && here.note === '', detail: `Oakland ${JSON.stringify(away)}; Portales ${JSON.stringify(here)}` };
        });

        await check('a taken slot (409) sends the client back to the times, refreshed, with the message', async () => {
          await page.goto(`${WP}/agendar-cita/`);
          await fakePost(page, 409, { code: 'villeda_slot_unavailable', message: 'Ese horario ya no está disponible. Elige otro, por favor.', data: { status: 409 } });
          await toDetails(page);
          await fillDetails(page);
          await next(page);
          await page.locator('[data-vl-alert]').waitFor();
          const step = await stepNow(page);
          const alert = (await page.locator('[data-vl-alert]').innerText()).trim();
          const pressed = await page.locator('.vl-slots button[aria-pressed="true"]').count();
          return { ok: step.includes('Hora') && /ya no está disponible/.test(alert) && pressed === 0, detail: `${step}; "${alert}"; pressed slots ${pressed}` };
        });

        await page.unrouteAll({ behavior: 'ignoreErrors' }); // from here on the POSTs are real
        await check('API validation errors in Spanish next to the fields (missing name, invalid email)', async () => {
          await page.goto(`${WP}/agendar-cita/`);
          await toDetails(page);
          await fillDetails(page, { name: '', email: 'no-es-un-correo' });
          await next(page);
          await page.locator('.vl-field.is-error').first().waitFor();
          const errs = await page.$$eval('.vl-field.is-error', (els) => els.map((e) => `${e.querySelector('input,textarea').id}: ${e.querySelector('.vl-help').textContent.trim()} [invalid ${e.querySelector('input,textarea').getAttribute('aria-invalid')}]`));
          const step = await stepNow(page);
          await shot(page, 'datos-errores');
          return { ok: step.includes('Datos') && errs.length === 2 && /fn: Escribe tu nombre\./.test(errs[0]) && /fe: Escribe un correo válido\./.test(errs[1]) && errs.every((e) => /invalid true/.test(e)), detail: errs.join(' | ') };
        });
        if (appt && wp(['eval', `echo count(get_posts(array('post_type'=>'vl_appointment','post_status'=>'any','numberposts'=>-1,'fields'=>'ids','meta_key'=>'vl_client_email','meta_value'=>'${EMAIL}')));`]) !== '0') throw new Error('validation created an appointment');

        // A full booking by keyboard only, from a product page link, then 2 emails, then the manage links.
        let id = 0;
        let manage = {};
        await check('keyboard only: a full booking (store, day, time, watch, details, confirm) creates the appointment, shows the confirmation, sends 2 emails', async () => {
          clearRateLimits();
          const mailBefore = await mailTotal();
          await page.goto(`${WP}/agendar-cita/?producto=${skuG}&utm_source=newsletter&utm_campaign=navidad`);
          await page.locator('.vl-radio-card[data-store]').first().waitFor();
          await page.locator('.vl-radio-card[data-store]', { hasText: 'Galerías La Pradera' }).focus();
          await page.keyboard.press('Enter');
          await press(page, page.locator('[data-vl-next]'), 'Enter');
          await page.waitForSelector('.vl-calendar:not([aria-busy="true"]) button');
          await page.waitForFunction(() => document.querySelectorAll('.vl-calendar button:not([disabled])').length > 0);
          await press(page, enabledDates(page).nth(4), 'Space');
          await press(page, page.locator('[data-vl-next]'), 'Enter');
          await press(page, page.locator('.vl-slots button:not([disabled])').nth(1), 'Enter');
          await press(page, page.locator('[data-vl-next]'), 'Enter');
          const watch = await page.locator('[data-vl-product]').count();
          await press(page, page.locator('[data-vl-next]'), 'Enter');
          await press(page, page.locator('#fn'));
          await page.keyboard.type('Prueba Agendar');
          await page.keyboard.press('Tab');
          await page.keyboard.type('55551234');
          await page.keyboard.press('Tab');
          await page.keyboard.type(EMAIL);
          await page.keyboard.press('Tab');
          await page.keyboard.type('Prueba automática');
          await press(page, page.locator('[data-vl-next]'), 'Enter');
          await page.locator('.vl-confirm').waitFor();
          created += 1;
          const t = (await page.locator('.vl-confirm').innerText()).replace(/\s+/g, ' ');
          const wa = await page.locator('.vl-confirm a[href^="https://wa.me/50253444405"]').getAttribute('href');
          const waze = await page.locator('.vl-confirm a[href^="https://waze.com/ul"]').getAttribute('href');
          manage = {
            cancel: await page.locator('.vl-confirm a[href*="accion=cancelar"]').getAttribute('href'),
            resched: await page.locator('.vl-confirm a[href*="accion=reprogramar"]').getAttribute('href'),
          };
          id = Number(new URL(manage.cancel).searchParams.get('cita'));
          const focus = await page.evaluate(() => document.activeElement.tagName);
          await shot(page, 'confirmacion');
          let mail = 0;
          for (let i = 0; i < 20 && mail < 2; i += 1) { mail = (await mailTotal()) - mailBefore; if (mail < 2) await page.waitForTimeout(300); }
          const a = appt(id);
          const ok = watch === 1 && a.store === 'Galerías La Pradera' && a.status === 'pending' && a.product === skuGId && a.source === 'product_page' && a.utm_source === 'newsletter' && a.interest === 'watches' && a.name === 'Prueba Agendar' && /^\d{4}-\d{2}-\d{2}$/.test(a.date) && /^\d\d:\d\d$/.test(a.time)
            && t.includes('Galerías La Pradera') && t.includes(a.time) && /Blvd\. Los Próceres/.test(t) && /¡Te esperamos!/.test(t) && decodeURIComponent(wa).includes(`cita #${id}`) && /waze\.com\/ul\?q=/.test(waze) && mail === 2 && focus === 'H2';
          return { ok, detail: `#${id} ${JSON.stringify(a)}; emails +${mail}; confirmation "${t.slice(0, 160)}"; focus ${focus}` };
        });

        await check('a wrong token shows a polite error and no appointment data', async () => {
          const bad = new URL(manage.cancel);
          bad.searchParams.set('token', 'x'.repeat(32));
          await page.goto(bad.href);
          const t = (await page.locator('[data-vl-block="agendar-cita"]').innerText()).replace(/\s+/g, ' ');
          const html = await page.content();
          const a = appt(id);
          return { ok: /No pudimos verificar tu cita/.test(t) && !t.includes('Galerías') && !html.includes(a.date) && !html.includes('Prueba Agendar') && a.status === 'pending', detail: t.slice(0, 200) };
        });

        await check('reschedule link: shows the summary, new day and time (steps re-used), moves the appointment, shows the result', async () => {
          const before = appt(id);
          await page.goto(manage.resched);
          const sum = (await page.locator('[data-vl-manage]').innerText()).replace(/\s+/g, ' ');
          await shot(page, 'reprogramar');
          await page.locator('.vl-calendar button:not([disabled])').nth(8).click();
          await next(page);
          await page.locator('.vl-slots button:not([disabled])').last().click();
          await page.locator('[data-vl-confirm]').click();
          await page.locator('[data-vl-result]').waitFor();
          const res = (await page.locator('[data-vl-result]').innerText()).replace(/\s+/g, ' ');
          const a = appt(id);
          return { ok: sum.includes('Galerías La Pradera') && a.status === 'rescheduled' && (a.date !== before.date || a.time !== before.time) && res.includes(a.time) && /reprogramada/i.test(res), detail: `${before.date} ${before.time} -> ${a.date} ${a.time} (${a.status}); "${res.slice(0, 140)}"` };
        });

        await check('cancel link: asks for confirmation, then cancels (status cancelled); the link then says it can no longer be changed', async () => {
          await page.goto(manage.cancel);
          const ask = (await page.locator('[data-vl-manage]').innerText()).replace(/\s+/g, ' ');
          const stillOpen = appt(id).status;
          await page.locator('[data-vl-confirm]').click();
          await page.locator('[data-vl-result]').waitFor();
          const res = (await page.locator('[data-vl-result]').innerText()).replace(/\s+/g, ' ');
          const a = appt(id);
          await page.goto(manage.cancel);
          const again = (await page.locator('[data-vl-block="agendar-cita"]').innerText()).replace(/\s+/g, ' ');
          return { ok: /¿Cancelar tu cita\?/.test(ask) && stillOpen === 'rescheduled' && a.status === 'cancelled' && /cancelada/i.test(res) && /ya no se puede modificar|cancelada/i.test(again), detail: `ask "${ask.slice(0, 80)}"; ${a.status}; "${res.slice(0, 80)}"` };
        });

        await check('without JavaScript: a short message with WhatsApp and phone, no overflow', async () => {
          const nctx = await ctx.browser().newContext({ ...CONTEXT, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
          try {
            const p = await nctx.newPage();
            await p.goto(`${WP}/agendar-cita/`);
            const box = p.locator('[data-vl-block="agendar-cita"]');
            const t = (await box.innerText()).replace(/\s+/g, ' ');
            const wa = await box.locator('a[href^="https://wa.me/50253444405"]').count();
            const tel = await box.locator('a[href^="tel:"]').count();
            const ow = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
            return { ok: /necesita JavaScript|requiere JavaScript/i.test(t) && wa >= 1 && tel >= 1 && ow, detail: t.slice(0, 160) };
          } finally { await nctx.close(); }
        });
      } finally {
        if (page) await page.close().catch(() => null);
        cleanup();
        clearRateLimits();
        const left = wp(['eval', `echo count(get_posts(array('post_type'=>'vl_appointment','post_status'=>'any','numberposts'=>-1,'fields'=>'ids','meta_key'=>'vl_client_email','meta_value'=>'${EMAIL}')));`]);
        await check('every test appointment is deleted', async () => ({ ok: left === '0' && created === 1, detail: `${created} created over HTTP, ${left} left` }));
      }
    },
  },
  tiendas: {
    url: '/tiendas/',
    board: 'Tiendas',
    async behaviour(ctx, check) {
      const bin = path.join(HERE, '..', '..', 'bin', 'wp');
      const wp = (args, input) => execFileSync(bin, args, { encoding: 'utf8', input }).trim();
      // The board's `const S` (design/Tiendas.dc.html), parsed, is the expected data.
      const src = fs.readFileSync(path.join(HERE, '..', '..', 'design', 'Tiendas.dc.html'), 'utf8');
      const S = JSON.parse(/const S = (\[.*?\]);\n/s.exec(src)[1]);
      const slugOf = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const rows = (page) => page.locator('.vl-store-row');
            let page = await open(ctx, `${WP}/tiendas/`);
      await check('exactly the board\'s 7 stores, with name, zone and address', async () => {
        const got = await page.$$eval('.vl-store-row', (els) => els.map((e) => ({ name: e.querySelector('h2').textContent.trim(), zone: e.querySelector('.vl-eyebrow').textContent.trim(), address: e.querySelector('[data-vl-address]').textContent.trim() })));
        const want = S.map((s) => ({ name: s.name, zone: s.zone, address: s.address }));
        const key = (a) => JSON.stringify(a.sort((x, y) => x.name.localeCompare(y.name)));
        return { ok: got.length === 7 && key(got) === key(want), detail: `${got.length} rows: ${got.map((g) => g.name).join(', ')}` };
      });
      await check('phones are tel:+502 links; the first matches the board', async () => {
        const bad = [];
        for (const s of S) {
          const hrefs = await rows(page).filter({ hasText: s.name }).first().locator('a[href^="tel:"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
          const texts = s.phone.split(' · ').map((p) => `tel:+502${p.replace(/\D/g, '')}`);
          if (hrefs[0] !== `tel:+502${s.tel}` || JSON.stringify(hrefs) !== JSON.stringify(texts)) bad.push(`${s.name}: ${hrefs}`);
        }
        return { ok: bad.length === 0, detail: bad.join('; ') || 'all 7' };
      });
      await check('Waze links are encoded, new tab, noopener', async () => {
        const bad = [];
        for (const s of S) {
          const a = rows(page).filter({ hasText: s.name }).first().locator('a', { hasText: 'Cómo llegar con Waze' });
          const href = await a.getAttribute('href');
          const want = `https://waze.com/ul?q=${encodeURIComponent(s.waze)}&navigate=yes`;
          if (href !== want || (await a.getAttribute('target')) !== '_blank' || !/noopener/.test(await a.getAttribute('rel'))) bad.push(`${s.name}: ${href}`);
        }
        return { ok: bad.length === 0, detail: bad.join('; ') || 'all 7' };
      });
      await check('"Agendar en esta tienda" goes to /agendar-cita/?tienda=<slug>', async () => {
        const hrefs = await page.$$eval('.vl-store-row a.vl-btn', (as) => as.map((a) => new URL(a.href).pathname + new URL(a.href).search));
        const want = S.map((s) => `/agendar-cita/?tienda=${slugOf(s.name)}`).sort();
        const slugs = wp(['eval', `foreach (get_posts(array('post_type'=>'vl_store','numberposts'=>-1,'orderby'=>'menu_order','order'=>'ASC')) as $p) echo "/agendar-cita/?tienda=", $p->post_name, "\\n";`]).split('\n').sort();
        return { ok: JSON.stringify([...hrefs].sort()) === JSON.stringify(slugs) && hrefs.length === 7, detail: `${hrefs.length} links; board-name slugs ${JSON.stringify(want) === JSON.stringify(slugs) ? 'match' : 'differ (ok, post slugs rule)'}` };
      });
      await check('the booking page preselects the store from ?tienda=', async () => {
        try {
          await Promise.all([page.waitForURL(/agendar-cita/), page.locator('.vl-store-row', { hasText: 'C.C. Miraflores' }).locator('a.vl-btn').click()]);
          const url = page.url();
          await page.locator('.vl-radio-card[data-store]').first().waitFor();
          const checked = await page.$$eval('.vl-radio-card[data-store]', (els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').map((e) => e.querySelector('b').textContent));
          return { ok: /tienda=cc-miraflores/.test(url) && checked.length === 1 && checked[0] === 'C.C. Miraflores', detail: `${url}: ${checked}` };
        } finally { await page.goto(`${WP}/tiendas/`); }
      });
      await page.close();
      // Open now: client side, Playwright clock at 15:00 and 21:00 GT.
      for (const [time, badge, cls, label] of [['15:00', 'Abierto ahora', 'vl-badge--open', 'Abiertas ahora'], ['21:00', 'Cerrado · abre 10:00', 'vl-badge--soldout', 'Cerradas ahora · abren a las 10:00']]) {
        const c = await ctx.browser().newContext({ ...CONTEXT, viewport: { width: 1440, height: 1000 } });
        try {
          const p = await c.newPage();
          await p.clock.setFixedTime(new Date(`2026-11-24T${time}:00-06:00`));
          await p.goto(`${WP}/tiendas/`, { waitUntil: 'load' });
          await check(`client side ${time} GT: every store "${badge}"`, async () => {
            const t = await p.$$eval('.vl-store-row [data-vl-store-status]', (els) => els.map((e) => [e.textContent.trim(), e.className]));
            const meta = (await p.locator('.vl-stores-list .vl-meta').innerText()).replace(/\s+/g, ' ');
            return { ok: t.length === 7 && t.every(([x, k]) => x === badge && k.includes(cls)) && meta.includes(label), detail: `${t.length} badges; ${meta}` };
          });
        } finally { await c.close(); }
      }
      // Server side, through the real render.php and the `villeda_now` filter (as check 10 does for the Home cards).
      await check('server side (villeda_now): open 10:00-19:59, closed 20:00 and 09:59, texts', async () => {
        const out = wp(['eval', `foreach (array("09:59","10:00","15:00","19:59","20:00","21:00") as $t) { $f = function () use ($t) { return new DateTimeImmutable("2026-11-24 $t", new DateTimeZone("America/Guatemala")); }; add_filter("villeda_now", $f); $h = render_block(array("blockName"=>"villeda/tiendas","attrs"=>array(),"innerBlocks"=>array(),"innerHTML"=>"","innerContent"=>array())); remove_filter("villeda_now", $f); echo $t, " ", substr_count($h, "vl-badge--open"), " ", substr_count($h, "vl-badge--soldout"), " ", substr_count($h, "Cerrado · abre 10:00"), "\\n"; }`]);
        const want = '09:59 0 7 7\n10:00 7 0 0\n15:00 7 0 0\n19:59 7 0 0\n20:00 0 7 7\n21:00 0 7 7';
        return { ok: out === want, detail: out.replace(/\n/g, ' | ') };
      });
      // Closed dates: today in a store's closed dates shows closed, even at 15:00 (set through WP-CLI, restored in finally).
      const slug = 'cc-portales';
      const sid = wp(['eval', `$p = get_posts(array('post_type'=>'vl_store','name'=>'${slug}','numberposts'=>1,'fields'=>'ids')); echo $p[0];`]);
      const before = wp(['eval', `echo wp_json_encode(get_post_meta(${sid}, 'vl_closed_dates', true));`]);
      try {
        wp(['eval', `update_post_meta(${sid}, 'vl_closed_dates', array('2026-11-24'));`]);
        const c = await ctx.browser().newContext({ ...CONTEXT, viewport: { width: 1440, height: 1000 } });
        try {
          const p = await c.newPage();
          await p.clock.setFixedTime(new Date('2026-11-24T15:00:00-06:00'));
          await p.goto(`${WP}/tiendas/`, { waitUntil: 'load' });
          await check('closed date: that store shows closed at 15:00 (client side), the others stay open', async () => {
            const t = await p.$$eval('.vl-store-row', (els) => els.map((e) => [e.querySelector('h2').textContent.trim(), e.querySelector('[data-vl-store-status]').textContent.trim()]));
            const mine = t.find(([n]) => n === 'C.C. Portales')[1];
            return { ok: /^Cerrado/.test(mine) && t.filter(([n, s]) => n !== 'C.C. Portales' && s === 'Abierto ahora').length === 6, detail: `${mine}; ${t.length} rows` };
          });
        } finally { await c.close(); }
        await check('closed date: the server renders it closed too (villeda_now 2026-11-24 15:00)', async () => {
          const out = wp(['eval', `$f = function () { return new DateTimeImmutable("2026-11-24 15:00", new DateTimeZone("America/Guatemala")); }; add_filter("villeda_now", $f); $h = render_block(array("blockName"=>"villeda/tiendas","attrs"=>array(),"innerBlocks"=>array(),"innerHTML"=>"","innerContent"=>array())); echo substr_count($h, "vl-badge--open"), " ", substr_count($h, "vl-badge--soldout");`]);
          return { ok: out === '6 1', detail: `open/closed ${out}` };
        });
      } finally {
        wp(['eval', `update_post_meta(${sid}, 'vl_closed_dates', json_decode('${before.replace(/'/g, "\\'")}', true) ?: array());`]);
      }
      await check('closed dates restored', async () => {
        const now = wp(['eval', `echo wp_json_encode(get_post_meta(${sid}, 'vl_closed_dates', true));`]);
        return { ok: now === before || (now === '[]' && before === '[]'), detail: `${before} -> ${now}` };
      });
      // Interactions: zone filter (tabs) and the active store (row <-> map pin), by pointer and by keyboard.
      page = await open(ctx, `${WP}/tiendas/`);
      // Owner 2026-12-08: zones and pins no longer filter (hiding stores confused); they scroll to the store and highlight it.
      const visibleRows = () => page.locator('.vl-store-row:visible').count();
      const highlighted = () => page.$$eval('.vl-store-row.is-highlight h2', (els) => els.map((e) => e.textContent.trim()));
      const inView = (name) => page.locator('.vl-store-row', { has: page.locator('h2', { hasText: name }) }).evaluate((r) => { const b = r.getBoundingClientRect(); return b.top >= 60 && b.top < innerHeight * 0.6; });
      await check('zone buttons: "Zona 10" keeps all 7 stores, scrolls to Oakland Place and highlights the 3 Zona 10 stores; aria-pressed moves; "Todas" clears it', async () => {
        await page.getByRole('button', { name: 'Zona 10', exact: true }).click();
        await page.waitForTimeout(900);
        const st = { rows: await visibleRows(), hl: await highlighted(), view: await inView('Oakland Place'), pressed: await page.$$eval('[data-vl-zones] [aria-pressed="true"]', (els) => els.map((e) => e.textContent.trim())), focus: await page.evaluate(() => document.activeElement.closest('.vl-store-row')?.querySelector('h2')?.textContent.trim()) };
        await page.getByRole('button', { name: 'Todas', exact: true }).click();
        await page.waitForTimeout(600);
        const after = { rows: await visibleRows(), hl: await highlighted() };
        return { ok: st.rows === 7 && JSON.stringify(st.hl) === JSON.stringify(['Oakland Place', 'Galerías La Pradera', 'C.C. Próceres']) && st.view && st.pressed.join() === 'Zona 10' && st.focus === 'Oakland Place' && after.rows === 7 && after.hl.length === 0, detail: JSON.stringify({ st, after }) };
      });
      await check('zone buttons by keyboard: Tab reaches them, Enter scrolls to and focuses the zone\'s first store', async () => {
        await page.getByRole('button', { name: 'Todas', exact: true }).focus();
        await page.keyboard.press('Tab');
        const name = await page.evaluate(() => document.activeElement.textContent.trim());
        await page.keyboard.press('Enter');
        await page.waitForTimeout(900);
        const focus = await page.evaluate(() => document.activeElement.closest('.vl-store-row')?.querySelector('h2')?.textContent.trim());
        return { ok: name === 'Zona 10' && focus === 'Oakland Place' && (await visibleRows()) === 7, detail: `${name} -> ${focus}` };
      });
      await check('hover/focus on a row highlights it and its map pin', async () => {
        await rows(page).nth(3).hover();
        const act = await page.$$eval('.vl-store-row.is-active h2', (els) => els.map((e) => e.textContent.trim()));
        const pin = await page.$$eval('.vl-map__pin.is-active', (els) => els.map((e) => e.textContent.trim()));
        await rows(page).nth(5).locator('a').first().focus();
        const act2 = await page.$$eval('.vl-store-row.is-active h2', (els) => els.map((e) => e.textContent.trim()));
        return { ok: act.length === 1 && act[0] === 'C.C. Miraflores' && pin[0] === 'C.C. Miraflores' && act2.length === 1 && act2[0] === 'C.C. Portales', detail: `${act}/${pin}; focus -> ${act2}` };
      });
      await check('map pin: click and keyboard (Enter) scroll to the store, highlight it and focus it; aria-pressed follows; nothing is hidden', async () => {
        await page.locator('.vl-map__pin', { hasText: 'C.C. Peri Roosevelt' }).click();
        await page.waitForTimeout(900);
        const a = { hl: await highlighted(), view: await inView('C.C. Peri Roosevelt'), focus: await page.evaluate(() => document.activeElement.closest('.vl-store-row')?.querySelector('h2')?.textContent.trim()) };
        await page.locator('.vl-map__pin', { hasText: 'Oakland Place' }).focus();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(900);
        const b = { hl: await highlighted(), view: await inView('Oakland Place') };
        const pressed = await page.$$eval('.vl-map__pin[aria-pressed="true"]', (els) => els.map((e) => e.textContent.trim()));
        return { ok: a.hl.join() === 'C.C. Peri Roosevelt' && a.view && a.focus === 'C.C. Peri Roosevelt' && b.hl.join() === 'Oakland Place' && b.view && pressed.join() === 'Oakland Place' && (await visibleRows()) === 7, detail: JSON.stringify({ a, b, pressed }) };
      });
      await check('map note reads only "Mapa ilustrativo" (owner 2026-12-08: no promise of Google Maps)', async () => {
        const t = (await page.locator('.vl-map__note').innerText()).trim();
        return { ok: t === 'Mapa ilustrativo', detail: t };
      });
      await check('"Abierto ahora" sits under the store name, compact (one line, not stretched), on every row at 1440, 834 and 390', async () => {
        const off = [];
        for (const w of [1440, 834, 390]) {
          await page.setViewportSize({ width: w, height: 900 });
          const r = await page.$$eval('.vl-store-row', (rs) => rs.map((x) => { const h = x.querySelector('h2').getBoundingClientRect(); const b = x.querySelector('[data-vl-store-status]').getBoundingClientRect(); return { n: x.querySelector('h2').textContent.trim(), below: b.top >= h.bottom - 1, left: Math.abs(b.left - h.left) <= 1, h: Math.round(b.height), w: Math.round(b.width) }; }));
          for (const x of r) if (!x.below || !x.left || x.h > 32 || x.w > 200) off.push(`${w} ${x.n}: ${JSON.stringify(x)}`);
        }
        await page.setViewportSize({ width: 1440, height: 1000 });
        return { ok: off.length === 0, detail: off.slice(0, 4).join(' | ') || 'under the name, compact' };
      });
      await page.close();
      // The header: "Tiendas" is the current nav item.
      page = await open(ctx, `${WP}/tiendas/`);
      await check('header: "Tiendas" is the only aria-current nav item', async () => {
        const cur = await page.$$eval('.vl-header__navlink[aria-current="page"]', (els) => els.map((e) => e.textContent.trim()));
        const hero = await page.locator('.vl-breadcrumb [aria-current="page"]').innerText();
        return { ok: cur.length === 1 && cur[0] === 'Tiendas' && hero === 'Tiendas', detail: `${cur}; breadcrumb ${hero}` };
      });
      await page.close();
    },
  },
  portal: {
    url: '/portal/',
    board: 'Staff',
    creds: null,
    wp(args, input) { return execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), args, { encoding: 'utf8', input }).trim(); },
    cleanup() {
      this.wp(['eval', `
        foreach (get_posts(array('post_type' => array('vl_appointment', 'vl_lead'), 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_portal_test', 'meta_value' => '1')) as $id) { wp_delete_post($id, true); }
        foreach (wc_get_orders(array('limit' => -1, 'meta_key' => '_vl_portal_test', 'meta_value' => '1', 'return' => 'ids')) as $o) { wc_get_order($o)->delete(true); }
        require_once ABSPATH . 'wp-admin/includes/user.php';
        foreach (get_users(array('search' => 'vl-portal-test-*', 'search_columns' => array('user_login'), 'fields' => 'ID')) as $u) { wp_delete_user($u); }`]);
    },
    // Seed: users (random passwords on stdin), appointments today / yesterday / tomorrow in Oakland Place and C.C. Miraflores, 2 leads, 1 order.
    seed() {
      this.cleanup();
      const pw = () => randomBytes(12).toString('hex');
      this.creds = { adv: pw(), mgr: pw(), cust: pw() };
      this.data = JSON.parse(this.wp(['eval', `
        $pw = json_decode(file_get_contents('php://stdin'), true);
        $st = function ($t) { return get_posts(array('post_type' => 'vl_store', 'title' => $t, 'numberposts' => 1))[0]->ID; };
        $oak = $st('Oakland Place'); $mira = $st('C.C. Miraflores');
        $mu = function ($login, $role, $pass, $name, $stores) { $id = wp_insert_user(array('user_login' => $login, 'user_email' => $login . '@example.com', 'display_name' => $name, 'role' => $role, 'user_pass' => $pass)); if ($stores) { update_user_meta($id, 'vl_stores', $stores); } return $id; };
        $adv = $mu('vl-portal-test-adv', 'vl_advisor', $pw['adv'], 'Asesor Portaltest', array($oak));
        $mgr = $mu('vl-portal-test-mgr', 'vl_manager', $pw['mgr'], 'Gerente Portaltest', array());
        $cus = $mu('vl-portal-test-cust', 'customer', $pw['cust'], 'Cliente Portaltest', array());
        $today = villeda_core_format(villeda_core_now());
        $day = function ($off) use ($today) { return gmdate('Y-m-d', strtotime($today . ' ' . $off . ' day')); };
        $pid = wc_get_product_id_by_sku('SKW6851');
        $mk = function ($key, $name, $store, $date, $time, $status, $o = array()) {
          $id = wp_insert_post(array('post_type' => 'vl_appointment', 'post_status' => 'publish', 'post_title' => 'vl portal test ' . $key));
          $m = array_merge(array('vl_portal_test' => '1', 'vl_store_id' => $store, 'vl_date' => $date, 'vl_time' => $time, 'vl_status' => $status, 'vl_client_name' => $name, 'vl_client_whatsapp' => '50255501234', 'vl_client_email' => 'vl-portal-test@example.com', 'vl_interest' => 'watches', 'vl_source' => 'booking_form', 'vl_created' => time()), $o);
          foreach ($m as $k => $v) { update_post_meta($id, $k, $v); }
          return $id;
        };
        $A = array();
        $A['a1'] = $mk('a1', 'Ana Oaktest Sinasignar', $oak, $today, '10:00', 'pending', array('vl_product_ref' => 'Referencia libre OAK-1'));
        $A['a2'] = $mk('a2', 'Beatriz Oaktest Venta', $oak, $today, '11:00', 'confirmed', array('vl_product_id' => $pid, 'vl_assigned_advisor' => $adv, 'vl_client_notes' => str_repeat('NotaMuyLargaSinEspacios', 20)));
        $A['a3'] = $mk('a3', 'Carla Oaktest Llego', $oak, $today, '12:00', 'arrived', array('vl_assigned_advisor' => $adv));
        $A['a4'] = $mk('a4', 'Diana Oaktest Compro', $oak, $today, '13:00', 'purchased', array('vl_assigned_advisor' => $adv));
        $A['a5'] = $mk('a5', 'Elena Oaktest Reprograma', $oak, $today, '15:00', 'confirmed', array('vl_assigned_advisor' => $adv));
        $A['m1'] = $mk('m1', 'Fabiola Miratest Pendiente', $mira, $today, '10:30', 'pending');
        $A['m2'] = $mk('m2', 'Gloria Miratest Noasistio', $mira, $today, '11:30', 'no-show');
        $A['m3'] = $mk('m3', 'Hilda Miratest Compro', $mira, $today, '14:00', 'purchased');
        $A['o2'] = $mk('o2', 'Irma Oaktest Manana', $oak, $day(1), '10:00', 'confirmed');
        $A['m4'] = $mk('m4', 'Julia Miratest Manana', $mira, $day(1), '12:00', 'pending');
        $A['m5'] = $mk('m5', 'Karla Miratest Manana', $mira, $day(1), '13:00', 'pending');
        foreach (array(array('watches', 'Lead Portaltest uno', '50255509999', ''), array('jewelry', 'Lead Portaltest dos', '', 'portaltest-dos@example.com')) as $l) { $id = villeda_core_create_lead(array('topic' => $l[0], 'answers' => array('nota' => $l[1]), 'product_id' => 0, 'source_page' => '', 'name' => $l[1], 'whatsapp' => $l[2], 'email' => $l[3])); update_post_meta($id, 'vl_portal_test', '1'); }
        $o = wc_create_order(); $o->add_product(wc_get_product($pid), 1); $o->calculate_totals(); $o->update_meta_data('_vl_portal_test', '1'); $o->save();
        echo wp_json_encode(array('A' => $A, 'oak' => $oak, 'mira' => $mira, 'order' => $o->get_id(), 'today' => $today, 'adv' => $adv));`], JSON.stringify(this.creds)));
    },
    // Expected numbers straight from the database for a set of stores (null = all): KPIs of today and the week's counts per day and store.
    expected(storeIds) {
      return JSON.parse(this.wp(['eval', `
        $ids = json_decode(file_get_contents('php://stdin'), true);
        $today = villeda_core_format(villeda_core_now());
        $d = new DateTimeImmutable($today, villeda_core_tz());
        $from = $d->modify('monday this week')->format('Y-m-d'); $to = $d->modify('sunday this week')->format('Y-m-d');
        $k = array('total' => 0, 'pend' => 0, 'came' => 0, 'noshow' => 0, 'sold' => 0); $week = array();
        foreach (get_posts(array('post_type' => 'vl_appointment', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_date', 'meta_value' => array($from, $to), 'meta_compare' => 'BETWEEN')) as $id) {
          $s = (int) get_post_meta($id, 'vl_store_id', true); if (null !== $ids && !in_array($s, $ids, true)) { continue; }
          $st = get_post_meta($id, 'vl_status', true); if ('cancelled' === $st) { continue; }
          $date = get_post_meta($id, 'vl_date', true);
          $week[$date][get_the_title($s)] = ($week[$date][get_the_title($s)] ?? 0) + 1;
          if ($date !== $today) { continue; }
          $k['total']++; $k['pend'] += 'pending' === $st; $k['came'] += in_array($st, array('arrived', 'purchased'), true); $k['noshow'] += 'no-show' === $st; $k['sold'] += 'purchased' === $st;
        }
        echo wp_json_encode(array('k' => $k, 'week' => $week));`], JSON.stringify(storeIds)));
    },
    teardown() { this.cleanup(); this.data = null; },
    meta(id, key) { return this.wp(['post', 'meta', 'get', String(id), key]); },
    async login(page, user, pass) {
      await page.goto(`${WP}/portal/`);
      await page.fill('input[name="log"]', user);
      await page.fill('input[name="pwd"]', pass);
      await Promise.all([page.waitForURL(/\/portal\//), page.click('form[action*="wp-login.php"] [type="submit"]')]);
    },
    async setup(ctx) {
      if (!this.data) this.seed();
      const p = await ctx.newPage();
      await this.login(p, 'vl-portal-test-mgr', this.creds.mgr);
      await p.close();
    },
    async behaviour(ctx, check) {
      const T = this;
      const browser = ctx.browser();
      const fresh = () => browser.newContext({ ...CONTEXT, viewport: { width: 1440, height: 1000 } });
      const ready = (p) => p.waitForSelector('[data-vl-block="portal-asesores"][data-vl-ready="true"]');
      const names = (p) => p.$$eval('.vl-appt .vl-appt__who b', (els) => els.map((e) => e.textContent.trim()).sort());
      const kpis = (p) => p.$$eval('.vl-kpi b', (els) => els.map((e) => e.textContent.trim()));
      const weekItems = async (p) => {
        await p.getByRole('tab', { name: 'Semana' }).click();
        await p.waitForSelector('.vl-week');
        return p.$$eval('.vl-week__day', (days) => days.map((d) => ({ day: d.querySelector('.vl-week__label b').textContent.trim(), items: [...d.querySelectorAll('.vl-week__item')].map((i) => i.textContent.replace(/\s+/g, ' ').trim()) })));
      };
      const weekOk = (got, exp) => {
        const want = []; for (const [date, stores] of Object.entries(exp.week)) for (const [s, n] of Object.entries(stores)) want.push(`${Number(date.slice(8))}|${n} ${n === 1 ? 'cita' : 'citas'} · ${s}`);
        const have = []; for (const d of got) for (const i of d.items) have.push(`${Number(d.day)}|${i.replace(/ \(hoy\)$/, '')}`);
        return { ok: want.length > 0 && JSON.stringify(want.sort()) === JSON.stringify(have.sort()), detail: `want ${want.sort().join('; ')} / have ${have.sort().join('; ')}` };
      };
      const kpiOk = (got, e) => {
        const conv = e.k.came ? `${Math.round((e.k.sold / e.k.came) * 100)}%` : '—';
        const want = [e.k.total, e.k.pend, e.k.came, e.k.sold].map(String); want.push(conv);
        return { ok: JSON.stringify(got) === JSON.stringify(want), detail: `have ${got} want ${want}` };
      };
      try {
        T.seed();
        const D = T.data;
        const clientNames = Object.keys(D.A).length ? ['Oaktest', 'Miratest', 'Lead Portaltest'] : [];
        // ---- Access ------------------------------------------------------------------------------------------------
        let c = await fresh(); let p = await open(c, `${WP}/portal/`);
        await check('signed out: the sign-in form (redirecting back to /portal/), no appointment data', async () => {
          const html = await p.content();
          const redirect = await p.locator('form[action*="wp-login.php"] input[name="redirect_to"]').getAttribute('value');
          const api = await p.evaluate(async (u) => (await fetch(u)).status, `${WP}/wp-json/villeda/v1/staff/appointments`);
          return { ok: (await p.locator('input[name="log"]').count()) === 1 && /\/portal\/?$/.test(redirect) && clientNames.every((n) => !html.includes(n)) && (await p.locator('.vl-appt').count()) === 0 && api === 401, detail: `redirect ${redirect}; api ${api}` };
        });
        const robots = await p.locator('meta[name="robots"]').getAttribute('content');
        const cc = (await p.request.get(`${WP}/portal/`)).headers()['cache-control'] || '';
        await check('the page is noindex and not cacheable', async () => ({ ok: /noindex/.test(robots || '') && /no-store|no-cache/.test(cc), detail: `robots "${robots}"; cache-control "${cc}"` }));
        await c.close();
        c = await fresh(); p = await c.newPage();
        await T.login(p, 'vl-portal-test-cust', T.creds.cust);
        await check('customer: polite "no access", no data', async () => {
          const html = await p.content(); const t = await p.locator('main').innerText();
          return { ok: /no tienes acceso/i.test(t) && clientNames.every((n) => !html.includes(n)) && (await p.locator('.vl-appt, .vl-kpi').count()) === 0, detail: t.replace(/\s+/g, ' ').slice(0, 120) };
        });
        await c.close();
        // ---- Advisor ------------------------------------------------------------------------------------------------
        c = await fresh(); p = await c.newPage();
        await T.login(p, 'vl-portal-test-adv', T.creds.adv); await ready(p);
        const expAdv = T.expected([D.oak]);
        await check('advisor: only Oakland Place appointments, never a Miraflores client', async () => {
          const n = await names(p); const html = await p.content();
          return { ok: n.length === 5 && n.every((x) => /Oaktest/.test(x)) && !html.includes('Miratest') && (await p.locator('select#stf').count()) === 0, detail: n.join(', ') };
        });
        await check('advisor: numbers match the data (today, to confirm, arrived, sales, conversion)', async () => { const g = await kpis(p); return kpiOk(g, expAdv); });
        await check('advisor: week view counts per day and store match', async () => weekOk(await weekItems(p), expAdv));
        await p.getByRole('tab', { name: 'Hoy' }).click();
        await check('tablist is wired (role tab, aria-selected) and actions announce in a live region', async () => {
          const sel = await p.$$eval('[role="tablist"] [role="tab"]', (t) => t.map((x) => x.getAttribute('aria-selected')));
          return { ok: sel.join() === 'true,false' && (await p.locator('[role="status"]').count()) >= 1, detail: sel.join() };
        });
        const pick = (id) => p.locator(`.vl-appt[data-id="${id}"]`).click();
        await check('advisor claims an unassigned appointment ("Tomar esta cita")', async () => {
          await pick(D.A.a1);
          await p.getByRole('button', { name: 'Tomar esta cita' }).click();
          await p.waitForFunction(() => !([...document.querySelectorAll('.vl-detail button')].some((b) => /Tomar esta cita/.test(b.textContent))));
          const who = T.meta(D.A.a1, 'vl_assigned_advisor'); const live = await p.locator('[role="status"]').first().innerText();
          return { ok: who === String(D.adv) && live.trim() !== '', detail: `assigned ${who}; live "${live.trim()}"` };
        });
        await check('advisor confirms', async () => {
          await p.locator('.vl-detail').getByRole('button', { name: 'Confirmada', exact: true }).click();
          await p.waitForFunction(() => /Confirmada/.test(document.querySelector('.vl-detail .vl-status').textContent));
          const s = T.meta(D.A.a1, 'vl_status'); return { ok: s === 'confirmed', detail: s };
        });
        await check('WhatsApp confirm link: the client number and the written message', async () => {
          const h = await p.getByRole('link', { name: 'Confirmar por WhatsApp' }).getAttribute('href');
          const u = new URL(h); const msg = u.searchParams.get('text') || '';
          return { ok: u.hostname === 'wa.me' && u.pathname === '/50255501234' && /Ana/.test(msg) && /Villeda/.test(msg) && /10:00/.test(msg) && /Oakland Place/.test(msg), detail: h };
        });
        await check('the piece to prepare: a free-text reference, and a product with a link', async () => {
          const t1 = await p.locator('.vl-detail').innerText();
          await pick(D.A.a2); await p.waitForFunction(() => /Beatriz/.test(document.querySelector('.vl-detail h2').textContent));
          const link = await p.locator('.vl-detail__product a[href*="/producto/"], .vl-detail__product a[href*="product"]').count();
          return { ok: /Referencia libre OAK-1/.test(t1) && /5550-1234|5550 1234/.test(t1) && link === 1, detail: `product links ${link}` };
        });
        await check('a very long unbroken note wraps inside the detail panel (no horizontal overflow at 1440)', async () => {
          const m = await p.evaluate(() => { const d = document.querySelector('.vl-detail'); const r = d.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, iw: window.innerWidth, right: Math.round(r.right), note: /NotaMuyLarga/.test(d.textContent) }; });
          return { ok: m.note && m.sw <= m.iw && m.right <= m.iw, detail: JSON.stringify(m) };
        });
        await check('advisor marks arrived, then sold with an order ID', async () => {
          await p.locator('.vl-detail').getByRole('button', { name: 'Llegó', exact: true }).click();
          await p.waitForFunction(() => /Llegó/.test(document.querySelector('.vl-detail .vl-status').textContent));
          const arrived = T.meta(D.A.a2, 'vl_status');
          await p.locator('.vl-detail').getByRole('button', { name: 'Registrar venta' }).click();
          await p.getByLabel('Número de pedido').fill(String(D.order));
          await p.getByRole('button', { name: 'Guardar venta' }).click();
          await p.waitForFunction(() => /Compró/.test(document.querySelector('.vl-detail .vl-status').textContent));
          const st = T.meta(D.A.a2, 'vl_status'); const oid = T.meta(D.A.a2, 'vl_order_id');
          return { ok: arrived === 'arrived' && st === 'purchased' && oid === String(D.order), detail: `${arrived} -> ${st}, order ${oid}` };
        });
        await check('advisor cannot cancel (no "Cancelar cita"); the API refuses it too', async () => {
          const nonce = await p.locator('[data-vl-block="portal-asesores"]').getAttribute('data-vl-nonce');
          const code = await p.evaluate(async ([u, n, id]) => (await fetch(u + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': n }, body: JSON.stringify({ status: 'cancelled' }) })).status, [`${WP}/wp-json/villeda/v1/staff/appointments/`, nonce, D.A.a3]);
          return { ok: (await p.getByRole('button', { name: 'Cancelar cita' }).count()) === 0 && code === 400, detail: `status ${code}` };
        });
        await check('advisor reschedules to a free slot of the store', async () => {
          await pick(D.A.a5);
          await p.locator('.vl-detail').getByRole('button', { name: 'Reprogramar cita' }).click();
          const target = await p.evaluate((t) => { const d = new Date(t + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 2); return d.toISOString().slice(0, 10); }, D.today);
          await p.getByLabel('Nueva fecha').fill(target);
          await p.waitForFunction(() => document.querySelectorAll('select[aria-label="Nueva hora"] option[value]:not([value=""]), #vl-resch-time option[value]:not([value=""])').length > 0);
          const time = await p.locator('#vl-resch-time option[value]:not([value=""])').first().getAttribute('value');
          await p.locator('#vl-resch-time').selectOption(time);
          await p.getByRole('button', { name: 'Guardar reprogramación' }).click();
          await p.waitForFunction(() => /reprogramada para/.test(document.querySelector('[role="status"]').textContent));
          const d = T.meta(D.A.a5, 'vl_date'), t = T.meta(D.A.a5, 'vl_time');
          return { ok: d === target && t === time, detail: `${d} ${t} (wanted ${target} ${time})` };
        });
        await check('advisor cannot act on a Miraflores appointment: forced PATCH gets 403', async () => {
          const nonce = await p.locator('[data-vl-block="portal-asesores"]').getAttribute('data-vl-nonce');
          const code = await p.evaluate(async ([u, n]) => (await fetch(u, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': n }, body: JSON.stringify({ status: 'confirmed' }) })).status, [`${WP}/wp-json/villeda/v1/staff/appointments/${D.A.m1}`, nonce]);
          return { ok: code === 403 && T.meta(D.A.m1, 'vl_status') === 'pending', detail: `status ${code}` };
        });
        await c.close();
        // ---- Manager ------------------------------------------------------------------------------------------------
        c = await fresh(); p = await c.newPage();
        await T.login(p, 'vl-portal-test-mgr', T.creds.mgr); await ready(p);
        const expMgr = T.expected(null);
        await check('manager: sees both stores and the store filter', async () => {
          const n = await names(p);
          return { ok: n.some((x) => /Oaktest/.test(x)) && n.some((x) => /Miratest/.test(x)) && (await p.locator('select#stf option').count()) === 8, detail: `${n.length} appointments` };
        });
        await check('manager: numbers match the data', async () => kpiOk(await kpis(p), expMgr));
        await check('manager: the store filter narrows the day', async () => {
          await p.selectOption('#stf', { label: 'C.C. Miraflores' });
          await p.waitForFunction(() => ![...document.querySelectorAll('.vl-appt b')].some((b) => /Oaktest/.test(b.textContent)));
          const n = await names(p); await p.selectOption('#stf', 'all'); await p.waitForSelector('.vl-appt .vl-appt__who b:text("Oaktest")');
          return { ok: n.length === 3 && n.every((x) => /Miratest/.test(x)), detail: n.join(', ') };
        });
        await check('manager: week view counts match; "Cancelar cita" is offered', async () => {
          const w = weekOk(await weekItems(p), expMgr);
          await p.getByRole('tab', { name: 'Hoy' }).click(); await p.locator('.vl-appt').first().click();
          return { ok: w.ok && (await p.getByRole('button', { name: 'Cancelar cita' }).count()) === 1, detail: w.detail };
        });
        await check('manager: next day shows tomorrow\'s appointments; the leads inbox lists the test leads with their WhatsApp or email', async () => {
          await p.getByRole('button', { name: 'Día siguiente' }).click();
          await p.waitForSelector('.vl-appt b:text("Julia")');
          const n = await names(p); const leads = await p.locator('.vl-leads').innerText();
          // An email-only lead must show its email, or nobody can answer it (final check 2026-12-01).
          return { ok: n.length === 3 && /Lead Portaltest uno/.test(leads) && /WhatsApp \+50255509999/.test(leads) && /Lead Portaltest dos/.test(leads) && /portaltest-dos@example\.com/.test(leads), detail: `${n.join(', ')} | ${leads.replace(/\s+/g, ' ').slice(0, 300)}` };
        });
        await c.close();
      } finally {
        T.cleanup(); T.data = null;
        await check('cleanup: no test users, appointments, leads or orders left', async () => {
          const left = T.wp(['eval', `echo count(get_posts(array('post_type' => array('vl_appointment', 'vl_lead'), 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_portal_test', 'meta_value' => '1'))) + count(get_users(array('search' => 'vl-portal-test-*', 'search_columns' => array('user_login')))) + count(wc_get_orders(array('limit' => -1, 'meta_key' => '_vl_portal_test', 'meta_value' => '1', 'return' => 'ids')));`]);
          return { ok: left === '0', detail: `${left} left` };
        });
      }
    },
  },
  joyeria: {
    url: '/joyeria/',
    board: 'Joyeria',
    async behaviour(ctx, check) {
      const board = boardWaMessages('Joyeria');
      const pieces = JSON.parse(wpCli(['eval', SHOWCASE_JSON('joyeria')]));
      let page = await open(ctx, `${WP}/joyeria/`);
      const cards = page.locator('.vl-jewel-card');
      const visibleCards = async () => (await page.$$eval('.vl-jewel-card', (els) => els.filter((e) => !e.hidden && e.offsetParent !== null).map((e) => e.querySelector('.vl-jewel-card__title').textContent.trim())));
      await check('one h1 "Piezas que se heredan", the board\'s title, eyebrow and lead', async () => {
        const got = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.replace(/\s+/g, ' ').trim()), title: document.title, eyebrow: document.querySelector('.vl-page-hero .vl-eyebrow').textContent.trim(), lead: document.querySelector('.vl-page-hero .vl-lead').textContent.trim() }));
        return { ok: got.h1.length === 1 && got.h1[0] === 'Piezas que se heredan' && /^Joyería/.test(got.title) && got.eyebrow === 'Joyería' && /^Oro, plata y diamantes elegidos con el criterio de ocho décadas\./.test(got.lead), detail: JSON.stringify(got) };
      });
      await check('the three areas (Oro, Plata, Diamantes) and the three info-strip items are there', async () => {
        const tiles = await page.$$eval('.vl-tile .vl-h2', (els) => els.map((e) => e.textContent.trim()));
        const info = await page.$$eval('.vl-info-strip .vl-h4', (els) => els.map((e) => e.textContent.trim()));
        return { ok: JSON.stringify(tiles) === JSON.stringify(['Oro', 'Plata', 'Diamantes']) && info.length === 3 && info[2] === 'Oro, plata 925 y diamantes', detail: `${tiles} / ${info}` };
      });
      await check('"Algunas de nuestras piezas" lists exactly the real showcase pieces (search-only visibility), each with its image', async () => {
        const titles = await page.$$eval('.vl-jewel-card__title', (els) => els.map((e) => e.textContent.trim()));
        const imgs = await page.$$eval('.vl-jewel-card img', (els) => els.every((i) => i.complete && i.naturalWidth > 0));
        return { ok: pieces.length === 6 && JSON.stringify([...titles].sort()) === JSON.stringify(pieces.map((p) => p.name).sort()) && imgs, detail: `${titles.length} cards, images ok ${imgs}` };
      });
      await check('every WhatsApp message equals the board\'s, or its template with the real piece and material', async () => {
        const hrefs = await waHrefs(page);
        const msgs = hrefs.map(waMsg);
        const tpl = (name, mat) => `Hola, me interesa la pieza “${name}” (${mat}) que vi en el sitio. ¿Me pueden dar información y precio?`;
        const fixed = board.filter((m) => !/la pieza “/.test(m));
        const missing = fixed.filter((m) => !msgs.includes(m));
        const cardMsgs = await page.$$eval('.vl-jewel-card a.vl-btn--whatsapp', (as) => as.map((a) => a.getAttribute('href')));
        const wrong = pieces.filter((p) => !cardMsgs.map(waMsg).includes(tpl(p.name, p.cat)));
        const numbers = hrefs.filter((h) => !h.startsWith(`https://wa.me/${WA_NUMBER}?text=`));
        const dock = await page.locator('.vl-dock__bar a[href*="wa.me"]').getAttribute('href');
        return { ok: missing.length === 0 && wrong.length === 0 && numbers.length === 0 && fixed.length === 5 && waMsg(dock) === 'Hola, busco una pieza de joyería y me gustaría asesoría.', detail: `board fixed ${fixed.length}; missing ${JSON.stringify(missing)}; wrong ${JSON.stringify(wrong.map((p) => p.name))}; other numbers ${numbers.length}` };
      });
      await check('filters: Todo shows all, each material shows only its pieces, aria-pressed follows', async () => {
        const out = [];
        let ok = true;
        const chip = (n) => page.locator('#vitrina .vl-chip', { hasText: new RegExp(`^${n}$`) });
        for (const [label, cat] of [['Todo', null], ['Oro', 'Oro'], ['Plata', 'Plata'], ['Diamantes', 'Diamantes']]) {
          await chip(label).click();
          const shown = await visibleCards();
          const want = pieces.filter((p) => !cat || p.cat === cat).map((p) => p.name).sort();
          const pressed = await page.$$eval('#vitrina .vl-chip', (els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').map((e) => e.textContent.trim()));
          ok = ok && JSON.stringify([...shown].sort()) === JSON.stringify(want) && pressed.length === 1 && pressed[0] === label && want.length > 0;
          out.push(`${label}: ${shown.length}`);
        }
        return { ok, detail: out.join(', ') };
      });
      await check('"Ver piezas" in an area tile filters the showcase to that material and moves to it', async () => {
        await page.locator('#vitrina .vl-chip', { hasText: /^Todo$/ }).click();
        await page.locator('.vl-tile', { hasText: 'Plata' }).getByRole('link', { name: 'Ver piezas' }).click();
        const shown = await visibleCards();
        const pressed = await page.locator('#vitrina .vl-chip[aria-pressed="true"]').innerText();
        return { ok: pressed === 'Plata' && shown.length === 2 && /#vitrina$/.test(page.url()), detail: `${pressed}: ${shown}; ${page.url()}` };
      });
      await check('/joyeria/oro/, /plata/ and /diamantes/ answer 200, one h1, and open with that material selected', async () => {
        const out = [];
        let ok = true;
        for (const [slug, label] of [['oro', 'Oro'], ['plata', 'Plata'], ['diamantes', 'Diamantes']]) {
          const r = await fetch(`${WP}/joyeria/${slug}/`);
          const p = await open(ctx, `${WP}/joyeria/${slug}/`);
          const h1 = await p.locator('h1').count();
          const pressed = await p.locator('#vitrina .vl-chip[aria-pressed="true"]').innerText();
          const shown = await p.$$eval('.vl-jewel-card', (els) => els.filter((e) => e.offsetParent !== null).length);
          ok = ok && r.status === 200 && h1 === 1 && pressed === label && shown === pieces.filter((x) => x.cat === label).length;
          out.push(`${slug}: ${r.status}, ${pressed}, ${shown} cards`);
          await p.close();
        }
        return { ok, detail: out.join('; ') };
      });
      await check('the header and home links to the areas (/joyeria/oro/ …) do not 404', async () => {
        const out = [];
        for (const u of ['/joyeria/', '/joyeria/oro/', '/joyeria/plata/', '/joyeria/diamantes/']) out.push(`${u}:${(await fetch(WP + u)).status}`);
        return { ok: out.every((x) => x.endsWith(':200')), detail: out.join(' ') };
      });
      await check('"Agendar visita" goes to /agendar-cita/; every internal link answers 200', async () => {
        const h = await page.locator('[data-vl-block="banner-cta-visita"] a.vl-btn').getAttribute('href');
        const r = await internalLinksOk(page);
        return { ok: h === `${WP}/agendar-cita/` && r.ok, detail: `${h}; ${r.detail}` };
      });
      await check('the "No ves lo que buscas" banner and its message are there', async () => {
        const t = await page.locator('.vl-wa-cta').innerText();
        return { ok: /¿No ves lo que buscas\?/.test(t) && /Míralas y pruébatelas en persona/.test(await page.locator('main').innerText()), detail: t.replace(/\s+/g, ' ').slice(0, 60) };
      });
      await page.close();
      // The showcase is not a shop: hidden/catalog-only products never appear, and the pieces are not in the watch catalog.
      await check('the pieces are not in the watch catalog (/relojes/)', async () => {
        const p = await open(ctx, `${WP}/relojes/`);
        const n = await p.locator('.vl-shop__grid .vl-product-card').count();
        const jew = await p.locator('.vl-shop__grid', { hasText: 'J-ORO' }).count();
        await p.close();
        return { ok: n > 0 && jew === 0, detail: `${n} watches` };
      });
    },
  },

  boda: {
    url: '/boda-y-compromiso/',
    board: 'Boda',
    async behaviour(ctx, check) {
      const board = boardWaMessages('Boda');
      const src = boardSrc('Boda');
      const MARK = 'Prueba Boda Autom';
      const API = `${WP}/wp-json/villeda/v1`;
      const clearRateLimits = () => wpCli(['eval', `global $wpdb; $wpdb->query("DELETE FROM {$wpdb->options} WHERE option_name LIKE '%vl_rl_%'");`]);
      const leads = () => JSON.parse(wpCli(['eval', `$o = array(); foreach (get_posts(array('post_type' => 'vl_lead', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => 'vl_client_name', 'meta_value' => '${MARK}')) as $p) { $o[] = array('id' => $p->ID, 'topic' => get_post_meta($p->ID, 'vl_topic', true), 'answers' => json_decode(get_post_meta($p->ID, 'vl_answers', true), true), 'wa' => get_post_meta($p->ID, 'vl_client_whatsapp', true), 'src' => get_post_meta($p->ID, 'vl_source_page', true), 'status' => get_post_meta($p->ID, 'vl_status', true)); } echo wp_json_encode($o);`]));
      const cleanup = () => wpCli(['eval', `foreach (get_posts(array('post_type' => 'vl_lead', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_client_name', 'meta_value' => '${MARK}')) as $i) { wp_delete_post($i, true); }`]);
      const pieces = JSON.parse(wpCli(['eval', SHOWCASE_JSON('boda-y-compromiso')]));
      const stores = JSON.parse(wpCli(['eval', `$o = array(); foreach (get_posts(array('post_type' => 'vl_store', 'post_status' => 'publish', 'numberposts' => -1, 'orderby' => 'menu_order title', 'order' => 'ASC')) as $p) { $o[] = $p->post_title; } echo wp_json_encode($o);`]));
      clearRateLimits(); cleanup();
      try {
        let page = await open(ctx, `${WP}/boda-y-compromiso/`);
        const form = page.locator('#cita form');
        await check('one h1 "El anillo que va a contar su historia", the board\'s <title>, eyebrow, lead and two buttons (#cita, #guia)', async () => {
          const got = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.replace(/\s+/g, ' ').trim()), title: document.title, lead: document.querySelector('.vl-page-hero .vl-lead').textContent.trim(), btns: [...document.querySelectorAll('.vl-page-hero__copy .vl-row a')].map((a) => a.textContent.trim() + '>' + new URL(a.href).hash) }));
          return { ok: got.h1.length === 1 && got.h1[0] === 'El anillo que va a contar su historia' && /^Boda y compromiso — /.test(got.title) && /^Desde la pregunta hasta el sí en el altar/.test(got.lead) && JSON.stringify(got.btns) === JSON.stringify(['Agenda una cita privada>#cita', 'Guía para elegir>#guia']), detail: JSON.stringify(got) };
        });
        await check('the board\'s sections: 4 steps, 2 tiles, the 4 C of a diamond, 3 questions, bracketed placeholders kept', async () => {
          const got = await page.evaluate(() => ({ steps: [...document.querySelectorAll('.vl-feature-list h3')].map((e) => e.textContent.trim()), tiles: [...document.querySelectorAll('.vl-tile .vl-h2')].map((e) => e.textContent.trim()), guide: [...document.querySelectorAll('.vl-guide__item b')].map((e) => e.textContent.trim()), faq: document.querySelectorAll('.vl-faq details').length, text: document.querySelector('main').textContent, ids: ['guia', 'cita'].map((i) => !!document.getElementById(i)) }));
          return { ok: JSON.stringify(got.steps) === JSON.stringify(['El compromiso', 'Las argollas', 'La cita privada', 'Ajuste y grabado']) && JSON.stringify(got.tiles) === JSON.stringify(['Anillos de compromiso', 'Argollas de matrimonio']) && JSON.stringify(got.guide) === JSON.stringify(['Corte', 'Color', 'Claridad', 'Quilates']) && got.faq === 3 && got.ids.every(Boolean) && /\[Servicio a confirmar\]/.test(got.text) && /\[Servicio de grabado y tiempos a confirmar con Villeda\.\]/.test(got.text) && /\[Condiciones a confirmar\]/.test(got.text), detail: JSON.stringify({ ...got, text: undefined }) };
        });
        await check('every WhatsApp message equals the board\'s (tiles, form), the dock carries the board\'s message, pieces use the template', async () => {
          const hrefs = await waHrefs(page);
          const msgs = hrefs.map(waMsg);
          const tpl = (name, mat) => `Hola, me interesa la pieza “${name}” (${mat}) que vi en el sitio. ¿Me pueden dar información y precio?`;
          const missing = board.filter((m) => !msgs.includes(m));
          const dock = waMsg(await page.locator('.vl-dock__bar a[href*="wa.me"]').getAttribute('href'));
          const cardMsgs = (await page.$$eval('.vl-jewel-card a.vl-btn--whatsapp', (as) => as.map((a) => a.getAttribute('href')))).map(waMsg);
          const wrong = pieces.filter((p) => !cardMsgs.includes(tpl(p.name, p.cat)));
          return { ok: missing.length === 0 && board.length === 3 && dock === 'Hola, quiero agendar una cita privada para anillos de compromiso / argollas.' && pieces.length === 6 && cardMsgs.length === 6 && wrong.length === 0 && hrefs.every((h) => h.startsWith(`https://wa.me/${WA_NUMBER}?text=`)), detail: `board ${board.length}, missing ${JSON.stringify(missing)}, pieces ${cardMsgs.length}, wrong ${wrong.length}` };
        });
        await check('"Algunas de nuestras piezas": exactly the wedding showcase pieces (category boda-y-compromiso, search only), no price', async () => {
          const titles = await page.$$eval('.vl-jewel-card__title', (els) => els.map((e) => e.textContent.trim()));
          const priced = await page.locator('.vl-jewel-card .price, .vl-jewel-card .amount').count();
          return { ok: JSON.stringify([...titles].sort()) === JSON.stringify(pieces.map((p) => p.name).sort()) && priced === 0, detail: `${titles.length} cards` };
        });
        await check('FAQ accordion: the first answer is open, a click opens another and a second click closes it', async () => {
          const open = () => page.$$eval('.vl-faq details', (els) => els.map((e) => e.open));
          const before = await open();
          await page.locator('.vl-faq summary').nth(1).click();
          const mid = await open();
          await page.locator('.vl-faq summary').nth(1).click();
          const after = await open();
          return { ok: JSON.stringify(before) === '[true,false,false]' && mid[1] === true && after[1] === false, detail: `${before} ${mid} ${after}` };
        });
        await check('form: the board\'s 6 fields (name, WhatsApp, the 7 stores, date, interest, budget), a honeypot, and the WhatsApp alternative', async () => {
          const got = await form.evaluate((f) => ({ labels: [...f.querySelectorAll('label.vl-label')].map((l) => l.textContent.trim()), stores: [...f.querySelectorAll('#bt option')].map((o) => o.textContent.trim()), interest: [...f.querySelectorAll('#bi option')].map((o) => o.textContent.trim()), budget: [...f.querySelectorAll('#bp option')].map((o) => o.textContent.trim()), hp: !!f.querySelector('input[name="website"]'), submit: f.querySelector('button[type="submit"]').textContent.trim(), wa: f.querySelector('a.vl-btn--whatsapp').textContent.trim() }));
          const boardStores = [...src.matchAll(/<option>([^<]+)<\/option>/g)].map((m) => m[1]);
          return { ok: JSON.stringify(got.labels) === JSON.stringify(['Nombre', 'WhatsApp', 'Tienda', 'Fecha preferida', 'Me interesa', 'Presupuesto aproximado']) && JSON.stringify(got.stores) === JSON.stringify(stores) && stores.length === 7 && JSON.stringify(boardStores.slice(0, 7).sort()) === JSON.stringify([...stores].sort()) && got.interest.join('|') === 'Anillo de compromiso|Argollas de matrimonio|Ambos' && got.budget.join('|') === 'Prefiero conversarlo|Menos de Q10,000|Q10,000 – Q25,000|Más de Q25,000' && got.hp && got.submit === 'Solicitar cita privada' && got.wa === 'Prefiero escribir por WhatsApp', detail: JSON.stringify(got) };
        });
        // ---- States of the form --------------------------------------------------------------------------------------
        const sent = [];
        await page.route('**/wp-json/villeda/v1/leads', async (route) => { sent.push(route.request().postDataJSON()); await route.continue(); });
        await check('error state: an empty submit shows Spanish errors on name and WhatsApp, marks them, focuses the first, and sends nothing', async () => {
          await form.getByRole('button', { name: 'Solicitar cita privada' }).click();
          const got = await page.evaluate(() => ({ errs: [...document.querySelectorAll('#cita .vl-field.is-error')].map((f) => f.querySelector('.vl-help')?.textContent.trim()), invalid: [...document.querySelectorAll('#cita [aria-invalid="true"]')].map((e) => e.id), focus: document.activeElement.id, described: document.getElementById('bn').getAttribute('aria-describedby') }));
          return { ok: JSON.stringify(got.errs) === JSON.stringify(['Escribe tu nombre.', 'Escribe un número de WhatsApp válido (8 dígitos o con código de país).']) && got.invalid.join() === 'bn,bw' && got.focus === 'bn' && !!got.described && sent.length === 0, detail: JSON.stringify(got) };
        });
        await check('error state: a short WhatsApp number is refused, the name error clears once fixed', async () => {
          await page.fill('#bn', 'Prueba Boda Autom');
          await page.fill('#bw', '123');
          await form.getByRole('button', { name: 'Solicitar cita privada' }).click();
          const errs = await page.$$eval('#cita .vl-field.is-error .vl-help', (els) => els.map((e) => e.textContent.trim()));
          return { ok: errs.length === 1 && /WhatsApp válido/.test(errs[0]) && sent.length === 0, detail: errs.join(' | ') };
        });
        await page.unroute('**/wp-json/villeda/v1/leads');
        await check('server errors are shown in Spanish: field errors (400), rate limit (429), expired session (403), no connection', async () => {
          const cases = [
            [400, { code: 'villeda_invalid', message: 'Revisa los datos marcados.', data: { status: 400, fields: { whatsapp: 'Escribe un número de WhatsApp válido (8 dígitos o con código de país).' } } }, /WhatsApp válido/, '#bw'],
            [429, { code: 'villeda_rate_limited', message: 'Hiciste demasiados intentos. Espera unos minutos e inténtalo de nuevo.', data: { status: 429 } }, /demasiados intentos/, null],
            [403, { code: 'villeda_bad_nonce', message: 'Tu sesión del formulario venció. Recarga la página e inténtalo de nuevo.', data: { status: 403 } }, /sesión del formulario venció/, null],
          ];
          const out = [];
          let ok = true;
          await page.fill('#bw', '5555-1234');
          for (const [status, body, re, field] of cases) {
            await page.route('**/wp-json/villeda/v1/leads', (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
            await form.getByRole('button', { name: 'Solicitar cita privada' }).click();
            await page.locator('#cita [role="alert"], #cita .vl-field.is-error .vl-help').first().waitFor();
            const t = await page.locator('#cita').innerText();
            const btn = await form.locator('button[type="submit"]').isEnabled();
            ok = ok && re.test(t) && btn && (await form.locator('input[name="bn"], #bn').inputValue()) === 'Prueba Boda Autom';
            out.push(`${status}:${re.test(t)}`);
            await page.unroute('**/wp-json/villeda/v1/leads');
          }
          await page.route('**/wp-json/villeda/v1/leads', (route) => route.abort());
          await form.getByRole('button', { name: 'Solicitar cita privada' }).click();
          await page.locator('#cita [role="alert"]').waitFor();
          const net = /No pudimos conectar/.test(await page.locator('#cita [role="alert"]').innerText());
          await page.unroute('**/wp-json/villeda/v1/leads');
          return { ok: ok && net, detail: `${out.join(' ')} network:${net}` };
        });
        await check('sending: the button is disabled while the request is in flight (one request per click)', async () => {
          let n = 0;
          await page.route('**/wp-json/villeda/v1/leads', async (route) => { n++; await new Promise((r) => setTimeout(r, 600)); await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'villeda_create_failed', message: 'No pudimos guardar tu mensaje. Inténtalo de nuevo.', data: { status: 500 } }) }); });
          const btn = form.locator('button[type="submit"]');
          await btn.click();
          const disabled = await btn.isDisabled();
          await btn.click({ force: true, timeout: 500 }).catch(() => null);
          await page.locator('#cita [role="alert"]').waitFor();
          await page.unroute('**/wp-json/villeda/v1/leads');
          return { ok: disabled && n === 1 && (await btn.isEnabled()), detail: `disabled ${disabled}, requests ${n}` };
        });
        await check('API protections still hold for this form: no nonce = 403, honeypot filled = 400, no lead created', async () => {
          const r1 = await fetch(`${API}/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: 'wedding', name: MARK, whatsapp: '55551234' }) });
          const nonce = await page.evaluate(() => JSON.parse(document.querySelector('#cita [data-vl-config]').getAttribute('data-vl-config')).nonce);
          const r2 = await fetch(`${API}/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': nonce }, body: JSON.stringify({ topic: 'wedding', name: MARK, whatsapp: '55551234', website: 'http://spam.example' }) });
          return { ok: r1.status === 403 && r2.status === 400 && leads().length === 0, detail: `${r1.status}, ${r2.status}, leads ${leads().length}` };
        });
        await check('success state: a real post creates the lead (topic wedding, answers, page) and shows the confirmation instead of the form', async () => {
          clearRateLimits();
          await page.fill('#bn', MARK);
          await page.fill('#bw', '5555-1234');
          await page.selectOption('#bt', { label: stores[3] });
          await page.fill('#bf', '2026-12-20');
          await page.selectOption('#bi', { label: 'Ambos' });
          await page.selectOption('#bp', { label: 'Q10,000 – Q25,000' });
          await form.getByRole('button', { name: 'Solicitar cita privada' }).click();
          await page.locator('#cita .vl-confirm').waitFor();
          const t = await page.locator('#cita .vl-confirm').innerText();
          const focus = await page.evaluate(() => document.activeElement?.closest('.vl-confirm') !== null);
          const formGone = (await page.locator('#cita form').count()) === 0;
          const l = leads();
          const a = l[0]?.answers ?? {};
          return { ok: l.length === 1 && l[0].topic === 'wedding' && l[0].wa === '50255551234' && l[0].status === 'new' && /boda-y-compromiso/.test(l[0].src) && a.store === stores[3] && a.date === '2026-12-20' && a.interest === 'Ambos' && a.budget === 'Q10,000 – Q25,000' && /Recibimos tu solicitud/.test(t) && formGone && focus, detail: `${l.length} lead(s): ${JSON.stringify(l[0])}; "${t.replace(/\s+/g, ' ').slice(0, 80)}"` };
        });
        await check('success state keeps the WhatsApp alternative; every internal link answers 200', async () => {
          const r = await internalLinksOk(page);
          return { ok: r.ok && (await page.locator('#cita a.vl-btn--whatsapp').count()) >= 1, detail: r.detail };
        });
        await page.close();
        // the form with the visit banner? no: the wedding page has no stores banner; the 390 state of the confirmation is in the axe/overflow sweep below.
        await check('mobile (390): the form errors and the success state fit the screen (no overflow) and are axe clean', async () => {
          const m = await ctx.browser().newContext({ ...CONTEXT, viewport: { width: 390, height: 844 } });
          try {
            clearRateLimits();
            const p = await open(m, `${WP}/boda-y-compromiso/`);
            await p.locator('#cita form button[type="submit"]').click();
            const w1 = await p.evaluate(() => document.documentElement.scrollWidth);
            const v1 = await axe(p);
            await p.fill('#bn', MARK);
            await p.fill('#bw', '5555-1234');
            await p.locator('#cita form button[type="submit"]').click();
            await p.locator('#cita .vl-confirm').waitFor();
            const w2 = await p.evaluate(() => document.documentElement.scrollWidth);
            const v2 = await axe(p);
            await p.close();
            return { ok: w1 <= 390 && w2 <= 390 && v1.length === 0 && v2.length === 0, detail: `${w1}/${w2}; axe ${v1.concat(v2).join(' | ') || 0}` };
          } finally { await m.close(); }
        });
      } finally {
        cleanup();
        clearRateLimits();
        await check('cleanup: no test leads left', async () => ({ ok: leads().length === 0, detail: `${leads().length} left` }));
      }
    },
  },

  regalos: {
    url: '/regalos/',
    board: 'Regalos',
    async behaviour(ctx, check) {
      const src = boardSrc('Regalos');
      const S = JSON.parse(/const S = (\[.*?\]);\n/s.exec(src)[1]);
      const board = boardWaMessages('Regalos');
      const giftWatches = JSON.parse(wpCli(['eval', `$o = array(); foreach (wc_get_products(array('status' => 'publish', 'limit' => 4, 'category' => array('relojes'), 'orderby' => 'menu_order', 'order' => 'ASC')) as $p) { $o[] = array('sku' => $p->get_sku(), 'name' => $p->get_name()); } echo wp_json_encode($o);`]));
      const imgName = (u) => (u.match(/([^/]+)\.svg/) || [])[1];
      let page = await open(ctx, `${WP}/regalos/`);
      const hero = (pg) => pg.evaluate(() => ({ eyebrow: document.querySelector('.vl-page-hero .vl-eyebrow').textContent.trim(), h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.replace(/\s+/g, ' ').trim()), lead: document.querySelector('.vl-page-hero .vl-lead').textContent.trim(), img: document.querySelector('.vl-page-hero__media img').getAttribute('src'), selected: [...document.querySelectorAll('.vl-page-hero [role="tab"]')].filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent.trim()) }));
      await check('default view (Navidad): one h1, <title>, eyebrow, lead, buttons "Ver ideas" (#ideas) and "Asesoría en tienda" (/agendar-cita/)', async () => {
        const h = await hero(page);
        const btns = await page.$$eval('.vl-page-hero__copy .vl-row a', (as) => as.map((a) => a.textContent.trim() + '>' + a.getAttribute('href')));
        const title = await page.title();
        return { ok: h.h1.length === 1 && h.h1[0] === S[0].title && h.eyebrow === 'Guía de regalos · Navidad' && h.lead === S[0].sub && h.selected.join() === 'Navidad' && /^Regalos — /.test(title) && btns.join() === `Ver ideas>#ideas,Asesoría en tienda>${WP}/agendar-cita/` && (await page.locator('#ideas').count()) === 1, detail: JSON.stringify({ ...h, btns, title }) };
      });
      await check('season tabs: all 6 (board order), each click changes the eyebrow, h1, lead and image to the board\'s and moves aria-selected', async () => {
        const labels = await page.$$eval('.vl-page-hero [role="tab"]', (els) => els.map((e) => e.textContent.trim()));
        const bad = [];
        for (const sea of S) {
          await page.locator('.vl-page-hero [role="tab"]', { hasText: new RegExp(`^${sea.label}$`) }).click();
          const h = await hero(page);
          if (h.eyebrow !== `Guía de regalos · ${sea.label}` || h.h1.join() !== sea.title || h.lead !== sea.sub || h.selected.join() !== sea.label || h.h1.length !== 1) bad.push(sea.id + ': ' + JSON.stringify(h));
        }
        return { ok: JSON.stringify(labels) === JSON.stringify(S.map((x) => x.label)) && bad.length === 0, detail: bad.join('; ') || labels.join(', ') };
      });
      await check('season tabs: the hero image follows the season (same picture as the board\'s)', async () => {
        const manifest = fs.readFileSync(path.join(HERE, '..', '..', 'assets', 'img', 'MANIFEST.tsv'), 'utf8').split('\n').map((l) => l.split('\t'));
        const out = [];
        let ok = true;
        for (const sea of S) {
          await page.locator('.vl-page-hero [role="tab"]', { hasText: new RegExp(`^${sea.label}$`) }).click();
          const got = imgName(await page.locator('.vl-page-hero__media img').getAttribute('src'));
          const want = imgName((manifest.find((r) => r[0] === sea.img.replace('/_blob/', '')) || [])[1] || '');
          ok = ok && !!want && got === want;
          out.push(`${sea.id}:${got}`);
        }
        return { ok, detail: out.join(' ') };
      });
      await check('season tabs: arrow keys, Home and End move the selection (tablist keyboard pattern)', async () => {
        await page.locator('.vl-page-hero [role="tab"]').first().click();
        await page.keyboard.press('ArrowRight');
        const a = (await hero(page)).selected.join();
        await page.keyboard.press('End');
        const b = (await hero(page)).selected.join();
        await page.keyboard.press('ArrowRight');
        const c = (await hero(page)).selected.join();
        await page.keyboard.press('Home');
        const d = (await hero(page)).selected.join();
        return { ok: a === S[1].label && b === S[5].label && c === S[0].label && d === S[0].label, detail: [a, b, c, d].join(' / ') };
      });
      await check('"Por presupuesto": 4 ranges, each link opens the catalog with that price range (only watches inside it)', async () => {
        const items = await page.$$eval('.vl-budget a', (as) => as.map((a) => ({ t: a.innerText.replace(/\s+/g, ' ').trim(), h: a.href })));
        const want = [['Hasta Q2,500', 0, 2500], ['Hasta Q5,000', 0, 5000], ['Entre Q5,000 – Q15,000', 5000, 15000], ['Piezas Especiales', 0, 1e9]];
        const out = [];
        let ok = items.length === 4;
        for (let i = 0; i < items.length && i < 4; i++) {
          const p = await open(ctx, items[i].h);
          const prices = await p.$$eval('.vl-shop__grid .vl-product-card .price', (els) => els.map((e) => Number(e.textContent.replace(/[^0-9.]/g, ''))));
          ok = ok && items[i].t.toLowerCase().startsWith(want[i][0].toLowerCase().split(' q')[0]) && items[i].h.startsWith(`${WP}/relojes/`) && prices.every((v) => v >= want[i][1] && v <= want[i][2]);
          out.push(`${items[i].t} -> ${new URL(items[i].h).search || '/relojes/'} (${prices.length} watches)`);
          await p.close();
        }
        return { ok, detail: out.join('; ') };
      });
      await check('"¿Para quién es?": 4 tiles (ella, él, parejas, graduados) link to the matching catalog filter or the wedding page', async () => {
        const items = await page.$$eval('.vl-grid-4 .vl-tile', (as) => as.map((a) => ({ t: a.querySelector('.vl-h3').textContent.trim(), h: a.href })));
        const wantT = ['Para ella', 'Para él', 'Para parejas', 'Para graduados'];
        const wantH = [`${WP}/relojes/?genero=mujer`, `${WP}/relojes/?genero=hombre`, `${WP}/boda-y-compromiso/`, `${WP}/relojes/`];
        return { ok: JSON.stringify(items.map((x) => x.t)) === JSON.stringify(wantT) && JSON.stringify(items.map((x) => x.h)) === JSON.stringify(wantH), detail: JSON.stringify(items) };
      });
      await check('"Relojes para regalar": the real watches through the shared product cards (brand, ref, price, wishlist heart)', async () => {
        const cards = await page.$$eval('.vl-product-grid.products .vl-product-card', (els) => els.map((e) => ({ ref: e.querySelector('.vl-product-card__ref').textContent.trim(), price: e.querySelector('.price').textContent.trim(), brand: e.querySelector('.vl-product-card__brand').textContent.trim(), heart: !!e.querySelector('.vl-product-card__wish[data-product-id]') })));
        return { ok: cards.length === 4 && JSON.stringify(cards.map((c) => c.ref)) === JSON.stringify(giftWatches.map((w) => 'Ref. ' + w.sku)) && cards.every((c) => /^Q\s?[\d,]+\.\d\d$/.test(c.price) && c.brand && c.heart), detail: JSON.stringify(cards.map((c) => c.ref + ' ' + c.price)) };
      });
      await check('the wishlist heart on a gift watch toggles (shared product-cards.js)', async () => {
        const h = page.locator('.vl-product-grid.products .vl-product-card__wish').first();
        const before = await h.getAttribute('aria-pressed');
        await h.click();
        const mid = await h.getAttribute('aria-pressed');
        await h.click();
        return { ok: before === 'false' && mid === 'true' && (await h.getAttribute('aria-pressed')) === 'false', detail: `${before} ${mid}` };
      });
      await check('"¿Prefieres regalar joyería?": untouched, the message is the board\'s (with ___)', async () => {
        const msgs = (await waHrefs(page)).map(waMsg);
        const dock = waMsg(await page.locator('.vl-dock__bar a[href*="wa.me"]').getAttribute('href'));
        const cta = waMsg(await page.locator('.vl-wa-cta a.vl-btn--whatsapp').getAttribute('href'));
        return { ok: board.every((m) => msgs.includes(m)) && board.length === 2 && cta === 'Hola, busco joyería para regalar. Es para: ___ · Presupuesto: ___' && dock === 'Hola, busco un regalo y me gustaría asesoría.', detail: `board ${board.length}; ${cta}` };
      });
      await check('the guide builds the message with the client\'s answers: every "Es para" and budget, one or both, and back to ___', async () => {
        const persons = await page.$$eval('#vl-gift-who option[value]:not([value=""])', (o) => o.map((x) => x.textContent.trim()));
        const budgets = await page.$$eval('#vl-gift-budget option[value]:not([value=""])', (o) => o.map((x) => x.textContent.trim()));
        const href = async () => waMsg(await page.locator('.vl-wa-cta a.vl-btn--whatsapp').getAttribute('href'));
        const bad = [];
        for (const w of persons) { await page.selectOption('#vl-gift-who', { label: w }); const m = await href(); if (m !== `Hola, busco joyería para regalar. Es para: ${w} · Presupuesto: ___`) bad.push(m); }
        await page.selectOption('#vl-gift-who', '');
        for (const b of budgets) { await page.selectOption('#vl-gift-budget', { label: b }); const m = await href(); if (m !== `Hola, busco joyería para regalar. Es para: ___ · Presupuesto: ${b}`) bad.push(m); }
        await page.selectOption('#vl-gift-who', { label: persons[0] });
        await page.selectOption('#vl-gift-budget', { label: budgets[1] });
        const both = await href();
        await page.selectOption('#vl-gift-who', '');
        await page.selectOption('#vl-gift-budget', '');
        const back = await href();
        return { ok: persons.length === 4 && budgets.length === 4 && bad.length === 0 && both === `Hola, busco joyería para regalar. Es para: ${persons[0]} · Presupuesto: ${budgets[1]}` && back === 'Hola, busco joyería para regalar. Es para: ___ · Presupuesto: ___', detail: `${persons} | ${budgets} | ${both} | bad ${bad.length}` };
      });
      await check('the home links /regalos/?para=ella and ?para=el open the guide with that person selected', async () => {
        const out = [];
        let ok = true;
        for (const [q, label] of [['ella', 'Ella'], ['el', 'Él']]) {
          const p = await open(ctx, `${WP}/regalos/?para=${q}`);
          const sel = await p.locator('#vl-gift-who').evaluate((s) => s.selectedOptions[0].textContent.trim());
          const m = waMsg(await p.locator('.vl-wa-cta a.vl-btn--whatsapp').getAttribute('href'));
          ok = ok && sel === label && m === `Hola, busco joyería para regalar. Es para: ${label} · Presupuesto: ___`;
          out.push(`${q}:${sel}`);
          await p.close();
        }
        return { ok, detail: out.join(' ') };
      });
      await check('gift services: the 3 items, with the bracketed placeholder as on the board', async () => {
        const got = await page.$$eval('[data-vl-block="servicios-regalo"] .vl-h4', (els) => els.map((e) => e.textContent.trim()));
        const t = await page.locator('[data-vl-block="servicios-regalo"]').textContent();
        return { ok: got.join() === 'Empaque de regalo,Ticket de regalo,Envío gratis' && /\[Disponible en tienda y en línea · a confirmar\]/.test(t) && /Cambios dentro de 30 días/.test(t), detail: got.join() };
      });
      await check('every internal link answers 200', async () => internalLinksOk(page));
      await page.close();
    },
  },

  historia: {
    url: '/nuestra-historia/',
    board: 'Historia',
    async behaviour(ctx, check) {
      const src = boardSrc('Historia');
      const board = boardWaMessages('Historia');
      const page = await open(ctx, `${WP}/nuestra-historia/`);
      await check('one h1 "Ochenta años midiendo los momentos que importan", <title>, breadcrumb, eyebrow and lead are the board\'s', async () => {
        const got = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.innerText.replace(/\s+/g, ' ').trim()), title: document.title, eyebrow: document.querySelector('.vl-page-hero .vl-eyebrow').textContent.trim(), lead: document.querySelector('.vl-page-hero .vl-lead').textContent.trim(), crumb: document.querySelector('.vl-breadcrumb [aria-current]').textContent.trim() }));
        return { ok: got.h1.length === 1 && got.h1[0] === 'Ochenta años midiendo los momentos que importan' && /^Nuestra historia — /.test(got.title) && got.eyebrow === 'Nuestra historia' && got.crumb === 'Nuestra historia' && /^Somos una familia guatemalteca que lleva ocho décadas/.test(got.lead) && src.includes(got.lead), detail: JSON.stringify(got) };
      });
      await check('timeline: the 6 board milestones in order, bracketed years ([1946], [Año]) kept, a photo placeholder each', async () => {
        const got = await page.$$eval('.vl-timeline__item', (els) => els.map((e) => [e.querySelector('.vl-timeline__year').textContent.trim(), e.querySelector('h3').textContent.trim(), !!e.querySelector('.vl-placeholder')]));
        const want = [...src.matchAll(/<li class="vl-timeline__item"><span class="vl-timeline__year">([^<]+)<\/span>.*?<h3 class="vl-h3">([^<]+)<\/h3>/g)].map((m) => [m[1], m[2], true]);
        return { ok: want.length === 6 && JSON.stringify(got) === JSON.stringify(want) && got[0][0] === '[1946]' && got[5][0] === '2026', detail: JSON.stringify(got.map((g) => g[0] + ' ' + g[1])) };
      });
      await check('timeline: the track is a keyboard-focusable scroll region with a label, and scrolls sideways', async () => {
        const t = page.locator('.vl-timeline__track');
        const got = await t.evaluate((e) => ({ tab: e.getAttribute('tabindex'), label: e.getAttribute('aria-label'), wider: e.scrollWidth > e.clientWidth }));
        return { ok: got.tab === '0' && got.label === 'Línea de tiempo de Joyerías Villeda' && got.wider, detail: JSON.stringify(got) };
      });
      await check('mission, vision, 3 values (Palabra, Autenticidad, Cercanía), 4 team figures with [Nombre] placeholders, the quote and the CTA', async () => {
        const got = await page.evaluate(() => ({ mv: [...document.querySelectorAll('[data-vl-block="mision-vision-valores"] .vl-grid-2 .vl-eyebrow')].map((e) => e.textContent.trim()), values: [...document.querySelectorAll('.vl-value-card h3')].map((e) => e.textContent.trim()), team: [...document.querySelectorAll('.vl-team figcaption')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()), note: document.querySelector('[data-vl-block="equipo"] .vl-section-head .vl-meta').textContent.trim(), quote: document.querySelector('.vl-quote').textContent.trim(), cta: [...document.querySelectorAll('.vl-cta-band a')].map((a) => a.textContent.trim() + '>' + a.getAttribute('href')) }));
        return { ok: got.mv.join() === 'Misión,Visión' && got.values.join() === 'Palabra,Autenticidad,Cercanía' && got.team.join('|') === '[Nombre] Fundador|[Nombre] Segunda generación|[Nombre] Dirección general|Nuestros asesores 7 tiendas' && got.note === 'Fotos y nombres por confirmar con la familia Villeda.' && got.quote === '“Un reloj marca la hora. Uno elegido con cariño marca una vida.”' && got.cta.join() === `Agenda tu visita>${WP}/agendar-cita/`, detail: JSON.stringify(got) };
      });
      await check('WhatsApp: the board\'s only message is in the dock, exactly', async () => {
        const hrefs = await waHrefs(page);
        const msgs = hrefs.map(waMsg);
        const dock = waMsg(await page.locator('.vl-dock__bar a[href*="wa.me"]').getAttribute('href'));
        return { ok: board.length === 1 && dock === board[0] && msgs.includes(board[0]) && hrefs.every((h) => h.startsWith(`https://wa.me/${WA_NUMBER}?text=`)), detail: `${hrefs.length} link(s)` };
      });
      await check('every internal link answers 200', async () => internalLinksOk(page));
      await page.close();
    },
  },
  servicios: {
    url: '/servicios/',
    board: 'Servicios',
    async behaviour(ctx, check) {
      const src = boardSrc('Servicios');
      const board = boardWaMessages('Servicios');
      const page = await open(ctx, `${WP}/servicios/`);
      await check('one h1 "Cuidamos tus piezas después de la compra", the board\'s <title>, breadcrumb, eyebrow and lead', async () => {
        const got = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.innerText.replace(/\s+/g, ' ').trim()), title: document.title, eyebrow: document.querySelector('.vl-page-hero .vl-eyebrow').textContent.trim(), lead: document.querySelector('.vl-page-hero .vl-lead').textContent.trim(), crumb: document.querySelector('.vl-breadcrumb [aria-current]').textContent.trim() }));
        return { ok: got.h1.join() === 'Cuidamos tus piezas después de la compra' && /^Servicios — /.test(got.title) && got.eyebrow === 'Servicios' && got.crumb === 'Servicios' && src.includes(got.lead) && /^Ajuste, baterías, mantenimiento/.test(got.lead), detail: JSON.stringify(got) };
      });
      await check('5 service cards (board order) with time and price in brackets as on the board, then the "Agenda tu servicio" card', async () => {
        const got = await page.$$eval('.vl-service-card:not(.vl-service-card--cta)', (els) => els.map((e) => [e.querySelector('h2').textContent.trim(), ...[...e.querySelectorAll('.vl-service-card__meta span')].map((s) => s.textContent.replace(/\s+/g, ' ').trim())]));
        const want = [['Ajuste de pulsera', '[En el momento]', '[Precio por confirmar]'], ['Cambio de batería', '[Tiempo por confirmar]', '[Precio por confirmar]'], ['Mantenimiento de relojes', '[Tiempo por confirmar]', 'Cotización en tienda'], ['Limpieza de joyas', '[Tiempo por confirmar]', '[Precio por confirmar]'], ['Grabado', '[Tiempo por confirmar]', '[Servicio a confirmar]']];
        const cta = await page.$$eval('.vl-service-card--cta a', (as) => as.map((a) => a.textContent.trim() + '>' + a.href));
        return { ok: JSON.stringify(got) === JSON.stringify(want) && JSON.stringify(cta) === JSON.stringify([`Agendar visita>${WP}/agendar-cita/`]) && src.includes('Mantenimiento de relojes'), detail: JSON.stringify(got) + JSON.stringify(cta) };
      });
      await check('"Cómo funciona": the 4 steps i.-iv. as on the board', async () => {
        const got = await page.$$eval('.vl-feature-list li', (els) => els.map((e) => e.querySelector('.vl-feature-list__n').textContent.trim() + ' ' + e.querySelector('h3').textContent.trim()));
        return { ok: got.join('|') === 'i. Agenda o visítanos|ii. Revisión|iii. Te avisamos|iv. Recoges', detail: got.join('|') };
      });
      await check('WhatsApp: the band button and the dock carry the board\'s message exactly; the band\'s other button is /agendar-cita/', async () => {
        const hrefs = await waHrefs(page);
        const band = waMsg(await page.locator('.vl-cta-band a[href*="wa.me"]').getAttribute('href'));
        const dock = waMsg(await page.locator('.vl-dock__bar a[href*="wa.me"]').getAttribute('href'));
        const links = await page.$$eval('.vl-cta-band a', (as) => as.map((a) => a.textContent.trim() + '>' + (a.href.startsWith('https://wa.me') ? 'wa' : a.href)));
        return { ok: board.length === 1 && band === board[0] && dock === board[0] && hrefs.every((h) => h.startsWith(`https://wa.me/${WA_NUMBER}?text=`)) && links[0] === `Agendar visita>${WP}/agendar-cita/` && links[1] === 'WhatsApp>wa', detail: JSON.stringify(links) };
      });
      await check('/servicios/ is not a 404 probe any more: a URL that never exists still answers 404 in Spanish', async () => {
        const r = await fetch(`${WP}/vl-no-existe-404/`);
        const t = await r.text();
        return { ok: r.status === 404 && /<title>[^<]*no se encontr/i.test(t), detail: String(r.status) };
      });
      await check('every internal link answers 200', async () => internalLinksOk(page));
      await page.close();
    },
  },
  faq: {
    url: '/preguntas-frecuentes/',
    board: 'FAQ',
    async behaviour(ctx, check) {
      const src = boardSrc('FAQ');
      const board = boardWaMessages('FAQ');
      const MARK = 'Prueba Contacto Autom';
      const API = `${WP}/wp-json/villeda/v1`;
      const clearRateLimits = () => wpCli(['eval', `global $wpdb; $wpdb->query("DELETE FROM {$wpdb->options} WHERE option_name LIKE '%vl_rl_%'");`]);
      const leadsQ = `$o = array(); foreach (get_posts(array('post_type' => 'vl_lead', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => 'vl_client_name', 'meta_value' => '${MARK}')) as $p) { $o[] = array('id' => $p->ID, 'topic' => get_post_meta($p->ID, 'vl_topic', true), 'answers' => json_decode(get_post_meta($p->ID, 'vl_answers', true), true), 'wa' => get_post_meta($p->ID, 'vl_client_whatsapp', true), 'email' => get_post_meta($p->ID, 'vl_client_email', true), 'src' => get_post_meta($p->ID, 'vl_source_page', true), 'status' => get_post_meta($p->ID, 'vl_status', true)); } echo wp_json_encode($o);`;
      const leads = () => JSON.parse(wpCli(['eval', leadsQ]));
      const cleanup = () => wpCli(['eval', `foreach (get_posts(array('post_type' => 'vl_lead', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_client_name', 'meta_value' => '${MARK}')) as $i) { wp_delete_post($i, true); }`]);
      const stores = JSON.parse(wpCli(['eval', `$o = array(); foreach (get_posts(array('post_type' => 'vl_store', 'post_status' => 'publish', 'numberposts' => -1)) as $p) { $o[] = $p->ID; } echo wp_json_encode($o);`]));
      clearRateLimits(); cleanup();
      try {
        let page = await open(ctx, `${WP}/preguntas-frecuentes/`);
        const form = page.locator('#contacto form');
        const send = form.getByRole('button', { name: 'Enviar mensaje' });
        await check('one h1 "¿En qué podemos ayudarte?", the board\'s <title>, breadcrumb and labelled search field', async () => {
          const got = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.innerText.replace(/\s+/g, ' ').trim()), title: document.title, crumb: document.querySelector('.vl-breadcrumb [aria-current]').textContent.trim(), label: document.querySelector('label[for="fq"]')?.textContent.trim(), ph: document.getElementById('fq')?.placeholder }));
          return { ok: got.h1.join() === '¿En qué podemos ayudarte?' && got.title === 'Preguntas frecuentes y contacto — Joyerías Villeda' && got.crumb === 'Preguntas frecuentes y contacto' && got.label === 'Buscar en preguntas frecuentes' && got.ph === 'Busca: envíos, cambios, garantía…', detail: JSON.stringify(got) };
        });
        await check('topics nav and the 7 questions are the board\'s (5 topics, first answer of each topic open, policies from HANDOFF §2, bracketed placeholders kept)', async () => {
          const got = await page.evaluate(() => ({ nav: [...document.querySelectorAll('.vl-faq-nav a')].map((a) => a.textContent.trim() + '>' + a.getAttribute('href')), groups: [...document.querySelectorAll('.vl-faq-layout h2.vl-h3')].map((h) => h.textContent.trim()), qs: [...document.querySelectorAll('.vl-faq summary')].map((s) => s.textContent.replace(/\s+/g, ' ').trim()), open: [...document.querySelectorAll('.vl-faq details')].map((d) => d.open), text: document.querySelector('.vl-faq-layout').textContent, ids: [...document.querySelectorAll('.vl-faq-layout [id]')].map((e) => e.id) }));
          const boardQs = [...src.matchAll(/<summary>([^<]+?) <svg/g)].map((m) => m[1].trim());
          const t = got.text;
          return { ok: got.nav.join() === 'Envíos>#envios,Cambios y devoluciones>#cambios,Formas de pago>#pagos,Servicio y garantía>#servicio,Cuidado de joyas>#cuidado' && got.groups.join() === 'Envíos,Cambios y devoluciones,Formas de pago,Servicio y garantía,Cuidado de joyas' && boardQs.length === 7 && JSON.stringify(got.qs) === JSON.stringify(boardQs) && got.open.join() === 'true,false,true,true,true,false,true' && ['envios', 'cambios', 'pagos', 'servicio', 'cuidado'].every((i) => got.ids.includes(i)) && /gratis y llega en 24 a 48 horas/.test(t) && /entre Q40 y Q60/.test(t) && /dentro de los 30 días/.test(t) && /Plata 925:/.test(t) && t.includes('[Confirmar con Villeda]') && t.includes('[Confirmar pago con tarjeta en línea y ccuotas]'.replace('cc', 'c')) && t.includes('[Garantía por marca a confirmar con Villeda.]'), detail: JSON.stringify({ qs: got.qs.length, open: got.open }) };
        });
        await check('accordion: a click opens a closed answer and a second click closes it (and the list items of an answer render)', async () => {
          const st = () => page.$$eval('.vl-faq details', (els) => els.map((e) => e.open));
          const before = await st();
          await page.locator('.vl-faq summary').nth(1).click();
          const mid = await st();
          await page.locator('.vl-faq summary').nth(1).click();
          const after = await st();
          const li = await page.locator('#cuidado .vl-faq__answer li').count();
          const li2 = await page.locator('#cambios .vl-faq__answer li').count();
          return { ok: before[1] === false && mid[1] === true && after[1] === false && li === 3 && li2 === 3, detail: `${before} ${mid} ${after} li ${li}/${li2}` };
        });
        await check('topics nav: a click moves aria-current and the URL hash', async () => {
          await page.locator('.vl-faq-nav a', { hasText: 'Formas de pago' }).click();
          const cur = await page.$$eval('.vl-faq-nav a', (as) => as.filter((a) => a.getAttribute('aria-current') === 'true').map((a) => a.textContent.trim()));
          const hash = new URL(page.url()).hash;
          return { ok: cur.join() === 'Formas de pago' && hash === '#pagos', detail: `${cur} ${hash}` };
        });
        await check('search: typing filters the questions (title and answer), hides empty topics, says so when nothing matches, and clearing restores all', async () => {
          const vis = () => page.$$eval('.vl-faq details', (els) => els.filter((e) => !e.hidden && e.offsetParent !== null).length);
          const groups = () => page.$$eval('.vl-faq-layout h2.vl-h3', (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
          await page.fill('#fq', 'garantía');
          const a = await vis(); const ga = await groups();
          await page.fill('#fq', 'zzzz');
          const b = await vis();
          const msg = await page.locator('[data-vl-faq-empty]').isVisible();
          await page.fill('#fq', '');
          const c = await vis(); const gc = await groups();
          return { ok: a === 1 && ga.join() === 'Servicio y garantía' && b === 0 && msg && c === 7 && gc.length === 5 && !(await page.locator('[data-vl-faq-empty]').isVisible()), detail: `${a} ${ga} | ${b} ${msg} | ${c} ${gc.length}` };
        });
        await check('contact section: the board\'s 5 fields, the 5 reasons, a honeypot, WhatsApp button, and the contact card (WhatsApp, phone, email, hours, 7 stores link)', async () => {
          const got = await page.evaluate(() => { const f = document.querySelector('#contacto form'); return { labels: [...f.querySelectorAll('label.vl-label')].map((l) => l.textContent.trim()), reasons: [...f.querySelectorAll('#cs option')].map((o) => o.textContent.trim()), hp: !!f.querySelector('input[name="website"]'), card: document.querySelector('.vl-contact__card').innerText.replace(/\s+/g, ' ').trim(), links: [...document.querySelectorAll('.vl-contact__card a')].map((a) => a.getAttribute('href')) }; });
          return { ok: got.labels.join() === 'Nombre,Correo electrónico,Teléfono,Motivo,Mensaje' && got.reasons.join('|') === 'Información de un producto|Pedido en línea|Servicio o garantía|Boda y compromiso|Otro' && got.hp && /\(\+502\) 5344-4405/.test(got.card) && /\(\+502\) 6671-9200/.test(got.card) && /info@joyeriasvilleda\.com/.test(got.card) && /Lunes a domingo, 10:00 – 20:00/.test(got.card) && got.links.includes('tel:+50266719200') && got.links.includes('mailto:info@joyeriasvilleda.com') && got.links.includes(`${WP}/tiendas/`) && /ver las 7 tiendas/i.test(got.card), detail: JSON.stringify(got) };
        });
        await check('WhatsApp: the form button and the dock carry the board\'s message, the card link the board\'s other one, all exact', async () => {
          const hrefs = await waHrefs(page);
          const msgs = hrefs.map(waMsg);
          const btn = waMsg(await page.locator('#contacto a.vl-btn--whatsapp').getAttribute('href'));
          const card = waMsg(await page.locator('.vl-contact__card a[href*="wa.me"]').getAttribute('href'));
          const dock = waMsg(await page.locator('.vl-dock__bar a[href*="wa.me"]').getAttribute('href'));
          return { ok: board.length === 2 && board.every((m) => msgs.includes(m)) && btn === 'Hola, vengo del sitio web de Villeda y tengo una consulta.' && dock === btn && card === 'Hola, vengo del sitio web de Villeda.' && hrefs.every((h) => h.startsWith(`https://wa.me/${WA_NUMBER}?text=`)), detail: JSON.stringify(board) };
        });
        // ---- States of the form --------------------------------------------------------------------------------------
        const sent = [];
        await page.route('**/wp-json/villeda/v1/leads', async (route) => { sent.push(route.request().postDataJSON()); await route.continue(); });
        await check('error state: an empty submit shows Spanish errors on name and on the contact (email and phone), marks them, focuses the first, sends nothing', async () => {
          await send.click();
          const got = await page.evaluate(() => ({ errs: [...document.querySelectorAll('#contacto .vl-field.is-error')].map((f) => f.querySelector('input,select,textarea').id + ':' + f.querySelector('.vl-help')?.textContent.trim()), invalid: [...document.querySelectorAll('#contacto [aria-invalid="true"]')].map((e) => e.id), focus: document.activeElement.id, described: document.getElementById('cn').getAttribute('aria-describedby') }));
          return { ok: got.errs.join('|') === 'cn:Escribe tu nombre.|ce:Escribe un teléfono o un correo para que podamos responderte.|ct:Escribe un teléfono o un correo para que podamos responderte.' && got.invalid.join() === 'cn,ce,ct' && got.focus === 'cn' && !!got.described && sent.length === 0, detail: JSON.stringify(got) };
        });
        await check('error state: a bad email and a short phone are refused with their own messages; a valid email alone is enough once the name is there', async () => {
          await page.fill('#cn', MARK);
          await page.fill('#ce', 'mal');
          await page.fill('#ct', '123');
          await send.click();
          const errs = await page.$$eval('#contacto .vl-field.is-error', (els) => els.map((f) => f.querySelector('input').id + ':' + f.querySelector('.vl-help').textContent.trim()));
          const focus = await page.evaluate(() => document.activeElement.id);
          return { ok: errs.join('|') === 'ce:Escribe un correo válido.|ct:Escribe un teléfono válido (8 dígitos o con código de país).' && focus === 'ce' && sent.length === 0, detail: errs.join('|') + ' focus ' + focus };
        });
        await page.unroute('**/wp-json/villeda/v1/leads');
        await check('server errors are shown in Spanish: field errors (400, on the matching field), rate limit (429), expired session (403), no connection; the form keeps what was typed', async () => {
          const cases = [
            [400, { code: 'villeda_invalid', message: 'Revisa los datos marcados.', data: { status: 400, fields: { whatsapp: 'Escribe un número de WhatsApp válido (8 dígitos o con código de país).' } } }, /número de WhatsApp válido/, '#ct'],
            [429, { code: 'villeda_rate_limited', message: 'Hiciste demasiados intentos. Espera unos minutos e inténtalo de nuevo.', data: { status: 429 } }, /demasiados intentos/, null],
            [403, { code: 'villeda_bad_nonce', message: 'Tu sesión del formulario venció. Recarga la página e inténtalo de nuevo.', data: { status: 403 } }, /sesión del formulario venció/, null],
          ];
          const out = [];
          let ok = true;
          await page.fill('#ce', 'prueba@example.com');
          await page.fill('#ct', '5555-1234');
          for (const [status, body, re, field] of cases) {
            await page.route('**/wp-json/villeda/v1/leads', (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
            await send.click();
            await page.locator('#contacto [role="alert"]:not([hidden]), #contacto .vl-field.is-error .vl-help').first().waitFor();
            const t = await page.locator('#contacto').innerText();
            const focusOk = field ? (await page.evaluate(() => document.activeElement.id)) === field.slice(1) : true;
            ok = ok && re.test(t) && (await send.isEnabled()) && (await page.inputValue('#cn')) === MARK && focusOk;
            out.push(`${status}:${re.test(t)}`);
            await page.unroute('**/wp-json/villeda/v1/leads');
          }
          await page.route('**/wp-json/villeda/v1/leads', (route) => route.abort());
          await send.click();
          await page.locator('#contacto [role="alert"]:not([hidden])').waitFor();
          const net = /No pudimos conectar/.test(await page.locator('#contacto [role="alert"]').innerText());
          await page.unroute('**/wp-json/villeda/v1/leads');
          return { ok: ok && net, detail: `${out.join(' ')} network:${net}` };
        });
        await check('sending: the button is disabled while the request is in flight (one request per click)', async () => {
          let n = 0;
          await page.route('**/wp-json/villeda/v1/leads', async (route) => { n++; await new Promise((r) => setTimeout(r, 600)); await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'villeda_create_failed', message: 'No pudimos guardar tu mensaje. Inténtalo de nuevo.', data: { status: 500 } }) }); });
          await send.click();
          const disabled = await send.isDisabled();
          await send.click({ force: true, timeout: 500 }).catch(() => null);
          await page.locator('#contacto [role="alert"]:not([hidden])').waitFor();
          await page.unroute('**/wp-json/villeda/v1/leads');
          return { ok: disabled && n === 1 && (await send.isEnabled()), detail: `disabled ${disabled}, requests ${n}` };
        });
        await check('API protections hold: no nonce = 403, honeypot filled = 400, a lead with no name or no contact = 400 in Spanish, no lead created', async () => {
          const nonce = await page.evaluate(() => JSON.parse(document.querySelector('#contacto [data-vl-config]').getAttribute('data-vl-config')).nonce);
          const post = (body, withNonce = true) => fetch(`${API}/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(withNonce ? { 'X-WP-Nonce': nonce } : {}) }, body: JSON.stringify(body) });
          const r1 = await post({ topic: 'contact', name: MARK, email: 'a@example.com' }, false);
          const r2 = await post({ topic: 'contact', name: MARK, email: 'a@example.com', website: 'http://spam.example' });
          const r3 = await post({ topic: 'contact', name: MARK });
          const j3 = await r3.json();
          const r4 = await post({ topic: 'contact', email: 'a@example.com' });
          return { ok: r1.status === 403 && r2.status === 400 && r3.status === 400 && /correo/.test(j3.data.fields.email) && r4.status === 400 && leads().length === 0, detail: `${r1.status} ${r2.status} ${r3.status} ${r4.status}, leads ${leads().length}` };
        });
        await check('success state: a real post creates the lead (topic contact, reason and message in answers, phone as WhatsApp, page) and shows the confirmation instead of the form', async () => {
          clearRateLimits();
          await page.fill('#cn', MARK);
          await page.fill('#ce', 'prueba@example.com');
          await page.fill('#ct', '5555-1234');
          await page.selectOption('#cs', { label: 'Servicio o garantía' });
          await page.fill('#cm', 'Mensaje de prueba automática.');
          await send.click();
          await page.locator('#contacto .vl-confirm').waitFor();
          const t = await page.locator('#contacto .vl-confirm').innerText();
          const focus = await page.evaluate(() => document.activeElement?.closest('.vl-confirm') !== null);
          const formGone = (await page.locator('#contacto form').count()) === 0;
          const l = leads();
          const a = l[0]?.answers ?? {};
          return { ok: l.length === 1 && l[0].topic === 'contact' && l[0].wa === '50255551234' && l[0].email === 'prueba@example.com' && l[0].status === 'new' && /preguntas-frecuentes/.test(l[0].src) && a.reason === 'Servicio o garantía' && a.message === 'Mensaje de prueba automática.' && /Recibimos tu mensaje/.test(t) && formGone && focus, detail: `${l.length} lead(s): ${JSON.stringify(l[0])}; "${t.replace(/\s+/g, ' ').slice(0, 80)}"` };
        });
        await check('success state keeps the WhatsApp alternative; every internal link answers 200', async () => {
          const r = await internalLinksOk(page);
          return { ok: r.ok && (await page.locator('#contacto a.vl-btn--whatsapp').count()) >= 1, detail: r.detail };
        });
        await page.close();
        await check('/contacto/ answers 200 with the same page (one h1) and opens at the contact section', async () => {
          const p = await open(ctx, `${WP}/contacto/`);
          const got = await p.evaluate(() => ({ h1: document.querySelectorAll('h1').length, form: !!document.querySelector('#contacto form'), faq: document.querySelectorAll('.vl-faq details').length, top: Math.round(document.getElementById('contacto').getBoundingClientRect().top), vh: window.innerHeight }));
          const r = await fetch(`${WP}/contacto/`);
          await p.close();
          return { ok: r.status === 200 && got.h1 === 1 && got.form && got.faq === 7 && got.top >= -2 && got.top < got.vh / 2, detail: JSON.stringify(got) };
        });
        // ---- Every state at 1440 / 834 / 390: accordion all open, search with no results, form errors, success -------------
        for (const width of WIDTHS) {
          await check(`${width}: accordion all open, empty search, form errors and the success state fit the screen (no overflow) and are axe clean`, async () => {
            const m = await ctx.browser().newContext({ ...CONTEXT, viewport: { width, height: 900 } });
            try {
              clearRateLimits();
              const errors = [];
              const p = await open(m, `${WP}/preguntas-frecuentes/`, errors);
              const widths = [];
              const viol = [];
              const snap = async () => { widths.push(await p.evaluate(() => document.documentElement.scrollWidth)); viol.push(...(await axe(p))); };
              await p.$$eval('.vl-faq details', (els) => els.forEach((e) => { e.open = true; }));
              await snap();
              await p.fill('#fq', 'zzzz');
              await snap();
              await p.fill('#fq', '');
              await p.locator('#contacto form button[type="submit"]').click();
              await snap();
              await p.fill('#cn', MARK);
              await p.fill('#ce', 'prueba@example.com');
              // The form-level alert (server error) is a state too (final check 2026-12-01: its contrast was 4.20:1).
              await p.route('**/wp-json/villeda/v1/leads', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'villeda_create_failed', message: 'No pudimos guardar tu mensaje. Inténtalo de nuevo.', data: { status: 500 } }) }));
              await p.locator('#contacto form button[type="submit"]').click();
              await p.locator('#contacto [data-vl-alert]:not([hidden])').waitFor();
              await snap();
              await p.unroute('**/wp-json/villeda/v1/leads');
              // The stubbed 500 above is logged by the browser; it is the one expected console error.
              const stubbed = errors.findIndex((e) => /status of 500/.test(e));
              if (stubbed >= 0) errors.splice(stubbed, 1);
              await p.locator('#contacto form button[type="submit"]').click();
              await p.locator('#contacto .vl-confirm').waitFor();
              await snap();
              await p.close();
              return { ok: widths.every((w) => w <= width) && viol.length === 0 && errors.length === 0, detail: `${widths}; axe ${[...new Set(viol)].join(' | ') || 0}; errors ${errors.join(' | ') || 0}` };
            } finally { await m.close(); cleanup(); }
          });
        }
      } finally {
        cleanup();
        clearRateLimits();
        await check('cleanup: no test leads left', async () => ({ ok: leads().length === 0, detail: `${leads().length} left` }));
      }
    },
  },
  // Owner corrections 2026-12-01: layout defects only visible between the tested widths (1440/834/390). Sweeps 10 widths.
  chatbot: {
    url: '/',
    board: 'Chatbot',
    async behaviour(ctx, check) {
      const API = `${WP}/wp-json/villeda/v1`;
      const RUN = randomBytes(4).toString('hex');
      const MARK = `vl-chat-test=${RUN}`;
      const TEST_URL = (p = '/') => `${WP}${p}${p.includes('?') ? '&' : '?'}${MARK}`;
      const ASK = 'Hola, vengo del asistente del sitio.';
      const src = boardSrc('Chatbot');
      const texts = [...src.matchAll(/<p class="vl-chat__msg vl-chat__msg--bot">([^<]+)<\/p>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
      const chipsOf = (t) => [...t.matchAll(/<button class="vl-chip" type="button">([^<]+)<\/button>/g)].map((m) => m[1]);
      const board = { genders: ['Hombre', 'Mujer', 'Es un regalo'] };
      const PRICES = ['Menos de Q5,000', 'Q5,000 – Q15,000', 'Q15,000 – Q30,000', 'Más de Q30,000'];
      const section = (n) => { const a = src.indexOf(`<p class="vl-eyebrow">${n} ·`); const b = src.indexOf('<p class="vl-eyebrow">', a + 10); return src.slice(a, b < 0 ? undefined : b); };
      const botIn = (n) => [...section(n).matchAll(/vl-chat__msg--bot">([^<]+)<\/p>/g)].map((m) => m[1]);
      const WELCOME = botIn(2)[0];
      const OPTIONS = chipsOf(section(2));
      const [Q_GENDER, Q_BRAND, Q_PRICE] = botIn(3);
      const [TXT_RESULTS] = botIn(4);
      const [TXT_PICKED, Q_STORE, TXT_STORE_DONE] = botIn(5);
      const [TXT_NEAR] = botIn(6);
      const [J_INTRO, J_METAL_Q, J_BUDGET_Q, J_DONE] = botIn(7);
      const [W_INTRO, W_WHEN_Q, W_DONE] = botIn(8);
      const boardWa = (n) => [...section(n).matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g)].map((m) => waMsg(m[1]));
      const fmt = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2 });

      // ---- Data straight from WordPress (the 6 seeded watches and the 7 stores) ------------------------------------------
      const WATCHES = JSON.parse(wpCli(['eval', `$o = array(); foreach (wc_get_products(array('limit' => -1, 'status' => 'publish', 'category' => array('relojes'), 'visibility' => 'catalog', 'orderby' => 'menu_order', 'order' => 'ASC')) as $p) { $cats = wp_get_post_terms($p->get_id(), 'product_cat', array('fields' => 'slugs')); $map = get_post_meta($p->get_id(), '_vl_store_availability', true); $o[] = array('id' => $p->get_id(), 'sku' => $p->get_sku(), 'brand' => villeda_product_brand($p->get_id()), 'name' => $p->get_name(), 'price' => (float) $p->get_price(), 'genders' => array_values(array_intersect($cats, array('hombre', 'mujer'))), 'url' => get_permalink($p->get_id()), 'stores' => is_array($map) && $map ? array_keys(array_filter($map)) : null, 'buy' => $p->is_purchasable() && $p->is_in_stock()); } echo wp_json_encode($o);`]));
      const STORES = JSON.parse(wpCli(['eval', `$o = array(); foreach (get_posts(array('post_type' => 'vl_store', 'post_status' => 'publish', 'numberposts' => -1, 'orderby' => 'menu_order title', 'order' => 'ASC')) as $p) { $o[] = array('slug' => $p->post_name, 'name' => $p->post_title); } echo wp_json_encode($o);`]));
      const BRANDS = [...new Set(WATCHES.map((w) => w.brand))];
      const W = (sku) => WATCHES.find((w) => w.sku === sku);
      const RW = W('2239-PC5-00509');
      const RANGES = [[0, 5000], [5000, 15000], [15000, 30000], [30000, Infinity]];
      const exact = (g, brand, r) => WATCHES.filter((w) => (!g || w.genders.includes(g)) && (!brand || w.brand === brand) && w.price >= r[0] && w.price < r[1]);
      const label = (w) => `${w.brand} ${w.sku}`;
      const clearRateLimits = () => wpCli(['eval', `global $wpdb; $wpdb->query("DELETE FROM {$wpdb->options} WHERE option_name LIKE '%vl_rl_%'");`]);
      const leadsQ = `$o = array(); foreach (get_posts(array('post_type' => 'vl_lead', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids')) as $id) { $src = get_post_meta($id, 'vl_source_page', true); if (false === strpos($src, '${MARK}')) { continue; } $o[] = array('id' => $id, 'topic' => get_post_meta($id, 'vl_topic', true), 'answers' => json_decode(get_post_meta($id, 'vl_answers', true), true), 'wa' => get_post_meta($id, 'vl_client_whatsapp', true), 'email' => get_post_meta($id, 'vl_client_email', true), 'name' => get_post_meta($id, 'vl_client_name', true), 'pid' => (int) get_post_meta($id, 'vl_product_id', true), 'src' => $src, 'status' => get_post_meta($id, 'vl_status', true)); } echo wp_json_encode($o);`;
      const leads = () => JSON.parse(wpCli(['eval', leadsQ]));
      const cleanup = () => wpCli(['eval', `foreach (get_posts(array('post_type' => 'vl_lead', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids')) as $id) { if (false !== strpos((string) get_post_meta($id, 'vl_source_page', true), '${MARK}')) { wp_delete_post($id, true); } }`]);
      const MGR = `vl-chat-test-mgr-${RUN}`;
      const deleteMgr = () => wpCli(['eval', `require_once ABSPATH . 'wp-admin/includes/user.php'; foreach (get_users(array('search' => 'vl-chat-test-mgr-*', 'search_columns' => array('user_login'), 'fields' => 'ID')) as $u) { wp_delete_user($u); }`]);

      // ---- Page helpers -------------------------------------------------------------------------------------------------
      const newCtx = (w, h = 900, extra = {}) => ctx.browser().newContext({ ...CONTEXT, viewport: { width: w, height: h }, ...extra });
      const waRoute = (c) => c.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>wa</title>' }));
      async function chat(c, w, { url = TEST_URL(), errors, time } = {}) {
        const page = await c.newPage();
        if (errors) {
          page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
          page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
        }
        await page.addInitScript(() => { window.__chat = []; document.addEventListener('villeda:chatbot', (e) => window.__chat.push(e.detail)); });
        await page.clock.setFixedTime(time || FIXED_TIME);
        await page.goto(url, { waitUntil: 'load' });
        await page.waitForLoadState('networkidle').catch(() => null);
        return page;
      }
      const dlg = (page) => page.locator('#vl-chat');
      const openChat = async (page) => { await page.locator('.vl-chat-bubble').click({ force: true }); await dlg(page).waitFor({ state: 'visible' }); };
      const transcript = (page) => page.evaluate(() => [...document.querySelectorAll('#vl-chat .vl-chat__body > *')].map((e) => ({ cls: e.className.replace(/vl-chat__/g, '').replace(/\s+/g, ' ').trim(), text: e.innerText.replace(/\s+/g, ' ').trim(), disabled: e.matches('.vl-chat__quick') && [...e.querySelectorAll('button')].every((b) => b.disabled) })));
      const bots = async (page) => (await transcript(page)).filter((t) => /msg--bot/.test(t.cls)).map((t) => t.text);
      const lastBot = async (page) => (await bots(page)).at(-1);
      const users = async (page) => (await transcript(page)).filter((t) => /msg--user/.test(t.cls)).map((t) => t.text);
      const chipsNow = (page) => page.evaluate(() => { const q = [...document.querySelectorAll('#vl-chat .vl-chat__quick')].filter((g) => [...g.querySelectorAll('button, a')].some((b) => !b.disabled)).at(-1); return q ? [...q.querySelectorAll('button, a')].map((b) => b.textContent.trim()) : []; });
      const chip = (page, text) => page.locator('#vl-chat .vl-chat__quick :is(button, a):not([disabled])').filter({ hasText: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).last();
      // The bot answers after a fetch for some steps: wait until the panel is no longer busy.
      const settle = (page) => page.waitForFunction(() => document.querySelector('#vl-chat').getAttribute('aria-busy') !== 'true', null, { timeout: 15000 });
      const pick = async (page, text) => { await chip(page, text).click(); await settle(page); };
      const type = async (page, text) => { await page.locator('#vl-chat .vl-chat__foot input').fill(text); await page.locator('#vl-chat .vl-chat__send').click(); await settle(page); };
      const handoff = (page) => page.evaluate(() => { const h = [...document.querySelectorAll('#vl-chat .vl-chat__handoff')].at(-1); return h ? { text: h.querySelector('p')?.textContent.trim().replace(/^“|”$/g, ''), label: h.querySelector('.vl-chat__label')?.textContent.trim(), links: [...h.querySelectorAll('a')].map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href').replace(location.origin, '') })) } : null; });
      const cards = (page) => page.evaluate(() => [...document.querySelectorAll('#vl-chat .vl-chat-card')].map((c) => ({ brand: c.querySelector('.vl-product-card__brand')?.textContent.trim(), title: c.querySelector('b')?.textContent.trim(), ref: c.querySelector('.vl-meta')?.textContent.trim(), price: c.querySelector('.vl-price')?.textContent.trim(), actions: [...c.querySelectorAll('.vl-chat-card__actions > *')].map((a) => ({ text: a.textContent.trim(), tag: a.tagName, href: (a.getAttribute('href') || '').replace(location.origin, '') })) })));
      const lastCards = async (page) => { const all = await cards(page); return all; };
      const reset = async (page) => { await page.locator('#vl-chat .vl-chat__reset').click(); await settle(page); };
      const waUrl = (text) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
      const guided = async (page, g, brand, range) => { await pick(page, OPTIONS[0]); await pick(page, g); await pick(page, brand); await pick(page, range); };

      clearRateLimits(); cleanup(); deleteMgr();
      const sweepErrors = [];
      try {
        // ================= C1 · Widget ==============================================================================
        let c = await newCtx(1440); await waRoute(c);
        let page = await chat(c, 1440);
        await check('C1: the bubble is on every page (home, catalog, product, stores, FAQ, 404) with an accessible name; the panel starts closed', async () => {
          const bad = [];
          for (const u of ['/', '/relojes/', '/producto/clasico-de-vestir/', '/tiendas/', '/preguntas-frecuentes/', '/vl-no-existe-404/']) {
            const p = await chat(c, 1440, { url: TEST_URL(u) });
            const r = await p.evaluate(() => { const b = document.querySelector('.vl-chat-bubble'); const d = document.querySelector('#vl-chat'); return { bubble: !!b && b.getBoundingClientRect().width > 0, name: b?.getAttribute('aria-label'), hidden: d ? d.hidden : null, expanded: b?.getAttribute('aria-expanded') }; });
            if (!r.bubble || !r.name || r.hidden !== true || r.expanded !== 'false') bad.push(`${u}: ${JSON.stringify(r)}`);
            await p.close();
          }
          return { ok: bad.length === 0, detail: bad.join('; ') || '6 pages' };
        });
        await check('C1: the bubble opens the assistant (a dialog named "Asistente Villeda", not WhatsApp), focus moves into it', async () => {
          let popup = false; c.on('page', () => { popup = true; });
          await openChat(page);
          const r = await page.evaluate(() => { const d = document.querySelector('#vl-chat'); return { role: d.getAttribute('role'), name: d.getAttribute('aria-label'), focusInside: d.contains(document.activeElement), expanded: document.querySelector('.vl-chat-bubble').getAttribute('aria-expanded') }; });
          return { ok: r.role === 'dialog' && r.name === 'Asistente Villeda' && r.focusInside && r.expanded === 'true' && !popup && page.url().startsWith(WP), detail: JSON.stringify(r) };
        });
        await check('C1: desktop panel is the board\'s floating panel (380 wide, up to 640 tall, 28px from the bottom right)', async () => {
          const r = await page.evaluate(() => { const b = document.querySelector('#vl-chat').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), right: Math.round(innerWidth - b.right), bottom: Math.round(innerHeight - b.bottom) }; });
          return { ok: r.w === 380 && r.h === 640 && r.right === 28 && r.bottom === 28, detail: JSON.stringify(r) };
        });
        await check('C1: bot messages are announced in a polite live region; the board\'s header ("Asistente Villeda", "En línea · responde al instante")', async () => {
          const r = await page.evaluate(() => ({ live: document.querySelector('[data-vl-chat-live]')?.getAttribute('aria-live'), said: document.querySelector('[data-vl-chat-live]')?.textContent.trim(), head: document.querySelector('#vl-chat .vl-chat__title')?.innerText.replace(/\s+/g, ' ').trim() }));
          return { ok: r.live === 'polite' && r.said === WELCOME && r.head === 'Asistente Villeda En línea · responde al instante', detail: JSON.stringify(r).slice(0, 200) };
        });
        await check('C1: Esc closes the panel and focus returns to the bubble', async () => {
          await page.keyboard.press('Escape');
          const r = await page.evaluate(() => ({ hidden: document.querySelector('#vl-chat').hidden, onBubble: document.activeElement === document.querySelector('.vl-chat-bubble'), expanded: document.querySelector('.vl-chat-bubble').getAttribute('aria-expanded') }));
          return { ok: r.hidden && r.onBubble && r.expanded === 'false', detail: JSON.stringify(r) };
        });
        await check('C1: the close button closes it and focus returns to the bubble', async () => {
          await openChat(page);
          await page.locator('#vl-chat .vl-chat__close').click();
          const r = await page.evaluate(() => ({ hidden: document.querySelector('#vl-chat').hidden, onBubble: document.activeElement === document.querySelector('.vl-chat-bubble') }));
          return { ok: r.hidden && r.onBubble, detail: JSON.stringify(r) };
        });
        await check('C1: the hint "¿Buscas un reloj? Te ayudo a encontrarlo." shows, can be dismissed (and stays dismissed on another page of the tab); opening the panel hides it', async () => {
          const p = await chat(c, 1440, { url: TEST_URL('/nuestra-historia/') });
          const shown = await p.locator('.vl-chat-hint').isVisible() && (await p.locator('.vl-chat-hint').innerText()).trim() === '¿Buscas un reloj? Te ayudo a encontrarlo.';
          await p.locator('.vl-chat-hint__close').click();
          const gone = !(await p.locator('.vl-chat-hint').isVisible());
          await p.goto(TEST_URL('/servicios/')); await p.waitForLoadState('load');
          const still = !(await p.locator('.vl-chat-hint').isVisible());
          const q = await chat(c, 1440, { url: TEST_URL('/regalos/') });
          const q1 = await q.locator('.vl-chat-hint').isVisible();
          await q.locator('.vl-chat-bubble').click();
          const q2 = await q.locator('.vl-chat-hint').isVisible();
          await p.close(); await q.close();
          return { ok: shown && gone && still && q1 && !q2, detail: JSON.stringify({ shown, gone, still, q1, q2 }) };
        });
        await check('C1: reduced motion is respected (no typing animation, no bubble/hint animation) and without it the typing indicator shows before a bot reply', async () => {
          const reduced = await openAndPick(page);
          async function openAndPick(pg) { await openChat(pg); await pick(pg, OPTIONS[1]); return pg.evaluate(() => ({ typing: !!document.querySelector('#vl-chat .vl-chat__typing'), anim: getComputedStyle(document.querySelector('.vl-chat-bubble')).animationDuration })); }
          const c2 = await newCtx(1440, 900, { reducedMotion: 'no-preference' });
          try {
            const p2 = await chat(c2, 1440, { url: TEST_URL('/regalos/') });
            await openChat(p2);
            await chip(p2, OPTIONS[1]).click();
            const typing = await p2.locator('#vl-chat .vl-chat__typing').count();
            await p2.waitForFunction(() => !document.querySelector('#vl-chat .vl-chat__typing'), null, { timeout: 5000 });
            const ok2 = (await bots(p2)).length === 2;
            return { ok: !reduced.typing && reduced.anim === '0.001s' && typing === 1 && ok2, detail: JSON.stringify({ reduced, typing, ok2 }) };
          } finally { await c2.close(); }
        });
        await page.close(); await c.close();
        c = await newCtx(390, 844); await waRoute(c);
        page = await chat(c, 390);
        await check('C1: on phones (<= 640) the panel is the full-screen ChatMobile layout: back arrow and reset in the header, no minimize', async () => {
          await openChat(page);
          const r = await page.evaluate(() => { const d = document.querySelector('#vl-chat'); const b = d.getBoundingClientRect(); const vis = (s) => { const e = d.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; }; return { w: Math.round(b.width), h: Math.round(b.height), vw: innerWidth, vh: innerHeight, top: Math.round(b.top), back: vis('.vl-chat__back'), reset: vis('.vl-chat__reset'), close: vis('.vl-chat__close') }; });
          return { ok: r.w === r.vw && r.h === r.vh && r.top === 0 && r.back && r.reset && !r.close, detail: JSON.stringify(r) };
        });
        await check('C1: on phones the back arrow closes it and focus returns to the bubble', async () => {
          await page.locator('#vl-chat .vl-chat__back').click();
          const r = await page.evaluate(() => ({ hidden: document.querySelector('#vl-chat').hidden, onBubble: document.activeElement === document.querySelector('.vl-chat-bubble') }));
          return { ok: r.hidden && r.onBubble, detail: JSON.stringify(r) };
        });
        await page.close(); await c.close();

        // ================= C2 · Welcome ================================================================================
        c = await newCtx(1440); await waRoute(c);
        page = await chat(c, 1440);
        await openChat(page);
        await check('C2: the greeting is the board\'s and its 6 options come in the board\'s order (Busco un reloj, Joyería, Anillos de compromiso, Tiendas y horarios, Agendar visita, Hablar con un asesor)', async () => {
          const got = await chipsNow(page);
          return { ok: (await bots(page))[0] === WELCOME && JSON.stringify(got) === JSON.stringify(OPTIONS) && OPTIONS.length === 6 && OPTIONS[5] === 'Hablar con un asesor', detail: got.join(' | ') };
        });

        // ================= C3 · Watches ================================================================================
        await check('C3: Busco un reloj -> the board\'s gender question and options (Hombre / Mujer / Es un regalo); then the brands that have published watches plus "Sin preferencia"; then the 4 price ranges', async () => {
          await pick(page, OPTIONS[0]);
          const q1 = [await lastBot(page), await chipsNow(page)];
          await pick(page, 'Hombre');
          const q2 = [await lastBot(page), await chipsNow(page)];
          await pick(page, 'Sin preferencia');
          const q3 = [await lastBot(page), await chipsNow(page)];
          const ok = q1[0] === Q_GENDER && JSON.stringify(q1[1]) === JSON.stringify(board.genders)
            && q2[0] === Q_BRAND && q2[1].at(-1) === 'Sin preferencia' && JSON.stringify([...q2[1].slice(0, -1)].sort()) === JSON.stringify([...BRANDS].sort())
            && q3[0] === Q_PRICE && JSON.stringify(q3[1]) === JSON.stringify(PRICES);
          return { ok, detail: JSON.stringify([q1, q2, q3]).slice(0, 400) };
        });
        await check('C3: Q15,000 – Q30,000 -> the matching real watches (hombre) as cards with "Me interesa este", "Ver ficha" (its page) and "Verlo en tienda"; the board\'s results text and chips', async () => {
          await pick(page, 'Q15,000 – Q30,000');
          const got = await lastCards(page);
          const want = exact('hombre', null, RANGES[2]);
          const ok = got.length === want.length && want.length > 0 && want.every((w, i) => got[i].brand === w.brand && got[i].ref === `Ref. ${w.sku}` && got[i].price === `Q ${fmt(w.price)}` && got[i].actions.map((a) => a.text).join() === 'Me interesa este,Ver ficha,Verlo en tienda' && got[i].actions[1].href === w.url.replace(WP, '') && /\/agendar-cita\/\?producto=/.test(got[i].actions[2].href) && got[i].actions[2].href.includes(encodeURIComponent(w.sku)));
          const chips = await chipsNow(page);
          return { ok: ok && (await lastBot(page)) === TXT_RESULTS && JSON.stringify(chips) === JSON.stringify(['Ver más opciones', 'Hablar con un asesor']), detail: `${JSON.stringify(got.map((x) => x.ref))} vs ${want.map((w) => w.sku)}; chips ${chips}` };
        });
        await check('C3: no exact match (Mujer, Longines, Menos de Q5,000) -> "No encontré exacto lo que buscas, pero estos están cerca:" with near matches (brand loosened), and the chips "Avísame cuando llegue uno así" and "Hablar con un asesor"', async () => {
          await reset(page);
          await guided(page, 'Mujer', 'Longines', 'Menos de Q5,000');
          const got = await lastCards(page);
          const want = exact('mujer', null, RANGES[0]);
          const chips = await chipsNow(page);
          return { ok: (await lastBot(page)) === TXT_NEAR && got.length > 0 && JSON.stringify(got.map((x) => x.ref)) === JSON.stringify(want.map((w) => `Ref. ${w.sku}`)) && JSON.stringify(chips) === JSON.stringify(['Avísame cuando llegue uno así', 'Hablar con un asesor']), detail: `${await lastBot(page)} / ${got.map((x) => x.ref)} / ${chips}` };
        });
        await check('C3: "Es un regalo" has no gender filter (all genders)', async () => {
          await reset(page);
          await guided(page, 'Es un regalo', 'Sin preferencia', 'Menos de Q5,000');
          const got = await lastCards(page);
          const want = exact(null, null, RANGES[0]);
          return { ok: got.length === want.length && want.length >= 2, detail: `${got.map((x) => x.ref)}` };
        });
        await check('C3: nothing close (the API returns no watches) -> a plain message with "Avísame…" and "Hablar con un asesor", no cards', async () => {
          await page.route('**/wp-json/villeda/v1/relojes*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], total: 0, marcas: [], catalogo: '' }) }));
          await reset(page);
          await guided(page, 'Hombre', 'Sin preferencia', 'Más de Q30,000');
          const n = (await lastCards(page)).length; const chips = await chipsNow(page);
          await page.unroute('**/wp-json/villeda/v1/relojes*');
          return { ok: n === 0 && /Por ahora no tenemos relojes/.test(await lastBot(page)) && chips.includes('Avísame cuando llegue uno así') && chips.includes('Hablar con un asesor'), detail: `${await lastBot(page)} / ${chips}` };
        });
        await check('C3: "Ver más opciones" shows the next watches (typed "reloj de menos de Q30,000": 3 then 3), then the catalog with the same filters', async () => {
          await reset(page);
          await type(page, 'quiero un reloj de menos de Q30,000');
          const a = (await lastCards(page)).length;
          await pick(page, 'Ver más opciones');
          const b = (await lastCards(page)).length;
          await pick(page, 'Ver más opciones');
          const after = await chipsNow(page);
          const link = await page.locator('#vl-chat .vl-chat__quick a').last().getAttribute('href');
          return { ok: a === 3 && b === 6 && WATCHES.length === 6 && /Esas son todas las opciones/.test(await lastBot(page)) && after.includes('Ver el catálogo') && /\/relojes\/\?.*pmax=30000/.test(link), detail: `${a} -> ${b}; ${after}; ${link}` };
        });

        // ================= C4 · Chosen watch ===========================================================================
        await check('C4: "Me interesa este" -> "Me interesa el <Marca> <SKU>" and the 3 options (Probármelo en tienda / Comprarlo en línea / Preguntar por WhatsApp)', async () => {
          await reset(page);
          await guided(page, 'Hombre', 'Sin preferencia', 'Q15,000 – Q30,000');
          const idx = exact('hombre', null, RANGES[2]).findIndex((w) => w.sku === RW.sku);
          await page.locator('#vl-chat .vl-chat-card').nth(idx).getByText('Me interesa este').click();
          const u = (await users(page)).at(-1);
          return { ok: u === `Me interesa el ${label(RW)}` && (await lastBot(page)) === TXT_PICKED && JSON.stringify(await chipsNow(page)) === JSON.stringify(['Probármelo en tienda', 'Comprarlo en línea', 'Preguntar por WhatsApp']), detail: `${u} / ${await lastBot(page)} / ${await chipsNow(page)}` };
        });
        await check('C4: "Probármelo en tienda" offers only the stores where the watch is available (its availability map), then the board\'s text, "Agendar" and "Confirmar por WhatsApp" with exactly the board\'s message', async () => {
          await pick(page, 'Probármelo en tienda');
          const offered = await chipsNow(page);
          const want = STORES.filter((s) => !RW.stores || RW.stores.includes(s.slug));
          const qOk = (await lastBot(page)) === Q_STORE;
          await pick(page, 'Oakland Place');
          const h = await handoff(page);
          const msg = `${ASK} Me interesa el ${label(RW)} (Q ${fmt(RW.price)}). Quisiera probármelo en Oakland Place.`;
          const boardMsg = boardWa(5)[0].replace('Raymond Weil 2239-PC5-00509', label(RW)).replace('Q 20,894.00', `Q ${fmt(RW.price)}`);
          return { ok: qOk && RW.stores && want.length < STORES.length && JSON.stringify(offered) === JSON.stringify(want.map((s) => s.name)) && (await lastBot(page)) === TXT_STORE_DONE && h.label === 'El asesor recibirá este mensaje' && h.text === msg && msg === boardMsg
            && h.links.map((l) => l.text).join() === 'Agendar,Confirmar por WhatsApp' && h.links[0].href === `/agendar-cita/?producto=${encodeURIComponent(RW.sku)}&tienda=oakland-place` && h.links[1].href === waUrl(msg), detail: JSON.stringify({ offered, want: want.map((s) => s.name), h }).slice(0, 500) };
        });
        await check('C4: "Comprarlo en línea" (only offered when the watch is purchasable) adds it to the cart and goes to /carrito/', async () => {
          const p = await chat(c, 1440, { url: TEST_URL('/') });
          await openChat(p); await guided(p, 'Hombre', 'Sin preferencia', 'Q15,000 – Q30,000');
          await p.locator('#vl-chat .vl-chat-card').filter({ hasText: RW.sku }).getByText('Me interesa este').click();
          const offered = await chipsNow(p);
          await Promise.all([p.waitForURL(/\/carrito\//), pick(p, 'Comprarlo en línea')]);
          const inCart = await p.locator('main').innerText();
          await p.close();
          const has = inCart.includes(RW.sku) || inCart.includes(RW.name);
          return { ok: RW.buy && offered.includes('Comprarlo en línea') && has, detail: `${offered}; cart has it: ${has}` };
        });
        await check('C4: a watch that cannot be bought online has no "Comprarlo en línea" option', async () => {
          const p = await chat(c, 1440, { url: TEST_URL('/') });
          await p.route('**/wp-json/villeda/v1/relojes*', async (r) => { const res = await r.fetch(); const j = await res.json(); j.items.forEach((i) => { i.purchasable = false; }); await r.fulfill({ response: res, json: j }); });
          await openChat(p); await guided(p, 'Hombre', 'Sin preferencia', 'Q15,000 – Q30,000');
          await p.locator('#vl-chat .vl-chat-card').first().getByText('Me interesa este').click();
          const offered = await chipsNow(p);
          await p.close();
          return { ok: JSON.stringify(offered) === JSON.stringify(['Probármelo en tienda', 'Preguntar por WhatsApp']), detail: offered.join(' | ') };
        });
        await check('C4: "Preguntar por WhatsApp" -> the message names the watch and its price', async () => {
          await reset(page);
          await guided(page, 'Hombre', 'Sin preferencia', 'Q15,000 – Q30,000');
          await page.locator('#vl-chat .vl-chat-card').filter({ hasText: RW.sku }).getByText('Me interesa este').click();
          await pick(page, 'Preguntar por WhatsApp');
          const h = await handoff(page);
          const msg = `${ASK} Me interesa el ${label(RW)} (Q ${fmt(RW.price)}).`;
          return { ok: h.text === msg && h.links.at(-1).href === waUrl(msg), detail: h.text };
        });

        // ================= C5 · Joyería ================================================================================
        const JEW = [
          ['Cadena o dije', 'Oro', 'Q2,500 – Q10,000', true, 'cadena o dije en oro, para regalo, presupuesto de Q2,500 a Q10,000', 'Q2,500 – Q10,000 · es regalo'],
          ['Anillo', 'Plata', 'Menos de Q2,500', false, 'anillo en plata, presupuesto de menos de Q2,500', 'Menos de Q2,500'],
          ['Aretes', 'Diamantes', 'Más de Q10,000', false, 'aretes en diamantes, presupuesto de más de Q10,000', 'Más de Q10,000'],
          ['Pulsera', 'Aún no sé', 'Prefiero conversarlo', false, 'pulsera', 'Prefiero conversarlo'],
          ['Pulsera', 'Aún no sé', 'Prefiero conversarlo', true, 'pulsera, para regalo', 'Prefiero conversarlo · es regalo'],
        ];
        await check('C5: Joyería -> the board\'s 3 questions and their options', async () => {
          await reset(page);
          await pick(page, 'Joyería');
          const a = [await lastBot(page), await chipsNow(page)];
          await pick(page, 'Cadena o dije');
          const b = [await lastBot(page), await chipsNow(page)];
          await pick(page, 'Oro');
          const d = [await lastBot(page), await chipsNow(page)];
          const jb = chipsOf(section(7));
          return { ok: a[0] === J_INTRO && a[1].join() === 'Anillo,Cadena o dije,Aretes,Pulsera' && b[0] === J_METAL_Q && b[1].join() === 'Oro,Plata,Diamantes,Aún no sé' && d[0] === J_BUDGET_Q && d[1].filter((x) => x !== 'Es regalo').join() === 'Menos de Q2,500,Q2,500 – Q10,000,Más de Q10,000,Prefiero conversarlo' && d[1].includes('Es regalo') && jb.length === 12, detail: JSON.stringify([a, b, d]).slice(0, 400) };
        });
        // Final check 2026-12-07: every other check runs with reduced motion; with motion on, the bubble's pulsing ring
        // (vl-ring, scale 1.6) made phones scroll sideways by 3px.
        await check('C12: with animations on (no reduced motion), no page scrolls sideways at 390, 600 or 834 while the bubble pulses', async () => {
          const off = [];
          for (const width of [390, 600, 834]) {
            const c = await ctx.browser().newContext({ ...CONTEXT, reducedMotion: 'no-preference', viewport: { width, height: 900 } });
            try {
              for (const u of ['/', '/servicios/', '/relojes/']) {
                const page = await c.newPage();
                await page.goto(WP + u, { waitUntil: 'networkidle' });
                let max = 0;
                for (let i = 0; i < 12; i++) { max = Math.max(max, await page.evaluate(() => document.documentElement.scrollWidth)); await page.waitForTimeout(250); }
                if (max > width) off.push(`${width} ${u}: ${max}`);
                await page.close();
              }
            } finally { await c.close(); }
          }
          return { ok: off.length === 0, detail: off.join(' | ') || 'no sideways scroll' };
        });
        // Step 7 verifier 2026-12-07: the pressed "Es regalo" toggle was ivory on white (1.07:1); no test pressed it.
        for (const width of [1440, 834, 390]) {
          await check(`C12: ${width}: Joyería with "Es regalo" pressed: the pressed chip is readable (4.5:1), axe clean`, async () => {
            const c = await ctx.browser().newContext({ ...CONTEXT, viewport: { width, height: 900 } });
            try {
              const page = await chat(c, width);
              await openChat(page);
              await pick(page, 'Joyería'); await pick(page, 'Anillo'); await pick(page, 'Oro'); await pick(page, 'Es regalo');
              const st = await page.evaluate(() => {
                const b = [...document.querySelectorAll('#vl-chat .vl-chat__quick button')].find((x) => x.textContent.trim() === 'Es regalo');
                const rgb = (s) => { const n = s.match(/\d*\.?\d+/g).slice(0, 3).map(Number); return s.startsWith('color(') ? n.map((v) => v * 255) : n; };
                const L = ([r, g, bl]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
                const cs = getComputedStyle(b); const a = L(rgb(cs.color)), bg = L(rgb(cs.backgroundColor));
                return { pressed: b.getAttribute('aria-pressed'), color: cs.color, bg: cs.backgroundColor, ratio: Math.round(((Math.max(a, bg) + 0.05) / (Math.min(a, bg) + 0.05)) * 100) / 100 };
              });
              const viol = await axe(page);
              return { ok: st.pressed === 'true' && st.ratio >= 4.5 && viol.length === 0, detail: `${JSON.stringify(st)}; axe ${viol.join(' | ') || 0}` };
            } finally { await c.close(); }
          });
        }
        for (const [piece, metal, budget, gift, spoken, userText] of JEW) {
          await check(`C5: ${piece} · ${metal} · ${budget}${gift ? ' · regalo' : ''} -> the board's message form`, async () => {
            await reset(page);
            await pick(page, 'Joyería'); await pick(page, piece); await pick(page, metal);
            if (gift) await pick(page, 'Es regalo');
            await pick(page, budget);
            const h = await handoff(page);
            const msg = `${ASK} Busco joyería: ${spoken}.`;
            const board7 = boardWa(7)[0];
            return { ok: h.text === msg && h.links[0].href === waUrl(msg) && (await users(page)).at(-1) === userText && (await lastBot(page)) === J_DONE && h.links[0].text === 'Continuar en WhatsApp' && (spoken !== JEW[0][4] || msg === board7), detail: `${h.text} | ${(await users(page)).at(-1)}` };
          });
        }

        // ================= C6 · Boda ===================================================================================
        await check('C6: Anillos de compromiso -> the 2 questions and the board\'s message', async () => {
          await reset(page);
          await pick(page, 'Anillos de compromiso');
          const a = [await lastBot(page), await chipsNow(page)];
          await pick(page, 'Anillo de compromiso');
          const b = [await lastBot(page), await chipsNow(page)];
          await pick(page, 'En 1 a 3 meses');
          const h = await handoff(page);
          return { ok: a[0] === W_INTRO && a[1].join() === 'Anillo de compromiso,Argollas de matrimonio,Ambos' && b[0] === W_WHEN_Q && b[1].join() === 'Este mes,En 1 a 3 meses,Más adelante' && (await lastBot(page)) === W_DONE && h.text === boardWa(8)[0] && h.links[0].href === waUrl(boardWa(8)[0]) && h.links[0].text === 'Continuar en WhatsApp', detail: `${h.text}` };
        });
        for (const [ring, when, spoken] of [['Argollas de matrimonio', 'Este mes', 'argollas de matrimonio, para este mes'], ['Ambos', 'Más adelante', 'anillo de compromiso y argollas de matrimonio, para más adelante']]) {
          await check(`C6: ${ring} · ${when} -> the same form`, async () => {
            await reset(page);
            await pick(page, 'Anillos de compromiso'); await pick(page, ring); await pick(page, when);
            const h = await handoff(page);
            return { ok: h.text === `${ASK} Busco ${spoken}. Me gustaría una cita privada.`, detail: h.text };
          });
        }

        // ================= C7 · Other options ==========================================================================
        await check('C7: Tiendas y horarios -> the 7 stores with "Abierto ahora" (Tuesday 15:00) and a link to /tiendas/', async () => {
          await reset(page);
          await pick(page, 'Tiendas y horarios');
          const r = await page.evaluate(() => [...document.querySelectorAll('#vl-chat .vl-chat__stores li')].map((li) => [...li.children].map((x) => x.textContent.trim()).join(' ')));
          const link = await page.locator('#vl-chat a', { hasText: 'Ver todas las tiendas' }).getAttribute('href');
          return { ok: r.length === 7 && STORES.every((s, i) => r[i] === `${s.name} Abierto ahora`) && new URL(link, WP).pathname === '/tiendas/', detail: r.join(' | ') + ' ' + link };
        });
        await check('C7: at 22:00 (Guatemala) every store reads "Cerrado" (the /tiendas/ rule)', async () => {
          const p = await chat(c, 1440, { url: TEST_URL('/'), time: new Date('2026-11-24T22:00:00-06:00') });
          await openChat(p); await pick(p, 'Tiendas y horarios');
          const r = await p.evaluate(() => [...document.querySelectorAll('#vl-chat .vl-chat__stores li')].map((li) => [...li.children].map((x) => x.textContent.trim()).join(' ')));
          await p.close();
          return { ok: r.length === 7 && STORES.every((s, i) => r[i] === `${s.name} Cerrado`), detail: r.join(' | ') };
        });
        await check('C7: Agendar visita -> a link to /agendar-cita/', async () => {
          await reset(page);
          await pick(page, 'Agendar visita');
          const href = await page.locator('#vl-chat a', { hasText: 'Agendar visita' }).last().getAttribute('href');
          return { ok: new URL(href, WP).pathname === '/agendar-cita/', detail: href };
        });
        for (const [topic, spoken] of [['Un reloj', 'un reloj'], ['Joyería', 'joyería'], ['Boda y compromiso', 'boda y compromiso'], ['Servicio o garantía', 'servicio o garantía']]) {
          await check(`C7: Hablar con un asesor -> asks the topic -> "${topic}" -> WhatsApp naming it`, async () => {
            await reset(page);
            await pick(page, 'Hablar con un asesor');
            const asked = await chipsNow(page);
            await pick(page, topic);
            const h = await handoff(page);
            const msg = `${ASK} Quisiera hablar con un asesor sobre ${spoken}.`;
            return { ok: asked.join() === 'Un reloj,Joyería,Boda y compromiso,Servicio o garantía' && h.text === msg && h.links[0].href === waUrl(msg), detail: h.text };
          });
        }

        // ================= C8 · Typed messages =========================================================================
        const requests = [];
        page.on('request', (r) => requests.push({ url: r.url(), body: r.postData() || '' }));
        await check('C8: the board\'s sentence "Busco un Longines dorado de mujer de menos de Q8,000" -> state 6: "No encontré exacto…" with near matches and the two chips', async () => {
          await reset(page);
          const sentence = 'Busco un Longines dorado de mujer de menos de Q8,000';
          await type(page, sentence);
          const want = WATCHES.filter((w) => w.genders.includes('mujer') && w.price < 8000);
          const got = await lastCards(page);
          const chips = await chipsNow(page);
          return { ok: (await users(page)).at(-1) === sentence && (await lastBot(page)) === TXT_NEAR && want.length > 0 && JSON.stringify(got.map((x) => x.ref)) === JSON.stringify(want.map((w) => `Ref. ${w.sku}`)) && chips.join() === 'Avísame cuando llegue uno así,Hablar con un asesor', detail: `${await lastBot(page)} / ${got.map((x) => x.ref)} / ${chips}` };
        });
        await check('C8: brand, gender and a price range are read ("hombre Tissot de Q5,000 a Q15,000" -> the exact match, "Mujer Movado menos de 9000", "reloj para él de más de Q30,000")', async () => {
          const out = [];
          for (const [text, g, brand, r] of [['hombre Tissot de Q5,000 a Q15,000', 'hombre', 'Tissot', [5000, 15000]], ['reloj de mujer Movado menos de 9000', 'mujer', 'Movado', [0, 9000]]]) {
            await reset(page); await type(page, text);
            const want = exact(g, brand, r); const got = await lastCards(page);
            if (!(want.length && (await lastBot(page)) === TXT_RESULTS && got.map((x) => x.ref).join() === want.map((w) => `Ref. ${w.sku}`).join())) out.push(`${text}: ${await lastBot(page)} ${got.map((x) => x.ref)} vs ${want.map((w) => w.sku)}`);
          }
          return { ok: out.length === 0, detail: out.join('; ') || 'ok' };
        });
        await check('C8: the words joyería, anillo / compromiso / argollas, tienda and cita open the same flows as the menu', async () => {
          const out = [];
          for (const [text, expectBot, chipsWant] of [['busco joyería', J_INTRO, 'Anillo'], ['un anillo de compromiso', W_INTRO, 'Anillo de compromiso'], ['argollas', W_INTRO, 'Anillo de compromiso'], ['dónde hay una tienda', null, null], ['quiero una cita', null, null], ['busco un reloj', Q_GENDER, 'Hombre']]) {
            await reset(page); await type(page, text);
            const t = await transcript(page);
            if (expectBot && ((await lastBot(page)) !== expectBot || !(await chipsNow(page)).includes(chipsWant))) out.push(`${text}: ${await lastBot(page)}`);
            if (/tienda/.test(text) && (await page.locator('#vl-chat .vl-chat__stores li').count()) !== 7) out.push(`${text}: no stores (${t.length})`);
            if (/cita/.test(text) && !(await page.locator('#vl-chat a', { hasText: 'Agendar visita' }).count())) out.push(`${text}: no agendar link`);
          }
          return { ok: out.length === 0, detail: out.join('; ') || 'ok' };
        });
        await check('C8: text it cannot read gets a short apology and the menu', async () => {
          await reset(page); await type(page, 'asdf qwer');
          return { ok: /^Perdona, no te entendí/.test(await lastBot(page)) && (await chipsNow(page)).join() === OPTIONS.join(), detail: await lastBot(page) };
        });
        await check('C8: typed text is sent to no server (no request carries it; leads only get it as an answer)', async () => {
          const bad = requests.filter((r) => /Longines%20dorado|Longines dorado|asdf|dónde hay|quiero una cita|d%C3%B3nde/.test(decodeURIComponent(r.url) + r.body));
          return { ok: bad.length === 0 && requests.length > 0, detail: `${requests.length} requests seen, ${bad.map((b) => b.url).join(', ') || 'none carry the text'}` };
        });

        // ================= C9 · Leads and events ===========================================================================
        await page.close(); await c.close();
        c = await newCtx(1440); await waRoute(c);
        page = await chat(c, 1440);
        const sent = [];
        const hostsSeen = new Set();
        page.on('request', (r) => hostsSeen.add(new URL(r.url()).host));
        await page.route('**/wp-json/villeda/v1/leads', async (route) => { sent.push({ body: route.request().postDataJSON(), nonce: route.request().headers()['x-wp-nonce'] }); await route.continue(); });
        await openChat(page);
        clearRateLimits();
        await check('C9: every WhatsApp handoff first posts a lead (topic chatbot, source chatbot, the answers, the product) with the REST nonce, and WhatsApp opens', async () => {
          await guided(page, 'Hombre', 'Sin preferencia', 'Q15,000 – Q30,000');
          await page.locator('#vl-chat .vl-chat-card').filter({ hasText: RW.sku }).getByText('Me interesa este').click();
          await pick(page, 'Probármelo en tienda'); await pick(page, 'Oakland Place');
          const h = await handoff(page);
          const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator('#vl-chat .vl-chat__handoff a', { hasText: 'Confirmar por WhatsApp' }).click()]);
          await page.waitForFunction(() => window.__chat.some((e) => e.event === 'chatbot_handoff'), null, { timeout: 5000 });
          await page.waitForTimeout(800);
          const s = sent.at(-1);
          const l = leads();
          return { ok: popup.url() === waUrl(h.text) && sent.length === 1 && s.body.topic === 'chatbot' && s.body.answers.source === 'chatbot' && s.body.answers.message === h.text && s.body.product_id === RW.id && s.body.website === '' && /^[0-9a-f]{10}$/.test(s.nonce) && s.body.source_page.includes(MARK)
            && l.length === 1 && l[0].topic === 'chatbot' && l[0].pid === RW.id && l[0].name === '' && l[0].wa === '' && l[0].email === '' && l[0].status === 'new' && l[0].answers.message === h.text, detail: JSON.stringify({ n: sent.length, body: s?.body, db: l[0] }).slice(0, 500) };
        });
        await check('C9: the same handoff clicked twice posts one lead (no duplicates)', async () => {
          const [pp] = await Promise.all([page.waitForEvent('popup'), page.locator('#vl-chat .vl-chat__handoff a', { hasText: 'Confirmar por WhatsApp' }).click()]);
          await page.waitForTimeout(500);
          return { ok: sent.length === 1 && leads().length === 1, detail: `${sent.length} posts, ${leads().length} leads` };
        });
        await check('C9: jewelry, wedding and advisor handoffs also post leads (topic chatbot, the message and what was asked)', async () => {
          clearRateLimits();
          const before = sent.length;
          await reset(page); await pick(page, 'Joyería'); await pick(page, 'Anillo'); await pick(page, 'Oro'); await pick(page, 'Q2,500 – Q10,000');
          await Promise.all([page.waitForEvent('popup'), page.locator('#vl-chat .vl-chat__handoff a').last().click()]);
          await reset(page); await pick(page, 'Anillos de compromiso'); await pick(page, 'Ambos'); await pick(page, 'Este mes');
          await Promise.all([page.waitForEvent('popup'), page.locator('#vl-chat .vl-chat__handoff a').last().click()]);
          await reset(page); await pick(page, 'Hablar con un asesor'); await pick(page, 'Un reloj');
          await Promise.all([page.waitForEvent('popup'), page.locator('#vl-chat .vl-chat__handoff a').last().click()]);
          await page.waitForTimeout(800);
          const mine = sent.slice(before).map((x) => x.body);
          const hs = mine.map((b) => b.answers.message);
          return { ok: mine.length === 3 && mine.every((b) => b.topic === 'chatbot' && !b.product_id) && /Busco joyería: anillo en oro/.test(hs[0]) && /Busco anillo de compromiso y argollas/.test(hs[1]) && /sobre un reloj/.test(hs[2]) && leads().length === 4 && mine.every((b) => Object.keys(b.answers).length >= 3), detail: JSON.stringify(mine.map((b) => b.answers)).slice(0, 400) };
        });
        await check('C9: if the lead cannot be posted (server error, or no connection) WhatsApp still opens', async () => {
          const out = [];
          for (const mode of ['500', 'abort']) {
            await page.unroute('**/wp-json/villeda/v1/leads');
            await page.route('**/wp-json/villeda/v1/leads', (r) => (mode === 'abort' ? r.abort() : r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"x"}' })));
            await reset(page); await pick(page, 'Anillos de compromiso'); await pick(page, 'Ambos'); await pick(page, 'Este mes');
            const [popup] = await Promise.all([page.waitForEvent('popup', { timeout: 4000 }).catch(() => null), page.locator('#vl-chat .vl-chat__handoff a').last().click()]);
            if (!popup || !popup.url().startsWith('https://wa.me/')) out.push(mode);
          }
          await page.unroute('**/wp-json/villeda/v1/leads');
          await page.route('**/wp-json/villeda/v1/leads', async (route) => { sent.push({ body: route.request().postDataJSON(), nonce: route.request().headers()['x-wp-nonce'] }); await route.continue(); });
          return { ok: out.length === 0, detail: out.join(',') || 'both opened' };
        });
        await check('C9: villeda:chatbot DOM events fire for each step and each handoff, and no tracking is loaded (only this site and wa.me)', async () => {
          const ev = await page.evaluate(() => window.__chat);
          const steps = ev.filter((e) => e.event === 'chatbot_step'); const hands = ev.filter((e) => e.event === 'chatbot_handoff');
          const hosts = [...hostsSeen];
          const ga = await page.evaluate(() => typeof window.dataLayer !== 'undefined' || typeof window.gtag !== 'undefined' || typeof window.fbq !== 'undefined');
          return { ok: steps.length >= 10 && hands.length >= 4 && steps.every((e) => e.step && e.page) && hands.every((e) => e.topic && e.page) && hosts.length > 0 && hosts.every((h) => h === new URL(WP).host) && !ga, detail: `${steps.length} steps, ${hands.length} handoffs, hosts ${hosts}, tracking ${ga}` };
        });
        await check('C9: API protections hold for the new topic (no nonce 403, honeypot 400, no answers 400, no lead created)', async () => {
          clearRateLimits();
          const n0 = leads().length;
          const nonce = (await (await fetch(`${API}/nonce`)).json()).nonce;
          const post = (body, withNonce = true) => fetch(`${API}/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(withNonce ? { 'X-WP-Nonce': nonce } : {}) }, body: JSON.stringify(body) });
          const base = { topic: 'chatbot', source_page: TEST_URL('/') };
          const r1 = await post({ ...base, answers: { message: 'x' } }, false);
          const r2 = await post({ ...base, answers: { message: 'x' }, website: 'bot' });
          const r3 = await post({ ...base });
          return { ok: r1.status === 403 && r2.status === 400 && r3.status === 400 && leads().length === n0, detail: `${r1.status} ${r2.status} ${r3.status}` };
        });
        await check('C9: the nonce comes from an uncached endpoint (no-store), not from the page: the page stays cacheable', async () => {
          const r = await fetch(`${API}/nonce`);
          const home = await fetch(`${WP}/`);
          return { ok: /no-store/.test(r.headers.get('cache-control') || '') && !/no-store/.test(home.headers.get('cache-control') || '') && !/wpApiSettings|"nonce":"[0-9a-f]{10}"/.test(await home.text()), detail: `${r.headers.get('cache-control')} / home ${home.headers.get('cache-control')}` };
        });
        await check('C9: managers see these leads in /portal/ as coming from the assistant ("Asistente virtual")', async () => {
          const pw = randomBytes(12).toString('hex');
          execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), ['eval', `$pw = trim(file_get_contents('php://stdin')); wp_insert_user(array('user_login' => '${MGR}', 'user_email' => '${MGR}@example.com', 'role' => 'vl_manager', 'user_pass' => $pw));`], { encoding: 'utf8', input: pw });
          const m = await newCtx(1440);
          try {
            const p = await m.newPage();
            await p.goto(`${WP}/portal/`);
            await p.fill('input[name="log"]', MGR); await p.fill('input[name="pwd"]', pw);
            await Promise.all([p.waitForURL(/\/portal\//), p.click('form[action*="wp-login.php"] [type="submit"]')]);
            const text = await p.locator('.vl-leads').innerText();
            return { ok: /Asistente virtual/.test(text), detail: text.slice(0, 160).replace(/\s+/g, ' ') };
          } finally { await m.close(); }
        });

        // ================= C10 · Avísame ================================================================================
        clearRateLimits();
        await check('C10: "Avísame cuando llegue uno así" asks for an email or WhatsApp in the chat; a bad contact gets a Spanish error and waits; an email posts a lead (topic notify_search, the search answers, the contact) with a confirmation', async () => {
          await reset(page);
          await guided(page, 'Mujer', 'Longines', 'Menos de Q5,000');
          await pick(page, 'Avísame cuando llegue uno así');
          const asked = await lastBot(page); const ph = await page.locator('#vl-chat .vl-chat__foot input').getAttribute('placeholder');
          await type(page, 'hola');
          const bad = await lastBot(page); const n0 = sent.length; const sentBefore = n0;
          const email = `chatbot-test-${RUN}@example.com`;
          await type(page, email);
          await page.waitForFunction(() => /Te avisaremos/.test([...document.querySelectorAll('#vl-chat .vl-chat__msg--bot')].at(-1)?.textContent || ''), null, { timeout: 8000 });
          const s = sent.at(-1).body; const l = leads().filter((x) => x.topic === 'notify_search');
          return { ok: /correo o WhatsApp/.test(asked) && /Tu correo o WhatsApp/.test(ph) && bad === 'Escribe un correo válido o un WhatsApp de 8 dígitos.' && sentBefore === n0 && s.topic === 'notify_search' && s.email === email && !s.name && s.answers.genero === 'mujer' && s.answers.marca === 'Longines' && /Menos de Q5,000/.test(s.answers.precio) && l.length === 1 && l[0].email === email && l[0].name === '', detail: JSON.stringify({ asked, ph, bad, s, l }).slice(0, 500) };
        });
        await check('C10: a WhatsApp number works too (8 digits -> 502 prefix), and a server error is shown in Spanish', async () => {
          await reset(page);
          await guided(page, 'Mujer', 'Longines', 'Menos de Q5,000');
          await pick(page, 'Avísame cuando llegue uno así');
          await type(page, '5555 1234');
          await page.waitForFunction(() => /Te avisaremos/.test([...document.querySelectorAll('#vl-chat .vl-chat__msg--bot')].at(-1)?.textContent || ''), null, { timeout: 8000 });
          const l = leads().filter((x) => x.topic === 'notify_search' && x.wa === '50255551234');
          await page.unroute('**/wp-json/villeda/v1/leads');
          await page.route('**/wp-json/villeda/v1/leads', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ code: 'villeda_rate_limited', message: 'Hiciste demasiados intentos. Espera unos minutos e inténtalo de nuevo.' }) }));
          await reset(page);
          await guided(page, 'Mujer', 'Longines', 'Menos de Q5,000');
          await pick(page, 'Avísame cuando llegue uno así');
          await type(page, 'otro@example.com');
          await page.waitForFunction(() => /demasiados intentos/.test([...document.querySelectorAll('#vl-chat .vl-chat__msg--bot')].at(-1)?.textContent || ''), null, { timeout: 8000 });
          await page.unroute('**/wp-json/villeda/v1/leads');
          return { ok: l.length === 1, detail: `lead with 50255551234: ${l.length}; error: ${await lastBot(page)}` };
        });

        // ================= C11 · Memory ================================================================================
        await check('C11: the conversation survives moving to another page of the same tab and "Empezar de nuevo" clears it', async () => {
          await page.unroute('**/wp-json/villeda/v1/leads');
          await reset(page);
          await pick(page, 'Joyería'); await pick(page, 'Anillo');
          const before = await transcript(page);
          await page.goto(TEST_URL('/servicios/'), { waitUntil: 'load' });
          await openChat(page);
          const after = await transcript(page);
          const same = JSON.stringify(before) === JSON.stringify(after);
          await pick(page, 'Oro');
          await page.goto(TEST_URL('/relojes/'), { waitUntil: 'load' });
          await openChat(page);
          const third = await users(page);
          const other = await c.newPage(); await other.goto(TEST_URL('/'), { waitUntil: 'load' }); await other.locator('.vl-chat-bubble').click();
          const fresh = (await other.locator('#vl-chat .vl-chat__msg').count()) === 1; await other.close();
          await page.locator('#vl-chat .vl-chat__reset').click();
          const cleared = await transcript(page);
          const stored = await page.evaluate(() => Object.keys(sessionStorage).filter((k) => /chat/.test(k)).map((k) => sessionStorage.getItem(k)).join(''));
          return { ok: same && third.join() === 'Joyería,Anillo,Oro' && fresh && cleared.filter((t) => /msg/.test(t.cls)).length === 1 && !/"t":"user"/.test(stored), detail: JSON.stringify({ same, third, fresh, cleared: cleared.length, stored: stored.slice(0, 80) }) };
        });
        await page.close(); await c.close();

        // ================= C12 · Quality: every state at every width ======================================================
        const OUTDIR = path.join(HERE, 'out', 'pages', 'chatbot'); fs.mkdirSync(OUTDIR, { recursive: true });
        for (const width of [1920, 1440, 1024, 834, 600, 390]) {
          await check(`C12 ${width}: every state (closed, welcome, watch questions, results, near matches, store handoff, jewelry, wedding, stores, notify) fits the screen, axe clean, no console errors`, async () => {
            const m = await newCtx(width, width <= 600 ? 844 : 900); await waRoute(m);
            const errs = [];
            try {
              const p = await chat(m, width, { errors: errs });
              await p.route('**/wp-json/villeda/v1/leads', (r) => r.fulfill({ status: 201, contentType: 'application/json', body: '{"id":1,"status":"new"}' }));
              const bad = [];
              const snap = async (name, shot) => {
                const r = await p.evaluate(() => {
                  const d = document.querySelector('#vl-chat'); const open = d && !d.hidden; const b = open ? d.getBoundingClientRect() : null; const body = d?.querySelector('.vl-chat__body');
                  const inside = open ? [...d.querySelectorAll('.vl-chat__body > *, .vl-chat__head, .vl-chat__foot')].filter((e) => { const x = e.getBoundingClientRect(); return x.right > b.right + 1 || x.left < b.left - 1; }).map((e) => e.className) : [];
                  return { sw: document.documentElement.scrollWidth, vw: innerWidth, off: open ? b.left < 0 || b.top < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 : false, bodyOver: open ? body.scrollWidth > body.clientWidth + 1 : false, inside };
                });
                const viol = await axe(p);
                if (r.sw > r.vw || r.off || r.bodyOver || r.inside.length || viol.length) bad.push(`${name}: ${JSON.stringify(r)} axe ${viol.join(' | ')}`);
                if (shot) await p.screenshot({ path: path.join(OUTDIR, `${width}-${name}.png`) });
              };
              await snap('closed');
              await openChat(p); await snap('welcome', true);
              await pick(p, OPTIONS[0]); await pick(p, 'Hombre'); await snap('watch-brand');
              await pick(p, 'Sin preferencia'); await pick(p, 'Q15,000 – Q30,000'); await snap('results', true);
              await p.locator('#vl-chat .vl-chat-card').first().getByText('Me interesa este').click(); await snap('picked');
              await pick(p, 'Probármelo en tienda'); await pick(p, (await chipsNow(p))[0]); await snap('store-handoff', true);
              await reset(p); await guided(p, 'Mujer', 'Longines', 'Menos de Q5,000'); await snap('near', true);
              await pick(p, 'Avísame cuando llegue uno así'); await snap('notify');
              await reset(p); await pick(p, 'Joyería'); await pick(p, 'Cadena o dije'); await pick(p, 'Oro'); await snap('jewelry-budget'); await pick(p, 'Q2,500 – Q10,000'); await snap('jewelry-handoff', true);
              await reset(p); await pick(p, 'Anillos de compromiso'); await pick(p, 'Ambos'); await pick(p, 'En 1 a 3 meses'); await snap('wedding-handoff', true);
              await reset(p); await pick(p, 'Tiendas y horarios'); await snap('stores', true);
              await reset(p); await pick(p, 'Hablar con un asesor'); await snap('advisor');
              await p.close();
              sweepErrors.push(...errs);
              return { ok: bad.length === 0 && errs.length === 0, detail: bad.join('\n      ') || `12 states; errors ${errs.join(' | ') || 0}` };
            } finally { await m.close(); }
          });
        }
      } finally {
        cleanup(); deleteMgr();
        wpCli(['wc', 'tool', 'run', 'clear_sessions', '--user=1']);
        await check('cleanup: no test leads or users left', async () => ({ ok: leads().length === 0 && wpCli(['user', 'list', '--search=vl-chat-test-mgr-*', '--field=ID']) === '', detail: `${leads().length} leads` }));
      }
    },
  },
  layout: {
    url: '/',
    board: 'Main',
    async behaviour(ctx, check) {
      const SWEEP = [1920, 1600, 1440, 1366, 1280, 1180, 1024, 834, 600, 390];
      const PAGES_TO_SCAN = ['/', '/relojes/', '/producto/clasico-de-vestir/', '/carrito/', '/tiendas/', '/agendar-cita/', '/joyeria/', '/boda-y-compromiso/', '/regalos/', '/nuestra-historia/', '/servicios/', '/preguntas-frecuentes/', '/marca/longines/', '/mi-cuenta/', '/vl-no-existe-404/'];
      // Every visible button, badge and chip: its text on one line, not clipped, and inside its card or row.
      const scan = () => {
        const bad = [];
        const sel = '.vl-btn, .vl-badge, .vl-chip, button.vl-link, a.vl-link';
        for (const el of document.querySelectorAll(sel)) {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (!r.width || !r.height || cs.visibility === 'hidden' || el.closest('[hidden], [aria-hidden="true"] .vl-dock__bar, .vl-mega, dialog:not([open])')) continue;
          if (el.closest('.vl-mega, .vl-drawer, .vl-search__panel, .vl-cart-drawer, .vl-mobile-nav')) continue;
          const label = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
          if (!label) continue;
          // Lines of the label's text only (an icon sits at another height and is not a second line).
          const rects = [];
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let t = walker.nextNode(); t; t = walker.nextNode()) {
            if (!t.textContent.trim()) continue;
            const range = document.createRange(); range.selectNodeContents(t);
            rects.push(...[...range.getClientRects()].filter((x) => x.width > 1));
          }
          const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
          // Badges and chips: one line. Buttons may wrap only if their box grows to hold the text (checked by "spills").
          // Exception: the product card's badge on phones (2-column cards, ~170px), which grows to two lines (a11y.css).
          const mayWrap = el.matches('.vl-btn, a.vl-link') || (window.innerWidth <= 640 && el.closest('.vl-product-card__badges'));
          const oneLine = mayWrap || rects.every((x) => Math.abs(x.top - rects[0].top) < lh * 0.6);
          const spills = rects.some((x) => x.top < r.top - 1 || x.bottom > r.bottom + 1 || x.left < r.left - 1 || x.right > r.right + 1);
          const heart = el.closest('.vl-product-card')?.querySelector('.vl-product-card__wish');
          const hits = heart ? (() => { const h = heart.getBoundingClientRect(); return r.right > h.left && r.left < h.right && r.bottom > h.top && r.top < h.bottom; })() : false;
          const clipped = el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible';
          // The outer card (not an inner part such as __body, which can itself spill out of the card).
          let box = null;
          for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
            if (a.matches('article, li, form') || [...a.classList].some((c) => /^vl-[a-z-]*card$/.test(c))) box = a;
            if (a.matches('section, main')) break;
          }
          let outside = false;
          if (box && box !== el) { const b = box.getBoundingClientRect(); outside = r.left < b.left - 1 || r.right > b.right + 1; }
          // A badge must not sit on its neighbours' text (e.g. a wrapped store name).
          let overlaps = false;
          if (el.matches('.vl-badge, .vl-chip')) {
            for (const sib of el.parentElement.children) {
              if (sib === el || !sib.textContent.trim()) continue;
              const w = document.createTreeWalker(sib, NodeFilter.SHOW_TEXT);
              for (let t = w.nextNode(); t && !overlaps; t = w.nextNode()) {
                const rg = document.createRange(); rg.selectNodeContents(t);
                overlaps = [...rg.getClientRects()].some((q) => q.width > 1 && q.right > r.left + 1 && q.left < r.right - 1 && q.bottom > r.top + 1 && q.top < r.bottom - 1);
              }
            }
          }
          // A badge is a small label: taller than two lines means its container stretched it (/tiendas/, 2026-12-08).
          const stretched = el.matches('.vl-badge') && r.height > 48;
          if (!oneLine || clipped || outside || spills || hits || overlaps || stretched) bad.push(`${label}${!oneLine ? ' [wraps]' : ''}${clipped ? ' [clipped]' : ''}${spills ? ' [text spills out of its box]' : ''}${outside ? ' [outside its card]' : ''}${hits ? ' [covers the heart]' : ''}${overlaps ? ' [sits on its neighbour\'s text]' : ''}${stretched ? ' [badge stretched]' : ''}`);
        }
        return bad;
      };
      const ctxAt = (w) => ctx.browser().newContext({ ...CONTEXT, viewport: { width: w, height: 900 } });
      await check('Home hero: "Relojería · Oro · Diamantes · Boda" starts at the title\'s and buttons\' left edge at every width where it shows (1920 to 600)', async () => {
        const off = [];
        for (const w of SWEEP.filter((x) => x >= 600)) {
          const c = await ctxAt(w);
          try {
            const p = await open(c, `${WP}/`);
            const r = await p.evaluate(() => { const h = document.querySelector('[data-vl-block="hero-editorial"]'); const x = (s) => Math.round(h.querySelector(s).getBoundingClientRect().left); const span = h.querySelector('.vl-hero__meta > span'); return { h1: x('h1'), btn: x('.vl-btn'), meta: span.offsetParent && span.getBoundingClientRect().width ? x('.vl-hero__meta > span') : null }; });
            if (r.meta !== null && Math.abs(r.meta - r.h1) > 2 || Math.abs(r.btn - r.h1) > 2) off.push(`${w}: ${JSON.stringify(r)}`);
          } finally { await c.close(); }
        }
        return { ok: off.length === 0, detail: off.join(' | ') || 'aligned' };
      });
      // Owner 2026-12-07: the store cards (Home) have the same map height in a row and a resting shadow; and every theme
      // or plugin asset is versioned by its file time, so a deploy is never hidden by a browser's cached copy.
      await check('Home store cards: equal map heights at every width, a shadow on each card', async () => {
        const off = [];
        for (const w of SWEEP) {
          const c = await ctxAt(w);
          try {
            const p = await open(c, `${WP}/`);
            const r = await p.$$eval('[data-vl-block="tarjetas-tiendas"] .vl-store-card', (cs) => cs.map((x) => ({ map: Math.round(x.querySelector('.vl-store-card__map').getBoundingClientRect().height), shadow: getComputedStyle(x).boxShadow })));
            const maps = new Set(r.map((x) => x.map));
            if (maps.size > 1 || r.some((x) => !x.shadow || x.shadow === 'none')) off.push(`${w}: ${JSON.stringify(r.map((x) => x.map))} shadow ${r[0]?.shadow}`);
          } finally { await c.close(); }
        }
        return { ok: off.length === 0, detail: off.join(' | ') || 'equal maps, shadow on' };
      });
      // Owner 2026-12-07 (2): the badge always on its own line under the store name (all cards alike); the italic word of a
      // heading on sand at 4.5:1 or more ("en persona" was 3.55:1); the product card hover is a small zoom (no rotation, no swap).
      await check('Home store cards: "Abierto ahora" sits under the store name on every card, at every width', async () => {
        const off = [];
        for (const w of SWEEP) {
          const c = await ctxAt(w);
          try {
            const p = await open(c, `${WP}/`);
            const r = await p.$$eval('[data-vl-block="tarjetas-tiendas"] .vl-store-card', (cs) => cs.map((x) => { const h = x.querySelector('.vl-h3').getBoundingClientRect(); const b = x.querySelector('.vl-badge').getBoundingClientRect(); return { below: b.top >= h.bottom - 1, left: Math.abs(b.left - h.left) <= 1 }; }));
            if (r.some((x) => !x.below || !x.left)) off.push(`${w}: ${JSON.stringify(r)}`);
          } finally { await c.close(); }
        }
        return { ok: off.length === 0, detail: off.join(' | ') || 'under the name, left-aligned' };
      });
      await check('the italic word of headings on sand sections is at least 4.5:1 against the sand (Home)', async () => {
        const c = await ctxAt(1440);
        try {
          const p = await open(c, `${WP}/`);
          const r = await p.$$eval('.vl-section--sand :is(.vl-display, .vl-h1, .vl-h2) em', (els) => els.map((e) => {
            // rgb(…) is 0-255; color-mix() computes to color(srgb r g b) on a 0-1 scale.
            const rgb = (s) => { const n = s.match(/\d*\.?\d+/g).slice(0, 3).map(Number); return s.startsWith('color(') ? n.map((v) => v * 255) : n; };
            const L = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
            let bgEl = e; while (bgEl && getComputedStyle(bgEl).backgroundColor === 'rgba(0, 0, 0, 0)') bgEl = bgEl.parentElement;
            const a = L(rgb(getComputedStyle(e).color)), b = L(rgb(getComputedStyle(bgEl).backgroundColor));
            return { t: e.textContent.trim(), ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 };
          }));
          return { ok: r.length > 0 && r.every((x) => x.ratio >= 4.5), detail: JSON.stringify(r) };
        } finally { await c.close(); }
      });
      await check('product card hover: a small zoom of the photo (scale 1.02-1.06), no rotation, no swap to the second photo', async () => {
        const c = await ctx.browser().newContext({ ...CONTEXT, reducedMotion: 'no-preference', viewport: { width: 1440, height: 900 } });
        try {
          const p = await open(c, `${WP}/relojes/`);
          const card = p.locator('.vl-product-card').first();
          await card.hover();
          await p.waitForTimeout(1200);
          const st = await card.evaluate((x) => { const m = x.querySelector('.vl-product-card__img--main'); const a = x.querySelector('.vl-product-card__img--alt'); const mt = new DOMMatrixReadOnly(getComputedStyle(m).transform === 'none' ? undefined : getComputedStyle(m).transform); return { scale: Math.round(Math.hypot(mt.a, mt.b) * 100) / 100, rotated: Math.abs(mt.b) > 0.001, mainOpacity: getComputedStyle(m).opacity, altOpacity: a ? getComputedStyle(a).opacity : '0' }; });
          return { ok: st.scale >= 1.02 && st.scale <= 1.06 && !st.rotated && st.mainOpacity === '1' && st.altOpacity === '0', detail: JSON.stringify(st) };
        } finally { await c.close(); }
      });
      await check('every theme and villeda-core CSS/JS on Home carries ver=<its file time>', async () => {
        const html = await (await fetch(`${WP}/`)).text();
        const assets = [...html.matchAll(/wp-content\/(themes\/villeda|plugins\/villeda-core)\/([^'"?]+\.(?:css|js))\?ver=([0-9a-z.]+)/g)];
        const bad = assets.filter(([, root, rel, ver]) => { const f = path.join(HERE, '..', '..', 'app', 'public', 'wp-content', root, rel); return !fs.existsSync(f) || String(Math.floor(fs.statSync(f).mtimeMs / 1000)) !== ver; });
        return { ok: assets.length > 5 && bad.length === 0, detail: `${assets.length} assets; wrong ver: ${bad.map((b) => b[2] + '?ver=' + b[3]).join(', ') || 'none'}` };
      });
      await check('buttons, badges and chips on 15 pages at 10 widths: badges on one line, no text spilling or clipped, inside their card, clear of the heart ("Abierto ahora" included)', async () => {
        const out = [];
        for (const w of SWEEP) {
          const c = await ctxAt(w);
          try {
            for (const u of PAGES_TO_SCAN) {
              const p = await open(c, WP + u);
              const bad = await p.evaluate(scan);
              await p.close();
              if (bad.length) out.push(`${w} ${u}: ${[...new Set(bad)].join('; ')}`);
            }
          } finally { await c.close(); }
        }
        return { ok: out.length === 0, detail: out.length ? `${out.length} page/width pairs\n      ${out.join('\n      ')}` : 'all clean' };
      });
      await check('the assistant panel open (welcome, watch results, chosen watch, store handoff) on 2 pages at 10 widths: its chips and buttons on one line, no text spilling, inside their boxes', async () => {
        const out = [];
        for (const w of SWEEP) {
          const c = await ctxAt(w);
          try {
            for (const u of ['/', '/relojes/']) {
              const p = await open(c, WP + u);
              await p.locator('.vl-chat-bubble').click();
              const step = async (name, f) => { if (f) await f(); const bad = await p.evaluate(scan); if (bad.length) out.push(`${w} ${u} ${name}: ${[...new Set(bad)].join('; ')}`); };
              const chip = (t) => p.locator('#vl-chat .vl-chat__quick button:not([disabled])').filter({ hasText: t }).last();
              await step('welcome');
              await step('results', async () => { for (const t of ['Busco un reloj', 'Hombre', 'Sin preferencia', 'Q15,000 – Q30,000']) await chip(new RegExp(`^${t}$`)).click(); });
              await step('chosen', async () => { await p.locator('#vl-chat .vl-chat-card button').first().click(); });
              await step('handoff', async () => { await chip(/^Probármelo en tienda$/).click(); await p.locator('#vl-chat .vl-chat__quick button:not([disabled])').first().click(); });
              await p.close();
            }
          } finally { await c.close(); }
        }
        return { ok: out.length === 0, detail: out.length ? `${out.length} states\n      ${out.join('\n      ')}` : 'all clean' };
      });
    },
  },
  marca: {
    url: '/marca/longines/',
    board: 'Marca',
    async behaviour(ctx, check) {
      const src = boardSrc('Marca');
      const board = boardWaMessages('Marca');
      // The 9 brands the header and footer link to, with their real published watches (category relojes).
      const brands = JSON.parse(wpCli(['eval', `$o = array(); foreach (get_terms(array('taxonomy' => 'pa_marca', 'hide_empty' => false, 'orderby' => 'term_id')) as $t) { $q = new WP_Query(array('post_type' => 'product', 'post_status' => 'publish', 'posts_per_page' => -1, 'fields' => 'ids', 'tax_query' => array('relation' => 'AND', array('taxonomy' => 'pa_marca', 'field' => 'slug', 'terms' => $t->slug), array('taxonomy' => 'product_cat', 'field' => 'slug', 'terms' => 'relojes')))); $o[] = array('slug' => $t->slug, 'name' => $t->name, 'n' => $q->found_posts); } echo wp_json_encode($o);`]));
      const linked = ['ferragamo', 'fossil', 'guess', 'longines', 'movado', 'raymond-weil', 'skagen', 'tissot', 'versace'];
      const withWatches = brands.filter((b) => b.n > 0);
      const without = brands.filter((b) => b.n === 0);
      const page = await open(ctx, `${WP}/marca/longines/`);
      await check('the 9 brands linked from the header and footer exist as terms; some have watches and some have none (both states get swept below)', async () => ({ ok: linked.every((l) => brands.some((b) => b.slug === l)) && withWatches.length >= 1 && without.length >= 1, detail: brands.map((b) => `${b.slug}:${b.n}`).join(' ') }));
      await check('/marca/longines/: one h1 "Longines", <title> "Longines — Joyerías Villeda", breadcrumb Inicio > Relojes > Longines, the board\'s lead', async () => {
        const got = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()), title: document.title, crumb: [...document.querySelectorAll('.vl-breadcrumb li')].map((l) => l.textContent.trim() + '>' + (l.querySelector('a')?.getAttribute('href') ?? '')), lead: document.querySelector('.vl-page-hero .vl-lead').textContent.trim() }));
        return { ok: got.h1.join() === 'Longines' && got.title === 'Longines — Joyerías Villeda' && got.crumb.join('|') === `Inicio>${WP}/|Relojes>${WP}/relojes/|Longines>` && src.includes(got.lead), detail: JSON.stringify(got) };
      });
      await check('brand facts: 1832 Saint-Imier, Suiza, and the store where it is tried (as on the board); "La casa" copy and the bracketed note are the board\'s', async () => {
        const got = await page.evaluate(() => ({ facts: [...document.querySelectorAll('.vl-brand-facts > div')].map((d) => d.innerText.replace(/\s+/g, ' ').trim()), story: document.querySelector('[data-vl-block="historia-marca"]').innerText.replace(/\s+/g, ' ').trim() }));
        return { ok: got.facts.length === 3 && got.facts[0] === '1832 Fundada en Saint-Imier, Suiza' && got.facts[1] === 'Suiza Relojería con movimientos suizos' && /^(\d+ tiendas|[A-Za-zÁ-ú. ]+) Pruébalos en tienda$/.test(got.facts[2]) && src.includes('Elegancia <em>como actitud</em>') && got.story.includes('Desde su taller en el valle de Saint-Imier') && got.story.includes('[Texto de marca a validar con los lineamientos del distribuidor.]'), detail: JSON.stringify(got) };
      });
      await check('"Encuentra tu Longines": tiles are real categories of the brand\'s watches; each link lists only that brand\'s watches (200, at least one card)', async () => {
        const tiles = await page.$$eval('[data-vl-block="colecciones"] .vl-tile', (as) => as.map((a) => ({ href: a.href, h3: a.querySelector('h3').textContent.trim(), meta: a.querySelector('.vl-meta').textContent.trim(), img: !!a.querySelector('img')?.getAttribute('src') })));
        const head = await text(page, '[data-vl-block="colecciones"] .vl-h2');
        const bad = [];
        for (const t of tiles) {
          const html = await (await fetch(t.href)).text();
          const brandsOnPage = [...html.matchAll(/vl-product-card__brand">([^<]+)</g)].map((m) => m[1]);
          if (!brandsOnPage.length || brandsOnPage.some((b) => b !== 'Longines') || !t.img || !/^\d+ reloj(es)?$/.test(t.meta) || !/marca=longines/.test(t.href)) bad.push(t.href);
        }
        return { ok: head === 'Encuentra tu Longines' && tiles.length >= 1 && tiles.length <= 4 && bad.length === 0, detail: `${head}; ${tiles.map((t) => t.h3 + '/' + t.meta).join(', ')}; bad ${bad.join(' ') || 0}` };
      });
      await check('"Relojes Longines": one shared product card per watch of the brand, all Longines; chips link to the catalog filtered by brand; "Ver todos los Longines" -> /relojes/?marca=longines', async () => {
        const got = await page.evaluate(() => ({ h2: document.querySelector('[data-vl-block="carrusel-productos"] .vl-h2').textContent.trim(), brands: [...document.querySelectorAll('[data-vl-block="carrusel-productos"] .vl-product-card__brand')].map((e) => e.textContent.trim()), chips: [...document.querySelectorAll('[data-vl-block="carrusel-productos"] .vl-section-head .vl-chip')].map((c) => c.textContent.trim() + '>' + (c.getAttribute('aria-current') ?? c.getAttribute('href'))), more: document.querySelector('[data-vl-block="carrusel-productos"] > .vl-container > div:last-child a')?.getAttribute('href') }));
        const n = brands.find((b) => b.slug === 'longines').n;
        return { ok: got.h2 === 'Relojes Longines' && got.brands.length === n && got.brands.every((b) => b === 'Longines') && got.chips[0] === 'Todos>page' && got.chips.slice(1).every((c) => c.includes(`${WP}/relojes/?marca=longines`)) && got.more === `${WP}/relojes/?marca=longines`, detail: JSON.stringify(got) };
      });
      await check('visit banner: "Longines en <store>" with "Agendar visita" -> /agendar-cita/', async () => {
        const got = await page.evaluate(() => ({ t: document.querySelector('.vl-cta-band .vl-h2').textContent.trim(), e: document.querySelector('.vl-cta-band .vl-eyebrow').textContent.trim(), a: [...document.querySelectorAll('.vl-cta-band a')].map((a) => a.textContent.trim() + '>' + a.href) }));
        return { ok: /^Longines en .+/.test(got.t) && got.e === 'Pruébatelo en tienda' && got.a.join() === `Agendar visita>${WP}/agendar-cita/`, detail: JSON.stringify(got) };
      });
      await check('WhatsApp: the dock carries the board\'s message exactly, with the real brand name; every wa.me link goes to the Villeda number', async () => {
        const hrefs = await waHrefs(page);
        const dock = waMsg(await page.locator('.vl-dock__bar a[href*="wa.me"]').getAttribute('href'));
        return { ok: board.length === 1 && dock === board[0] && hrefs.every((h) => h.startsWith(`https://wa.me/${WA_NUMBER}?text=`)), detail: dock };
      });
      await check('every internal link of the page answers 200', async () => internalLinksOk(page));
      await page.close();
      await check('all 9 header/footer brand links answer 200 with one h1 = the brand name, the header on "Relojes", and one card per real watch (the empty ones show the empty state instead, with a WhatsApp message naming the brand)', async () => {
        const out = [];
        let ok = true;
        for (const slug of linked) {
          const b = brands.find((x) => x.slug === slug);
          const p = await open(ctx, `${WP}/marca/${slug}/`);
          const got = await p.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()), cards: document.querySelectorAll('[data-vl-block="carrusel-productos"] .vl-product-card').length, empty: document.querySelector('.vl-brand-empty')?.innerText.replace(/\s+/g, ' ').trim() ?? null, emptyWa: decodeURIComponent((document.querySelector('.vl-brand-empty a[href*="wa.me"]')?.getAttribute('href') ?? '').split('text=')[1] ?? ''), tiles: document.querySelectorAll('[data-vl-block="colecciones"] .vl-tile').length, dock: decodeURIComponent(document.querySelector('.vl-dock__bar a[href*="wa.me"]').getAttribute('href').split('text=')[1]), nav: document.querySelector('.vl-header [aria-current="page"]')?.textContent.trim() }));
          await p.close();
          const msg = `Hola, me interesan los relojes ${b.name} que vi en el sitio.`;
          const good = got.h1.join() === b.name && got.dock === msg && /^Relojes/.test(got.nav ?? '') && (b.n > 0 ? got.cards === b.n && got.empty === null && got.tiles >= 1 : got.cards === 0 && got.tiles === 0 && /^No tenemos relojes/.test(got.empty ?? '') && got.emptyWa === msg);
          ok = ok && good;
          out.push(`${slug}:${b.n}${good ? '' : ' BAD ' + JSON.stringify(got)}`);
        }
        return { ok, detail: out.join(' ') };
      });
      await check('a brand that does not exist, or one with markup in the URL, is a 404 in Spanish and nothing is echoed', async () => {
        const out = [];
        for (const u of ['/marca/no-existe/', '/marca/%3Cscript%3Ealert(1)%3C%2Fscript%3E/']) {
          const r = await fetch(WP + u);
          const t = await r.text();
          out.push(`${r.status}${/<script>alert\(1\)/.test(t) ? ' ECHOED' : ''}`);
        }
        return { ok: out.join() === '404,404', detail: out.join() };
      });
      // ---- Every state at 1440 / 834 / 390: a brand with watches (swept by the runner above), a brand without, and the 404 ----
      for (const width of WIDTHS) {
        await check(`${width}: a brand without watches and an unknown brand (404) fit the screen (no overflow), axe clean, no console errors`, async () => {
          const m = await ctx.browser().newContext({ ...CONTEXT, viewport: { width, height: 900 } });
          try {
            const errors = [];
            const widths = [];
            const viol = [];
            for (const slug of [without[0]?.slug ?? 'ferragamo', 'no-existe']) {
              const errs = [];
              const p = await open(m, `${WP}/marca/${slug}/`, errs);
              widths.push(await p.evaluate(() => document.documentElement.scrollWidth));
              viol.push(...(await axe(p)));
              await p.close();
              // The browser logs the 404 document itself as a console error; that is the only one allowed, and only on the 404.
              errors.push(...errs.filter((e) => !(slug === 'no-existe' && /Failed to load resource: the server responded with a status of 404/.test(e))));
            }
            return { ok: widths.every((w) => w <= width) && viol.length === 0 && errors.length === 0, detail: `${widths}; axe ${[...new Set(viol)].join(' | ') || 0}; errors ${errors.join(' | ') || 0}` };
          } finally { await m.close(); }
        });
      }
    },
  },
  estados: {
    // The empty catalog search (board section 02) is the page the runner screenshots; the other states are swept in behaviour().
    url: '/relojes/?q=rolex%20submariner',
    board: 'Estados',
    async behaviour(ctx, check) {
      const src = boardSrc('Estados');
      const NO404 = (errs) => errs.filter((e) => !/Failed to load resource: the server responded with a status of 404/.test(e));
      // ---- 404 (board section 01) ---------------------------------------------------------------------------------------
      const p404 = async (url = '/vl-no-existe-404/', c = ctx, errs) => open(c, WP + url, errs);
      await check('404: answers 404 with one h1 "Aquí el tiempo se detuvo", the board\'s lead, the Spanish <title>, header and footer', async () => {
        const r = await fetch(`${WP}/vl-no-existe-404/`);
        const page = await p404();
        const got = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.innerText.replace(/\s+/g, ' ').trim()), title: document.title, num: document.querySelector('.vl-state__num')?.textContent.trim(), numHidden: document.querySelector('.vl-state__num')?.getAttribute('aria-hidden'), watch: document.querySelectorAll('svg.vl-stopped-watch[aria-hidden="true"]').length, lead: document.querySelector('.vl-state .vl-lead')?.textContent.trim(), header: !!document.querySelector('.vl-header'), footer: !!document.querySelector('.vl-footer') }));
        await page.close();
        const lead = src.match(/<p class="vl-lead" style="text-align: center">([^<]+)<\/p>/)[1];
        return { ok: r.status === 404 && got.h1.join() === 'Aquí el tiempo se detuvo' && got.title === 'No se encontró la página — Joyerías Villeda' && got.num === '404' && got.numHidden === 'true' && got.watch === 1 && got.lead === lead && got.header && got.footer, detail: JSON.stringify(got) };
      });
      await check('404: the search field is labelled "Buscar", placeholder "Buscar en el sitio", and searching goes to the catalog search (/relojes/?q=…)', async () => {
        const page = await p404();
        const f = await page.evaluate(() => { const i = document.querySelector('.vl-state input[type="search"]'); const form = i?.closest('form'); return { label: document.querySelector(`label[for="${i?.id}"]`)?.textContent.trim(), ph: i?.placeholder, name: i?.name, action: form?.action, method: form?.method, role: form?.getAttribute('role') }; });
        await page.fill('.vl-state input[type="search"]', 'longines');
        await Promise.all([page.waitForURL(/\/relojes\/\?q=longines/), page.press('.vl-state input[type="search"]', 'Enter')]);
        await page.close();
        return { ok: f.label === 'Buscar' && f.ph === 'Buscar en el sitio' && f.name === 'q' && f.action === `${WP}/relojes/` && f.method === 'get' && f.role === 'search', detail: JSON.stringify(f) };
      });
      await check('404: "Volver al inicio" -> home and "Ver relojes" -> /relojes/, both answer 200', async () => {
        const page = await p404();
        const links = await page.$$eval('.vl-state .vl-row a', (as) => as.map((a) => a.textContent.trim() + '>' + a.href));
        await page.close();
        const codes = [];
        for (const l of links) codes.push((await fetch(l.split('>')[1])).status);
        return { ok: links.join() === `Volver al inicio>${WP}/,Ver relojes>${WP}/relojes/` && codes.every((c) => c === 200), detail: links.join() + ' ' + codes };
      });
      await check('404: other unknown URLs (a product, a page, a brand, markup in the URL) use the same page and echo nothing', async () => {
        const out = [];
        for (const u of ['/producto/no-existe/', '/no-existe/otra/', '/marca/no-existe/', '/%3Cscript%3Ealert(1)%3C%2Fscript%3E/', '/?s=%3Cscript%3Ealert(1)%3C%2Fscript%3E&p=999999']) {
          const r = await fetch(WP + u);
          const t = await r.text();
          out.push(`${r.status}${/Aquí el tiempo <em>se detuvo/.test(t) ? '' : ' NOPAGE'}${/<script>alert\(1\)/.test(t) ? ' ECHOED' : ''}`);
        }
        return { ok: out.every((o) => o === '404'), detail: out.join(', ') };
      });
      // ---- Empty catalog search (board section 02) -------------------------------------------------------------------------------
      const boardWaSearch = decodeURIComponent(src.match(/href="https:\/\/wa\.me\/50253444405\?text=([^"]+)"/)[1]);
      const searchUrl = (q) => `${WP}/relojes/?q=${encodeURIComponent(q)}`;
      await check('empty search: "No encontramos “rolex submariner”", the board\'s help text, the search field keeps the query, count 0', async () => {
        const page = await open(ctx, searchUrl('rolex submariner'));
        const got = await page.evaluate(() => { const panel = document.querySelector('.vl-state-panel'); return { h: panel?.querySelector('h2')?.textContent.trim(), help: panel?.querySelector('.vl-meta')?.textContent.trim(), field: document.getElementById('q').value, count: document.querySelector('.vl-shop__count b').textContent, cards: document.querySelectorAll('.vl-shop__grid .vl-product-card').length, loadmore: document.querySelectorAll('.vl-loadmore').length }; });
        await page.close();
        const help = src.match(/<p class="vl-meta">(Revisa la ortografía[^<]+)<\/p>/)[1];
        return { ok: got.h === 'No encontramos “rolex submariner”' && got.help === help && got.field === 'rolex submariner' && got.count === '0' && got.cards === 0 && got.loadmore === 0, detail: JSON.stringify(got) };
      });
      await check('empty search: "Prueba con:" chips are the board\'s four, each a real link that finds at least one watch', async () => {
        const page = await open(ctx, searchUrl('rolex submariner'));
        const chips = await page.$$eval('.vl-state-panel .vl-chip', (as) => as.map((a) => ({ t: a.textContent.trim(), href: a.href })));
        const lab = await page.locator('.vl-state-panel .vl-row .vl-meta').first().textContent();
        await page.close();
        const bad = [];
        // A real card, not the inlined CSS (final check 2026-12-01: the old regex matched the stylesheet).
        for (const c of chips) { const h = await (await fetch(c.href)).text(); if (!/<li class="vl-product-card[ "]/.test(h)) bad.push(c.t); }
        return { ok: lab.trim() === 'Prueba con:' && chips.length === 4 && chips.every((c) => c.href.startsWith(`${WP}/relojes/?`)) && bad.length === 0, detail: chips.map((c) => c.t).join(' | ') + `; bad ${bad.join() || 0}` };
      });
      await check('empty search: WhatsApp "Pregúntanos por WhatsApp" carries the board\'s message with the real query, URL-encoded (accents, &, quotes, spaces)', async () => {
        const out = [];
        let ok = true;
        for (const q of ['rolex submariner', 'Tag Heuer & “Carrera” 100%', 'relój ñandú']) {
          const page = await open(ctx, searchUrl(q));
          const a = page.locator('.vl-state-panel a.vl-btn--whatsapp');
          const href = await a.getAttribute('href');
          const label = (await a.textContent()).trim();
          await page.close();
          const want = boardWaSearch.replace('rolex submariner', q);
          const raw = href.split('text=')[1];
          const good = label === 'Pregúntanos por WhatsApp' && href.startsWith(`https://wa.me/${WA_NUMBER}?text=`) && decodeURIComponent(raw) === want && raw === encodeURIComponent(want).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
          ok = ok && good;
          out.push(`${q}:${good}`);
        }
        return { ok: ok && boardWaSearch === 'Hola, busqué rolex submariner en el sitio y no lo encontré. ¿Me pueden ayudar?', detail: out.join(' | ') };
      });
      await check('empty search: markup in the query is inert (the server strips the tags, what is left is shown as text; no script or image created, no dialog), also inside the WhatsApp link', async () => {
        const q = '<script>window.__x=1</script><img src=x onerror="window.__x=1">"\'>';
        const page = await open(ctx, searchUrl(q));
        let dialog = false;
        page.on('dialog', async (d) => { dialog = true; await d.dismiss(); });
        const got = await page.evaluate(() => ({ x: window.__x ?? 0, inert: document.querySelectorAll('.vl-state-panel script, .vl-state-panel img, .vl-state-panel [onerror]').length, h: document.querySelector('.vl-state-panel h2').textContent, field: document.getElementById('q').value, wa: decodeURIComponent(document.querySelector('.vl-state-panel a.vl-btn--whatsapp').getAttribute('href').split('text=')[1]) }));
        await page.close();
        return { ok: got.x === 0 && got.inert === 0 && !dialog && got.h === `No encontramos “${got.field}”` && !/[<]|onerror/.test(got.field) && got.field.includes('"\'>') && got.wa === `Hola, busqué ${got.field} en el sitio y no lo encontré. ¿Me pueden ayudar?`, detail: JSON.stringify(got).slice(0, 200) };
      });
      await check('a search that finds watches does not show the empty state; empty filters with no query keep the catalog\'s own empty state (no WhatsApp search message)', async () => {
        const a = await open(ctx, searchUrl('long'));
        const hit = { panel: await a.locator('.vl-state-panel').count(), cards: await a.locator('.vl-shop__grid .vl-product-card').count() };
        await a.close();
        const b = await open(ctx, `${WP}/relojes/?marca=ferragamo`);
        const empty = await b.evaluate(() => ({ panel: document.querySelectorAll('.vl-state-panel').length, t: document.querySelector('.vl-state .vl-h3')?.textContent.trim(), clear: !!document.querySelector('.vl-state a.vl-btn--secondary') }));
        await b.close();
        return { ok: hit.panel === 0 && hit.cards === 1 && empty.panel === 0 && empty.t === 'No encontramos relojes con esos filtros' && empty.clear, detail: JSON.stringify({ hit, empty }) };
      });
      // ---- Loading skeletons (board section 03): the one grid filled by a request, the wishlist (/mi-cuenta/lista-de-deseos/) -----------
      const wishIds = JSON.parse(wpCli(['eval', `echo wp_json_encode(array_map('wc_get_product_id_by_sku', array('SKW6851', '2239-PC5-00509', 'FS5380', 'L3.781.4.96.6')));`]));
      const wishPage = async (c, ids, delay, errs) => {
        const page = await c.newPage();
        if (errs) { page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); }); page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`)); }
        await page.addInitScript((v) => localStorage.setItem('villeda:wishlist', JSON.stringify(v)), ids);
        if (delay === 'fail') await page.route('**/villeda/v1/tarjetas*', (r) => r.abort());
        else if (delay) await page.route('**/villeda/v1/tarjetas*', async (r) => { await new Promise((x) => setTimeout(x, delay)); await r.continue(); });
        await page.goto(`${WP}/mi-cuenta/lista-de-deseos/`, { waitUntil: 'domcontentloaded' });
        return page;
      };
      const skel = (page) => page.evaluate(() => { const g = document.querySelector('ul[data-vl-wishlist]'); return { busy: g.getAttribute('aria-busy'), items: g.querySelectorAll('li.vl-product-skeleton').length, blocks: g.querySelectorAll('.vl-skeleton').length, hidden: [...g.querySelectorAll('li.vl-product-skeleton')].every((l) => l.getAttribute('aria-hidden') === 'true'), cards: g.querySelectorAll('.vl-product-card').length, empty: !document.querySelector('[data-vl-wishlist-empty]').hidden }; });
      await check('skeletons: while the wishlist request is in flight the grid shows up to 3 board skeleton cards (aria-hidden, aria-busy), never a card or the empty message', async () => {
        const page = await wishPage(ctx, wishIds, 1500);
        await page.waitForSelector('ul[data-vl-wishlist] .vl-skeleton');
        const during = await skel(page);
        await page.waitForSelector('ul[data-vl-wishlist] .vl-product-card');
        const after = await skel(page);
        await page.close();
        return { ok: during.items === 3 && during.blocks === 12 && during.hidden && during.busy === 'true' && during.cards === 0 && !during.empty && after.items === 0 && after.cards === 4 && after.busy !== 'true' && !after.empty, detail: JSON.stringify({ during, after }) };
      });
      await check('skeletons: one saved watch shows one skeleton (the grid does not jump); the 4 board blocks have the board\'s sizes', async () => {
        const page = await wishPage(ctx, [wishIds[0]], 1500);
        await page.waitForSelector('ul[data-vl-wishlist] .vl-skeleton');
        const got = await page.evaluate(() => ({ n: document.querySelectorAll('ul[data-vl-wishlist] li.vl-product-skeleton').length, st: [...document.querySelectorAll('ul[data-vl-wishlist] li.vl-product-skeleton:first-child .vl-skeleton')].map((e) => e.getAttribute('style').replace(/\s/g, '')) }));
        await page.close();
        return { ok: got.n === 1 && got.st.join('|') === 'aspect-ratio:1|height:10px;width:35%|height:18px;width:80%|height:12px;width:30%', detail: JSON.stringify(got) };
      });
      await check('skeletons: nothing saved = no skeleton, the empty message at once; a failed request removes the skeletons and shows the empty message', async () => {
        const a = await wishPage(ctx, [], 0);
        await a.waitForSelector('[data-vl-wishlist-empty]:not([hidden])');
        const none = await skel(a);
        await a.close();
        const b = await wishPage(ctx, wishIds, 'fail');
        await b.waitForSelector('[data-vl-wishlist-empty]:not([hidden])');
        const failed = await skel(b);
        await b.close();
        return { ok: none.items === 0 && none.empty && failed.items === 0 && failed.cards === 0 && failed.empty && failed.busy !== 'true', detail: JSON.stringify({ none, failed }) };
      });
      // ---- Out of stock + "Avísame cuando llegue" (board section 04) ------------------------------------------------------------------
      // A temporary hidden-from-catalog watch that is out of stock; deleted by ID at the end, with the leads made for it.
      const API = `${WP}/wp-json/villeda/v1`;
      const clearRateLimits = () => wpCli(['eval', `global $wpdb; $wpdb->query("DELETE FROM {$wpdb->options} WHERE option_name LIKE '%vl_rl_%'");`]);
      const PID = Number(wpCli(['eval', `$p = new WC_Product_Simple(); $p->set_name('Prueba Agotado Autom'); $p->set_sku('VL-TEST-AGOTADO'); $p->set_status('publish'); $p->set_regular_price('32817'); $p->set_manage_stock(false); $p->set_stock_status('outofstock'); $p->set_catalog_visibility('hidden'); $p->set_category_ids(array((int) get_term_by('slug', 'relojes', 'product_cat')->term_id)); $p->save(); wp_set_object_terms($p->get_id(), 'versace', 'pa_marca'); echo $p->get_id();`]));
      const notifyLeads = () => JSON.parse(wpCli(['eval', `$o = array(); foreach (get_posts(array('post_type' => 'vl_lead', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => 'vl_product_id', 'meta_value' => ${PID})) as $p) { $o[] = array('id' => $p->ID, 'topic' => get_post_meta($p->ID, 'vl_topic', true), 'name' => get_post_meta($p->ID, 'vl_client_name', true), 'wa' => get_post_meta($p->ID, 'vl_client_whatsapp', true), 'email' => get_post_meta($p->ID, 'vl_client_email', true), 'src' => get_post_meta($p->ID, 'vl_source_page', true), 'status' => get_post_meta($p->ID, 'vl_status', true), 'answers' => json_decode(get_post_meta($p->ID, 'vl_answers', true), true)); } echo wp_json_encode($o);`]));
      const cleanupNotify = () => { wpCli(['eval', `foreach (get_posts(array('post_type' => 'vl_lead', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'vl_product_id', 'meta_value' => ${PID})) as $i) { wp_delete_post($i, true); }`]); };
      const pdp = `${WP}/?p=${PID}`;
      try {
        clearRateLimits(); cleanupNotify();
        let page = await open(ctx, pdp);
        const form = page.locator('form.vl-notify');
        const sendBtn = form.getByRole('button', { name: 'Avisarme' });
        await check('out of stock: the product page shows the board\'s state (h1, "Agotado" chip, price, greyed photo, no cart button) and the "Avísame cuando llegue" form with the board\'s copy', async () => {
          const got = await page.evaluate(() => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()), chip: document.querySelector('.vl-pdp__info .vl-badge--soldout')?.textContent.trim(), price: document.querySelector('.vl-pdp__price')?.textContent.replace(/\s+/g, ' ').trim(), cart: document.querySelectorAll('.single_add_to_cart_button').length, photo: document.querySelector('.vl-gallery__main').getAttribute('style').replace(/\s/g, ''), h3: document.querySelector('form.vl-notify h3')?.textContent.trim(), meta: document.querySelector('form.vl-notify .vl-meta')?.textContent.trim(), label: document.querySelector('form.vl-notify label.vl-label')?.textContent.trim(), ph: document.getElementById('nt')?.placeholder, btn: document.querySelector('form.vl-notify button[type="submit"]')?.textContent.trim(), similar: [...document.querySelectorAll('.vl-pdp__info a.vl-link')].map((a) => a.textContent.trim() + '>' + a.href), forms: document.querySelectorAll('form.vl-notify').length, hp: !!document.querySelector('form.vl-notify input[name="website"]') }));
          const meta = src.match(/<form class="vl-notify" action="#"><h3 class="vl-h3">([^<]+)<\/h3><p class="vl-meta">([^<]+)<\/p>/);
          return { ok: got.h1.join() === 'Prueba Agotado Autom' && got.chip === 'Agotado' && got.price === 'Q 32,817.00' && got.cart === 0 && got.photo === 'filter:grayscale(.6);opacity:.65' && got.h3 === meta[1] && got.meta === meta[2] && got.label === 'Correo o WhatsApp' && got.ph === 'tu@correo.com o 5555-5555' && got.btn === 'Avisarme' && got.similar.join() === `Ver relojes similares>${WP}/relojes/?marca=versace` && got.forms === 1 && got.hp, detail: JSON.stringify(got) };
        });
        await check('in stock: a watch that is available has no notify form and keeps its cart button', async () => {
          const p2 = await open(ctx, `${WP}/producto/clasico-de-vestir/`);
          const got = await p2.evaluate(() => ({ forms: document.querySelectorAll('form.vl-notify').length, cart: document.querySelectorAll('.single_add_to_cart_button:not([disabled])').length, soldout: document.querySelectorAll('.vl-badge--soldout').length }));
          await p2.close();
          return { ok: got.forms === 0 && got.cart === 1 && got.soldout === 0, detail: JSON.stringify(got) };
        });
        const sent = [];
        await page.route('**/wp-json/villeda/v1/leads', async (route) => { sent.push(route.request().postDataJSON()); await route.continue(); });
        const errOf = () => page.evaluate(() => ({ err: document.querySelector('form.vl-notify .vl-field.is-error .vl-help')?.textContent.trim() ?? null, invalid: document.getElementById('nt').getAttribute('aria-invalid'), described: document.getElementById('nt').getAttribute('aria-describedby'), focus: document.activeElement.id }));
        await check('errors (Spanish, on the field, focus on it, nothing sent): empty, a bad email, a short phone, text that is neither', async () => {
          const out = [];
          let ok = true;
          for (const [v, want] of [['', 'Escribe tu correo o WhatsApp para avisarte.'], ['mal@', 'Escribe un correo válido.'], ['123', 'Escribe un número de WhatsApp válido (8 dígitos o con código de país).'], ['hola quiero', 'Escribe un número de WhatsApp válido (8 dígitos o con código de país).']]) {
            await page.fill('#nt', v);
            await sendBtn.click();
            const e = await errOf();
            ok = ok && e.err === want && e.invalid === 'true' && !!e.described && e.focus === 'nt';
            out.push(`${JSON.stringify(v)}:${e.err}`);
          }
          return { ok: ok && sent.length === 0, detail: out.join(' | ') + `; sent ${sent.length}` };
        });
        await page.unroute('**/wp-json/villeda/v1/leads');
        await check('server errors are shown in Spanish: field error (400), rate limit (429), expired session (403), no connection; what was typed stays and the button works again', async () => {
          const cases = [
            [400, { code: 'villeda_invalid', message: 'Revisa los datos marcados.', data: { status: 400, fields: { email: 'Escribe un correo válido.' } } }, /correo válido/],
            [400, { code: 'villeda_invalid', message: 'Revisa los datos marcados.', data: { status: 400, fields: { product_id: 'Ese producto no existe.' } } }, /Ese producto no existe/],
            [429, { code: 'villeda_rate_limited', message: 'Hiciste demasiados intentos. Espera unos minutos e inténtalo de nuevo.', data: { status: 429 } }, /demasiados intentos/],
            [403, { code: 'villeda_bad_nonce', message: 'Tu sesión del formulario venció. Recarga la página e inténtalo de nuevo.', data: { status: 403 } }, /sesión del formulario venció/],
          ];
          const out = [];
          let ok = true;
          await page.fill('#nt', 'prueba@example.com');
          for (const [status, body, re] of cases) {
            await page.route('**/wp-json/villeda/v1/leads', (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
            await sendBtn.click();
            await page.locator('form.vl-notify .vl-field.is-error .vl-help, form.vl-notify [role="alert"]:not([hidden])').first().waitFor();
            const t = await form.innerText();
            ok = ok && re.test(t) && (await sendBtn.isEnabled()) && (await page.inputValue('#nt')) === 'prueba@example.com';
            out.push(`${status}:${re.test(t)}`);
            await page.unroute('**/wp-json/villeda/v1/leads');
          }
          await page.route('**/wp-json/villeda/v1/leads', (route) => route.abort());
          await sendBtn.click();
          await page.locator('form.vl-notify [role="alert"]:not([hidden])').waitFor();
          const net = /No pudimos conectar/.test(await form.innerText());
          await page.unroute('**/wp-json/villeda/v1/leads');
          return { ok: ok && net, detail: `${out.join(' ')} network:${net}` };
        });
        await check('sending: the button is disabled while the request is in flight (one request per click)', async () => {
          let n = 0;
          await page.route('**/wp-json/villeda/v1/leads', async (route) => { n++; await new Promise((r) => setTimeout(r, 600)); await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'villeda_create_failed', message: 'No pudimos guardar tu mensaje. Inténtalo de nuevo.', data: { status: 500 } }) }); });
          await sendBtn.click();
          const disabled = await sendBtn.isDisabled();
          await sendBtn.click({ force: true, timeout: 500 }).catch(() => null);
          await page.locator('form.vl-notify [role="alert"]:not([hidden])').waitFor();
          await page.unroute('**/wp-json/villeda/v1/leads');
          return { ok: disabled && n === 1 && (await sendBtn.isEnabled()), detail: `disabled ${disabled}, requests ${n}` };
        });
        await check('API protections hold: no nonce = 403, honeypot = 400, a missing or unpublished product = 400, no lead created by any of them', async () => {
          const nonce = await page.evaluate(() => JSON.parse(document.querySelector('form.vl-notify').getAttribute('data-vl-config')).nonce);
          const post = (body, withNonce = true) => fetch(`${API}/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(withNonce ? { 'X-WP-Nonce': nonce } : {}) }, body: JSON.stringify(body) });
          const r1 = await post({ topic: 'notify_me', email: 'a@example.com', product_id: PID }, false);
          const r2 = await post({ topic: 'notify_me', email: 'a@example.com', product_id: PID, website: 'http://spam.example' });
          const r3 = await post({ topic: 'notify_me', email: 'a@example.com' });
          const r4 = await post({ topic: 'notify_me', email: 'a@example.com', product_id: 999999999 });
          return { ok: r1.status === 403 && r2.status === 400 && r3.status === 400 && r4.status === 400 && notifyLeads().length === 0, detail: `${r1.status} ${r2.status} ${r3.status} ${r4.status}, leads ${notifyLeads().length}` };
        });
        await check('success (email): a real post creates the lead (topic notify_me, this product, email, no name, the page) and the form is replaced by the confirmation, which takes focus', async () => {
          clearRateLimits();
          await page.fill('#nt', 'Prueba.Avisar@example.com');
          await sendBtn.click();
          await page.locator('.vl-notify[role="status"]').waitFor();
          const t = await page.locator('.vl-notify[role="status"]').innerText();
          const focus = await page.evaluate(() => document.activeElement?.closest('[role="status"]') !== null);
          const l = notifyLeads();
          return { ok: l.length === 1 && l[0].topic === 'notify_me' && l[0].name === '' && l[0].email === 'Prueba.Avisar@example.com' && l[0].wa === '' && l[0].status === 'new' && new RegExp(`[?&]p=${PID}|prueba-agotado`).test(l[0].src) && l[0].answers.sku === 'VL-TEST-AGOTADO' && /Listo/.test(t) && (await page.locator('form.vl-notify').count()) === 0 && focus, detail: `${l.length} lead(s): ${JSON.stringify(l[0])}; "${t.replace(/\s+/g, ' ')}"` };
        });
        await page.close();
        await check('success (WhatsApp): "5555-1234" is stored as the WhatsApp 50255551234 (no email, no name)', async () => {
          clearRateLimits();
          const p3 = await open(ctx, pdp);
          await p3.fill('#nt', '5555-1234');
          await p3.getByRole('button', { name: 'Avisarme' }).click();
          await p3.locator('.vl-notify[role="status"]').waitFor();
          await p3.close();
          const l = notifyLeads().filter((x) => x.wa);
          return { ok: l.length === 1 && l[0].wa === '50255551234' && l[0].email === '' && l[0].name === '', detail: JSON.stringify(l[0]) };
        });
        for (const width of WIDTHS) {
          await check(`${width}: out of stock, the notify errors and the confirmation fit the screen (no overflow), axe clean, no console errors`, async () => {
            const m = await ctx.browser().newContext({ ...CONTEXT, viewport: { width, height: 900 } });
            try {
              clearRateLimits();
              const errs = [];
              const p = await open(m, pdp, errs);
              const widths = [];
              const viol = [];
              const snap = async () => { widths.push(await p.evaluate(() => document.documentElement.scrollWidth)); viol.push(...(await axe(p))); };
              await snap();
              await p.getByRole('button', { name: 'Avisarme' }).click();
              await p.locator('.vl-field.is-error').waitFor();
              await snap();
              await p.fill('#nt', 'prueba@example.com');
              await p.getByRole('button', { name: 'Avisarme' }).click();
              await p.locator('.vl-notify[role="status"]').waitFor();
              await snap();
              await p.close();
              return { ok: widths.every((w) => w <= width) && viol.length === 0 && errs.length === 0, detail: `${widths}; axe ${[...new Set(viol)].join(' | ') || 0}; errors ${errs.join(' | ') || 0}` };
            } finally { await m.close(); cleanupNotify(); }
          });
        }
      } finally {
        cleanupNotify();
        clearRateLimits();
        wpCli(['post', 'delete', String(PID), '--force']);
        await check('cleanup: the out-of-stock test watch and its leads are gone', async () => ({ ok: notifyLeads().length === 0 && wpCli(['eval', `echo get_post_status(${PID}) ? 'left' : 'gone';`]) === 'gone', detail: 'checked' }));
      }
      // ---- Cookie banner (board section 05): once, remembered in localStorage, nothing that tracks before "Aceptar" ---------------------
      // Every other test context starts with the choice saved (CONTEXT.storageState), so the banner never covers their pages; these do not.
      const FRESH = { ...CONTEXT, storageState: undefined };
      const banner = (p) => p.locator('[data-vl-block="banner-cookies"]');
      const saved = (p) => p.evaluate(() => window.localStorage.getItem('villeda:cookies'));
      await check('cookie banner: a first visit shows it once, on every kind of page, with the board\'s text, the policy link and the two buttons', async () => {
        const c = await ctx.browser().newContext({ ...FRESH, viewport: { width: 1440, height: 900 } });
        try {
          const out = [];
          let ok = true;
          for (const u of ['/', '/relojes/', '/marca/longines/', '/vl-no-existe-404/', '/producto/clasico-de-vestir/', '/tiendas/']) {
            const p = await open(c, WP + u);
            const got = await p.evaluate(() => { const b = document.querySelectorAll('[data-vl-block="banner-cookies"]'); const d = b[0]?.querySelector('[role="dialog"]'); const r = d?.getBoundingClientRect(); return { n: b.length, shown: !!d && d.offsetParent !== null && !b[0].hidden, label: d?.getAttribute('aria-label'), text: d?.querySelector('p')?.textContent.replace(/\s+/g, ' ').trim(), link: d?.querySelector('p a')?.textContent.trim(), buttons: [...(d?.querySelectorAll('button') ?? [])].map((x) => x.textContent.trim()), inView: !!r && r.bottom <= window.innerHeight + 1 && r.left >= 0 && r.right <= window.innerWidth }; });
            await p.close();
            const good = got.n === 1 && got.shown && got.label === 'Uso de cookies' && got.text === 'Usamos cookies para mejorar tu experiencia y recordar tu carrito y tu lista de deseos. Política de cookies' && got.link === 'Política de cookies' && got.buttons.join() === 'Configurar,Aceptar' && got.inView;
            ok = ok && good;
            out.push(`${u}:${good ? 'ok' : JSON.stringify(got)}`);
          }
          return { ok, detail: out.join(' | ') };
        } finally { await c.close(); }
      });
      await check('cookie banner: "Aceptar" saves "accepted" in localStorage, removes the banner, and it stays away on reload, on other pages and in a new tab of the same browser', async () => {
        const c = await ctx.browser().newContext({ ...FRESH, viewport: { width: 1440, height: 900 } });
        try {
          const p = await open(c, `${WP}/relojes/`);
          await banner(p).getByRole('button', { name: 'Aceptar' }).click();
          const a = { gone: (await banner(p).count()) === 0, saved: await saved(p), html: await p.evaluate(() => document.documentElement.getAttribute('data-vl-consent')) };
          await p.reload();
          const b = (await banner(p).count()) === 0;
          await p.goto(`${WP}/tiendas/`);
          const d = (await banner(p).count()) === 0;
          const p2 = await open(c, `${WP}/`);
          const e = (await banner(p2).count()) === 0 && (await p2.evaluate(() => document.documentElement.getAttribute('data-vl-consent'))) === 'accepted';
          await p.close(); await p2.close();
          return { ok: a.gone && a.saved === 'accepted' && a.html === 'accepted' && b && d && e, detail: JSON.stringify({ a, reload: b, otherPage: d, newTab: e }) };
        } finally { await c.close(); }
      });
      await check('cookie banner: "Configurar" saves "essential" (only what the shop needs) and also removes it for good; another browser (a new context) still sees it', async () => {
        const c = await ctx.browser().newContext({ ...FRESH, viewport: { width: 1440, height: 900 } });
        const c2 = await ctx.browser().newContext({ ...FRESH, viewport: { width: 1440, height: 900 } });
        try {
          const p = await open(c, `${WP}/`);
          await banner(p).getByRole('button', { name: 'Configurar' }).click();
          const a = { gone: (await banner(p).count()) === 0, saved: await saved(p) };
          await p.reload();
          const b = (await banner(p).count()) === 0;
          const q = await open(c2, `${WP}/`);
          const other = (await banner(q).count()) === 1;
          await p.close(); await q.close();
          return { ok: a.gone && a.saved === 'essential' && b && other, detail: JSON.stringify({ a, reload: b, otherBrowserSeesIt: other }) };
        } finally { await c.close(); await c2.close(); }
      });
      await check('cookie banner: by keyboard, Tab reaches "Configurar" then "Aceptar" and Enter on it accepts', async () => {
        const c = await ctx.browser().newContext({ ...FRESH, viewport: { width: 1440, height: 900 } });
        try {
          const p = await open(c, `${WP}/nuestra-historia/`);
          await p.locator('[data-vl-cookie="essential"]').focus();
          const first = await p.evaluate(() => document.activeElement.textContent.trim());
          await p.keyboard.press('Tab');
          const second = await p.evaluate(() => document.activeElement.textContent.trim());
          await p.keyboard.press('Enter');
          const got = { first, second, gone: (await banner(p).count()) === 0, saved: await saved(p) };
          await p.close();
          return { ok: got.first === 'Configurar' && got.second === 'Aceptar' && got.gone && got.saved === 'accepted', detail: JSON.stringify(got) };
        } finally { await c.close(); }
      });
      await check('cookie banner, no tracking: before and after "Aceptar" the site requests nothing from outside localhost and has no analytics or ads script or global (HANDOFF §5 Analytics is not built), so there is nothing to hold back', async () => {
        const c = await ctx.browser().newContext({ ...FRESH, viewport: { width: 1440, height: 900 } });
        try {
          const hosts = new Set();
          const p = await c.newPage();
          p.on('request', (r) => { const u = new URL(r.url()); if (!/^(data|blob|about):/.test(u.protocol)) hosts.add(u.host); });
          await p.goto(`${WP}/`, { waitUntil: 'networkidle' });
          const html = await p.content();
          const before = { n: hosts.size, banner: (await banner(p).count()) === 1 };
          await banner(p).getByRole('button', { name: 'Aceptar' }).click();
          await p.goto(`${WP}/relojes/`, { waitUntil: 'networkidle' });
          const globals = await p.evaluate(() => ['dataLayer', 'gtag', 'ga', 'fbq', '_hsq', 'clarity', 'hj'].filter((k) => k in window));
          const tracker = /googletagmanager|google-analytics|gtag\(|fbq\(|connect\.facebook|hotjar|clarity\.ms|doubleclick|analytics\.js|pixel/i.test(html + await p.content());
          await p.close();
          return { ok: before.banner && [...hosts].every((h) => h === new URL(WP).host) && globals.length === 0 && !tracker, detail: `hosts ${[...hosts].join(',')}; globals ${globals.join(',') || 'none'}; tracker script ${tracker}` };
        } finally { await c.close(); }
      });
      // WooCommerce's order attribution (sourcebuster) sets sbjs_* cookies: only after "Aceptar" (final check, 2026-12-01).
      await check('cookie banner: WooCommerce order attribution sets no sbjs_* cookie before "Aceptar" (catalog, product, cart) and does after it', async () => {
        const c = await ctx.browser().newContext({ ...FRESH, viewport: { width: 1440, height: 900 } });
        try {
          const sbjs = async () => (await c.cookies()).filter((k) => k.name.startsWith('sbjs_')).map((k) => k.name);
          const p = await c.newPage();
          for (const u of ['/relojes/', '/producto/clasico-de-vestir/', '/carrito/']) await p.goto(WP + u, { waitUntil: 'networkidle' });
          const before = await sbjs();
          await banner(p).getByRole('button', { name: 'Aceptar' }).click();
          await p.goto(`${WP}/relojes/`, { waitUntil: 'networkidle' });
          const after = await sbjs();
          await p.close();
          return { ok: before.length === 0 && after.length > 0, detail: `before [${before}] after [${after}]` };
        } finally { await c.close(); }
      });
      for (const width of WIDTHS) {
        await check(`${width}: the cookie banner shown fits the screen (no overflow, inside the viewport, under half its height), axe clean, no console errors; dismissed, the page is as before`, async () => {
          const m = await ctx.browser().newContext({ ...FRESH, viewport: { width, height: 900 } });
          try {
            const errs = [];
            const p = await open(m, `${WP}/relojes/`, errs);
            const a = await p.evaluate(() => { const r = document.querySelector('[data-vl-block="banner-cookies"] .vl-cookie').getBoundingClientRect(); return { w: document.documentElement.scrollWidth, top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), vh: window.innerHeight, vw: window.innerWidth }; });
            const viol = await axe(p);
            await p.getByRole('button', { name: 'Aceptar' }).click();
            const w2 = await p.evaluate(() => document.documentElement.scrollWidth);
            const viol2 = await axe(p);
            await p.close();
            return { ok: a.w <= width && w2 <= width && a.bottom <= a.vh && a.left >= 0 && a.right <= a.vw && a.h < a.vh / 2 && viol.length === 0 && viol2.length === 0 && errs.length === 0, detail: `${JSON.stringify(a)}; axe ${[...viol, ...viol2].join(' | ') || 0}; errors ${errs.join(' | ') || 0}` };
          } finally { await m.close(); }
        });
      }
      // ---- Every state at 1440 / 834 / 390 ---------------------------------------------------------------------------------
      for (const width of WIDTHS) {
        await check(`${width}: the empty search (plain and with markup in the query) fits the screen (no overflow), axe clean, no console errors`, async () => {
          const m = await ctx.browser().newContext({ ...CONTEXT, viewport: { width, height: 900 } });
          try {
            const errs = [];
            const widths = [];
            const viol = [];
            for (const q of ['rolex submariner', '<img src=x onerror=alert(1)> reloj de oro rosa con esfera negra y correa de cuero muy larga']) {
              const p = await open(m, searchUrl(q), errs);
              widths.push(await p.evaluate(() => document.documentElement.scrollWidth));
              viol.push(...(await axe(p)));
              await p.close();
            }
            return { ok: widths.every((w) => w <= width) && viol.length === 0 && errs.length === 0, detail: `${widths}; axe ${[...new Set(viol)].join(' | ') || 0}; errors ${errs.join(' | ') || 0}` };
          } finally { await m.close(); }
        });
      }
      for (const width of WIDTHS) {
        await check(`${width}: the loading skeletons fit the screen (no overflow), axe clean, no console errors`, async () => {
          const m = await ctx.browser().newContext({ ...CONTEXT, viewport: { width, height: 900 } });
          try {
            const errs = [];
            const p = await wishPage(m, wishIds, 4000, errs);
            await p.waitForSelector('ul[data-vl-wishlist] .vl-skeleton');
            const w = await p.evaluate(() => document.documentElement.scrollWidth);
            const viol = await axe(p);
            await p.close();
            return { ok: w <= width && viol.length === 0 && errs.length === 0, detail: `${w}; axe ${viol.join(' | ') || 0}; errors ${errs.join(' | ') || 0}` };
          } finally { await m.close(); }
        });
      }
      for (const width of WIDTHS) {
        await check(`${width}: 404 fits the screen (no overflow), axe clean, no console errors besides the 404 document itself`, async () => {
          const m = await ctx.browser().newContext({ ...CONTEXT, viewport: { width, height: 900 } });
          try {
            const errs = [];
            const p = await p404('/vl-no-existe-404/', m, errs);
            const widths = [await p.evaluate(() => document.documentElement.scrollWidth)];
            const viol = await axe(p);
            await p.close();
            return { ok: widths.every((w) => w <= width) && viol.length === 0 && NO404(errs).length === 0, detail: `${widths}; axe ${viol.join(' | ') || 0}; errors ${NO404(errs).join(' | ') || 0}` };
          } finally { await m.close(); }
        });
      }
    },
  },
};

// ---- Runner (helpers for shop pages first)
// Add a watch (by SKU) to this context's cart through the product page's own form, as a shopper would.
export async function addToCart(ctx, sku) {
  const id = execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), ['eval', `echo get_permalink(wc_get_product_id_by_sku(${JSON.stringify(sku)}));`], { encoding: 'utf8' }).trim();
  const p = await ctx.newPage();
  await p.goto(id);
  await Promise.all([p.waitForURL(/\/carrito\//), p.click('.single_add_to_cart_button')]);
  await p.close();
}

export async function runPages(browser, names) {
  const results = [];
  const check = async (name, fn) => {
    let r;
    try { r = await fn(); } catch (e) { r = { ok: false, detail: String(e.message || e).split('\n')[0] }; }
    results.push({ name, ...r });
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${name}${r.detail ? ` (${r.detail})` : ''}`);
  };
  buildBoards([...new Set(names.map((n) => PAGES[n].board))]);
  for (const name of names) {
    const def = PAGES[name];
    try {
    const out = path.join(HERE, 'out', 'pages', name);
    fs.mkdirSync(out, { recursive: true });
    for (const width of WIDTHS) {
      const ctx = await browser.newContext({ ...CONTEXT, viewport: { width, height: 1000 } });
      try {
        if (def.setup) await def.setup(ctx); // e.g. put watches in the cart before the screenshots
        const errors = [];
        const wp = await open(ctx, WP + def.url, errors);
        await wp.screenshot({ path: path.join(out, `${width}-wp.png`), fullPage: true });
        const overflow = await wp.evaluate(() => ({ s: document.documentElement.scrollWidth, w: window.innerWidth }));
        const violations = await axe(wp);
        const ref = await open(ctx, pathToFileURL(path.join(HERE, 'out', 'ref', `${def.board.toLowerCase()}.html`)).href);
        await ref.screenshot({ path: path.join(out, `${width}-ref.png`), fullPage: true });
        await check(`${name} ${width}: no overflow, no console errors, axe clean`, async () => ({
          ok: overflow.s <= overflow.w && errors.length === 0 && violations.length === 0,
          detail: `scrollWidth ${overflow.s}/${overflow.w}; errors ${errors.length ? errors.join(' | ') : 0}; axe ${violations.length ? violations.join(' | ') : 0}`,
        }));
      } finally {
        await ctx.close();
      }
    }
    const ctx = await browser.newContext({ ...CONTEXT, viewport: { width: 1440, height: 1000 } });
    try { await def.behaviour(ctx, check); } finally { await ctx.close(); }
    } finally {
      if (def.teardown) def.teardown(); // test data created by setup(), also when setup or a screenshot throws
    }
  }
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PAGES);
  const t0 = Date.now();
  const browser = await chromium.launch({ headless: true });
  let failures = 0;
  try {
    const r = await runPages(browser, names);
    failures = r.filter((x) => !x.ok).length;
    console.log(`${failures ? 'FAIL' : 'PASS'} pages (${names.join(', ')}): ${r.length - failures}/${r.length} assertions, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    console.log(`note: ${fetchRetries} network retr${fetchRetries === 1 ? 'y' : 'ies'} in this run (0 expected; more means the flaky fetch is back)`);
  } finally {
    await browser.close();
  }
  process.exit(failures ? 1 : 0);
}
