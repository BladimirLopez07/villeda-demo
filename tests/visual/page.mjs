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
const WIDTHS = [1440, 834, 390];
const CONTEXT = { deviceScaleFactor: 1, reducedMotion: 'reduce', timezoneId: 'America/Guatemala', locale: 'es-GT' };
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
      await check('no results: the empty state with "Limpiar filtros"', async () => {
        await page.goto(`${WP}/relojes/?q=zzzz`);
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
        const page = await open(ctx, `${WP}/mi-cuenta/`);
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
            date: [...document.querySelectorAll('.woocommerce-MyAccount-content mark')].map((m) => m.textContent.trim()).find((t) => /\d{4}/.test(t)) || '',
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
        await check('Mis citas: empty state with "Agendar visita" (appointments come in step 4)', async () => {
          await page.goto(`${WP}/mi-cuenta/mis-citas/`);
          const t = (await text(page, '.woocommerce-MyAccount-content')).replace(/\s+/g, ' ');
          return { ok: /Aún no tienes citas/.test(t) && (await page.locator('.woocommerce-MyAccount-content a[href$="/agendar-cita/"]').count()) === 1, detail: t };
        });
        await check('"Cerrar sesión" signs out', async () => {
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
        wp(['eval', `foreach (array('vl-account-test@example.com', 'vl-register-test@example.com') as $e) { foreach (wc_get_orders(array('limit' => -1, 'billing_email' => $e)) as $o) { $o->delete(true); } $u = get_user_by('email', $e); if ($u) { require_once ABSPATH . 'wp-admin/includes/user.php'; wp_delete_user($u->ID); } }`]);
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
  } finally {
    await browser.close();
  }
  process.exit(failures ? 1 : 0);
}
