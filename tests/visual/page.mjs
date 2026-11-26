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
        await page.keyboard.press('Escape');
        const hidden = await page.locator('.vl-search__suggest').isHidden();
        return { ok: items.length >= 2 && /Skagen/.test(items[0]) && /Ref\. SKW6851/.test(items[0]) && /Q 2,250\.00/.test(items[0]) && /Ver todos/.test(items.at(-1)) && hidden, detail: items.join(' | ') };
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
      await check('"Agregar al carrito" adds the watch and lands on /carrito/', async () => {
        await Promise.all([page.waitForURL(/\/carrito\//), page.click('.single_add_to_cart_button')]);
        const html = await page.content();
        return { ok: html.includes('2239-PC5-00509') || html.includes('Clásico de vestir'), detail: page.url().replace(WP, '') };
      });
      await page.close();
      await check('a product with specs shows the Especificaciones section', async () => {
        const wp = (args) => execFileSync(path.join(HERE, '..', '..', 'bin', 'wp'), args, { encoding: 'utf8' }).trim();
        const id = wp(['eval', `$p = new WC_Product_Simple(); $p->set_name('Prueba ficha técnica'); $p->set_status('publish'); $p->set_regular_price('100'); $a = new WC_Product_Attribute(); $a->set_name('Diámetro'); $a->set_options(array('41 mm')); $a->set_visible(true); $p->set_attributes(array($a)); echo $p->save();`]);
        try {
          const url = wp(['eval', `echo get_permalink(${Number(id)});`]);
          const p2 = await open(ctx, url);
          const dl = await p2.locator('[data-vl-block="especificaciones"] .vl-specs').innerText().catch(() => '');
          await p2.close();
          return { ok: /Diámetro\s+41 mm/.test(dl), detail: dl.replace(/\s+/g, ' ') };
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
          return { ok: /order-received/.test(page.url()) && h1.trim() === '¡Gracias por tu pedido!' && !!num && wa === `Hola, acabo de hacer el pedido n.º ${num} en el sitio web.`, detail: `${h1.trim()} | ${msg.replace(/\s+/g, ' ').trim()} | ${wa}` };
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
