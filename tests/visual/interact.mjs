#!/usr/bin/env node
// Headless interaction check of the step-1 header on /?p=1 (static header):
// - 1440: the "Relojes" mega menu opens on hover and on keyboard focus; a header link shows a visible
//   :focus-visible outline; Escape inside the open panel hides it and returns focus to its trigger.
// - 390: the burger opens .vl-mobile-menu (aria-expanded="true", body overflow hidden); Tab and
//   Shift+Tab wrap inside it; Escape closes it (aria-expanded="false", scroll lock released) and focus
//   returns to the burger.
// - `/` (overlay header, Task 4), 1440 and 390: before scrolling the header is transparent and not .is-solid; after 20 px it
//   still is not (threshold is 40 px); after 200 px it is .is-solid with the carbon background and still sticks to the top.
// Each assertion prints PASS/FAIL; exit 1 on any FAIL.
//
//   node interact.mjs [--selftest]
//
// Also run from `node diff.mjs … --interact` in the same browser (check 08).
// --selftest: the header's view.js is replaced with an empty script (page.route, no theme file touched);
// the gift guide's view.js (blocks/guia-regalos/view.js) is replaced too; every JS-driven assertion (mega Escape, all
// mobile-menu assertions, the overlay scroll and the chip click/Enter/Space ones) must then FAIL. Exit 0 only if they do.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { FIXED_TIME } from './board.mjs';
import { WP, CONTEXT, HEIGHT } from './diff.mjs';

const URL = `${WP}/?p=1`;
// Assertions that depend on blocks/header/view.js (the selftest expects all of them to FAIL without it).
export const JS_DRIVEN = ['1440 Escape in the mega menu hides it', '1440 Escape returns focus to the trigger',
  '390 burger opens the mobile menu', '390 Tab wraps inside the menu', '390 Shift+Tab wraps inside the menu',
  '390 Escape closes the menu', '390 focus returns to the burger',
  '/ 1440 header turns .is-solid after scrolling 200 px', '/ 1440 scrolled header has the carbon background and sticks to the top',
  '/ 390 header turns .is-solid after scrolling 200 px', '/ 390 scrolled header has the carbon background and sticks to the top',
  '/ 1440 chips: a click moves aria-pressed to that chip', '/ 1440 chips: Enter on a focused chip presses it',
  '/ 1440 chips: Space on a focused chip presses it', '/ 1440 chips: exactly one chip is pressed after every change',
  '/ 1440 tabs: clicking each tab shows its 4 products (board set, menu_order) and hides the others',
  '/ 1440 tabs: Right/Left move focus and selection (wrapping)', '/ 1440 tabs: Home/End move focus and selection',
  '/ 1440 tabs: roving tabindex follows the selection',
  '/ 1440 wishlist: the heart toggles aria-pressed and saves the product ID in localStorage',
  '/ 1440 wishlist: header count badge goes 0 -> 1 -> 0 (created, then removed)',
  '/ 1440 wishlist: the state and the header badge persist across a reload (hearts of hidden panels too)',
  '/ 1440 wishlist: malformed localStorage is treated as empty (no error, no badge)',
  '/ 1440 "Vista rápida" navigates to the product permalink',
  '/ 1440 stores at 15:00 Guatemala: all three cards say "Abierto ahora" (vl-badge--open), even if the server said closed',
  '/ 1440 stores at 21:00 Guatemala: all three cards say "Cerrado · abre 10:00" (vl-badge--soldout), even if the server said open',
  '/ 1440 newsletter: an empty or invalid email shows "Escribe un correo válido." and focus stays in the field',
  '/ 1440 newsletter: a valid email shows the thank-you in the polite live region and makes no network request',
  "/ 390 dock: the chat bubble opens the assistant (step 7), not WhatsApp; the bar's WhatsApp button keeps the prefilled message"];
// Assertions the selftest must see FAIL with `*:focus{outline:none!important}` injected (no view.js is replaced for these).
export const FOCUS_DRIVEN = ['/ 1440 every tab stop has a visible focus indicator', '/ 390 every tab stop has a visible focus indicator'];
// Flag 44 (WCAG 2.4.11): at 390 no focused element may sit under the fixed mobile dock. The selftest forces
// `html{scroll-padding-bottom:0!important}`, so the browser scrolls focused elements behind the dock and this must FAIL.
export const DOCK_DRIVEN = ['/ 390 no focused element is under the mobile dock'];
const WA = 'https://wa.me/50253444405?text=Hola%2C%20vengo%20del%20sitio%20web%20de%20Villeda%20y%20me%20gustar%C3%ADa%20recibir%20asesor%C3%ADa.';

// Board data (design/Main.dc.html renderVals): products, tab sets and labels; WooCommerce order is menu_order (check 09).
const BOARD = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../design/Main.dc.html'), 'utf8');
const BOARD_P = Object.fromEntries([...BOARD.match(/const P = \{([\s\S]*?)\n    \};/)[1].matchAll(/(p\d): \{ brand: '([^']*)', title: '([^']*)', ref: '([^']*)'/g)].map((m) => [m[1], { brand: m[2], title: m[3], ref: m[4] }]));
const BOARD_SETS = Object.fromEntries([...BOARD.match(/const sets = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): \[((?:'p\d',? ?)+)\]/g)].map((m) => [m[1], m[2].match(/p\d/g)]));
const BOARD_TABS = [...BOARD.match(/const labels = (\[.*?\]);/)[1].matchAll(/\['(\w+)', '([^']+)'\]/g)].map((m) => [m[1], m[2]]);
const MENU_ORDER = { p1: 1, p3: 2, p2: 3, p6: 4, p4: 5, p5: 6 };

async function newPage(browser, width, selftest, url = URL) {
  const ctx = await browser.newContext({ ...CONTEXT, viewport: { width, height: HEIGHT } });
  if (selftest) {
    await ctx.route('**/blocks/header/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest: header view.js removed */' }));
    await ctx.route('**/blocks/guia-regalos/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest: guia-regalos view.js removed */' }));
    await ctx.route('**/blocks/carrusel-productos/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest: carrusel-productos view.js removed */' }));
    await ctx.route('**/blocks/tarjetas-tiendas/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest: tarjetas-tiendas view.js removed */' }));
    await ctx.route('**/blocks/newsletter/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest: newsletter view.js removed */' }));
    await ctx.route('**/blocks/dock-movil/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest: dock-movil view.js removed */' }));
  }
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}

// Polls fn() (up to ~1 s) until it returns true.
async function until(fn) {
  for (let i = 0; i < 20; i++) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

export async function runInteract(browser, { selftest = false, quiet = false } = {}) {
  const results = [];
  const check = async (name, fn) => {
    let ok = false, detail = '';
    try {
      const r = await fn();
      ok = r === true || (r && r.ok === true);
      detail = r && r.detail ? r.detail : '';
    } catch (e) {
      detail = e.message.split('\n')[0];
    }
    results.push({ name, ok, detail });
    if (!quiet) console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  };

  // ---- 1440: mega menu + focus ring
  {
    const { ctx, page } = await newPage(browser, 1440, selftest);
    try {
      const item = page.locator('[data-vl-block="header"] .vl-header__item').first();
      const trigger = item.locator('.vl-header__navlink');
      const panel = item.locator('.vl-mega');
      const shown = () => panel.evaluate((p) => {
        const cs = getComputedStyle(p);
        return !p.hidden && cs.display !== 'none' && cs.visibility === 'visible' && cs.opacity === '1';
      });
      const isTrigger = () => trigger.evaluate((t) => document.activeElement === t);

      await check('1440 mega menu "Relojes" opens on hover', async () => {
        if (await shown()) return { ok: false, detail: 'already open before hover' };
        await trigger.hover();
        return until(shown);
      });
      await page.mouse.move(700, 900);
      await check('1440 mega menu closes when the pointer leaves', () => until(async () => !(await shown())));

      await check('1440 mega menu "Relojes" opens on keyboard focus', async () => {
        for (let i = 0; i < 15 && !(await isTrigger()); i++) await page.keyboard.press('Tab');
        if (!(await isTrigger())) return { ok: false, detail: 'Tab never reached the Relojes link' };
        return until(shown);
      });
      await check('1440 header link has a visible :focus-visible outline', () => trigger.evaluate((t) => {
        const cs = getComputedStyle(t);
        return { ok: t.matches(':focus-visible') && cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0,
          detail: `focus-visible ${t.matches(':focus-visible')}, outline ${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}` };
      }));
      await page.keyboard.press('Tab');
      const inPanel = await panel.evaluate((p) => p.contains(document.activeElement));
      await page.keyboard.press('Escape');
      await check('1440 Escape in the mega menu hides it', async () => {
        if (!inPanel) return { ok: false, detail: 'Tab did not move focus into the panel' };
        return until(async () => !(await shown()));
      });
      await check('1440 Escape returns focus to the trigger', isTrigger);
    } finally {
      await ctx.close();
    }
  }

  // ---- 390: mobile menu
  {
    const { ctx, page } = await newPage(browser, 390, selftest);
    try {
      const burger = page.locator('[data-vl-block="header"] .vl-header__burger');
      const menu = page.locator('.vl-mobile-menu');
      const state = () => page.evaluate(() => {
        const b = document.querySelector('[data-vl-block="header"] .vl-header__burger');
        const m = document.querySelector('.vl-mobile-menu');
        return { open: !!m && !m.hidden && getComputedStyle(m).display !== 'none', expanded: b.getAttribute('aria-expanded'),
          overflow: getComputedStyle(document.body).overflow, focusIn: !!m && m.contains(document.activeElement),
          focusBurger: document.activeElement === b };
      });
      // First and last visible focusable elements inside the menu.
      const ends = () => menu.evaluate((m) => {
        const f = [...m.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, summary, [tabindex]:not([tabindex="-1"])')]
          .filter((e) => e.getClientRects().length > 0);
        const a = document.activeElement;
        return { first: f[0] === a, last: f[f.length - 1] === a, n: f.length };
      });

      await burger.click();
      await check('390 burger opens the mobile menu', async () => {
        await until(async () => (await state()).open);
        const s = await state();
        return { ok: s.open && s.expanded === 'true' && s.overflow === 'hidden',
          detail: `open ${s.open}, aria-expanded ${s.expanded}, body overflow ${s.overflow}` };
      });
      await check('390 Shift+Tab wraps inside the menu', async () => {
        const s0 = await state();
        if (!s0.open) return { ok: false, detail: 'menu not open' };
        const e0 = await ends();
        if (!e0.first) return { ok: false, detail: 'focus is not on the first focusable element after opening' };
        await page.keyboard.press('Shift+Tab');
        const e = await ends();
        return { ok: e.last && (await state()).focusIn, detail: `focus on last of ${e.n}: ${e.last}` };
      });
      await check('390 Tab wraps inside the menu', async () => {
        if (!(await state()).open) return { ok: false, detail: 'menu not open' };
        await page.keyboard.press('Tab');
        const e = await ends();
        return { ok: e.first && (await state()).focusIn, detail: `focus on first of ${e.n}: ${e.first}` };
      });
      const wasOpen = (await state()).open;
      await page.keyboard.press('Escape');
      await check('390 Escape closes the menu', async () => {
        if (!wasOpen) return { ok: false, detail: 'menu was not open' };
        await until(async () => !(await state()).open);
        const s = await state();
        return { ok: !s.open && s.expanded === 'false' && s.overflow !== 'hidden',
          detail: `open ${s.open}, aria-expanded ${s.expanded}, body overflow ${s.overflow}` };
      });
      await check('390 focus returns to the burger', async () => wasOpen && (await state()).focusBurger);
    } finally {
      await ctx.close();
    }
  }

  // ---- `/`: overlay header, transparent over the hero and solid after 40 px of scroll
  for (const width of [1440, 390]) {
    const { ctx, page } = await newPage(browser, width, selftest, `${WP}/`);
    try {
      const state = () => page.evaluate(() => {
        const h = document.querySelector('[data-vl-block="header"]');
        const cs = getComputedStyle(h);
        return { solid: h.classList.contains('is-solid'), bg: cs.backgroundColor, top: Math.round(h.getBoundingClientRect().top),
          overlay: !h.classList.contains('vl-header--static'), sy: Math.round(window.scrollY) };
      });
      const CARBON = 'rgb(48, 46, 41)';
      await check(`/ ${width} header is transparent and not solid before scrolling`, async () => {
        const s = await state();
        return { ok: s.overlay && !s.solid && s.bg === 'rgba(0, 0, 0, 0)' && s.top === 0, detail: `overlay ${s.overlay}, is-solid ${s.solid}, background ${s.bg}, top ${s.top}` };
      });
      await page.evaluate(() => window.scrollTo(0, 20));
      await page.waitForTimeout(150);
      await check(`/ ${width} header stays transparent after scrolling 20 px (threshold 40 px)`, async () => {
        const s = await state();
        return { ok: s.sy === 20 && !s.solid && s.bg === 'rgba(0, 0, 0, 0)', detail: `scrollY ${s.sy}, is-solid ${s.solid}, background ${s.bg}` };
      });
      await page.evaluate(() => window.scrollTo(0, 200));
      await check(`/ ${width} header turns .is-solid after scrolling 200 px`, async () => {
        const ok = await until(async () => (await state()).solid);
        const s = await state();
        return { ok, detail: `scrollY ${s.sy}, is-solid ${s.solid}` };
      });
      await check(`/ ${width} scrolled header has the carbon background and sticks to the top`, async () => {
        await until(async () => (await state()).bg === CARBON);
        const s = await state();
        return { ok: s.solid && s.bg === CARBON && s.top === 0, detail: `background ${s.bg}, top ${s.top}` };
      });
    } finally {
      await ctx.close();
    }
  }

  // ---- `/` (Task 7): gift guide chips (toggle buttons, one pressed at a time)
  {
    const { ctx, page } = await newPage(browser, 1440, selftest, `${WP}/`);
    try {
      page.setDefaultTimeout(3000);
      const chips = page.locator('[data-vl-block="guia-regalos"] .vl-gifts__chips button.vl-chip');
      const pressed = () => chips.evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed')));
      const onlyOne = (p) => p.filter((v) => v === 'true').length === 1 && p.every((v) => v === 'true' || v === 'false');
      const n = await chips.count();
      await check('/ 1440 chips: "Para ella" is pressed by default (server-rendered), only that one', async () => {
        const p = await pressed();
        const first = (await chips.first().textContent()).trim();
        return { ok: n === 5 && first === 'Para ella' && p[0] === 'true' && onlyOne(p), detail: `${n} chips, first "${first}", aria-pressed ${p.join(',')}` };
      });
      const seen = [];
      await check('/ 1440 chips: a click moves aria-pressed to that chip', async () => {
        await chips.nth(1).click();
        const ok = await until(async () => (await pressed())[1] === 'true');
        const p = await pressed(); seen.push(p);
        return { ok: ok && onlyOne(p), detail: `aria-pressed ${p.join(',')}` };
      });
      await check('/ 1440 chips: Enter on a focused chip presses it', async () => {
        await chips.nth(2).focus();
        await page.keyboard.press('Enter');
        const ok = await until(async () => (await pressed())[2] === 'true');
        const p = await pressed(); seen.push(p);
        return { ok: ok && onlyOne(p), detail: `aria-pressed ${p.join(',')}` };
      });
      await check('/ 1440 chips: Space on a focused chip presses it', async () => {
        await chips.nth(3).focus();
        await page.keyboard.press('Space');
        const ok = await until(async () => (await pressed())[3] === 'true');
        const p = await pressed(); seen.push(p);
        return { ok: ok && onlyOne(p), detail: `aria-pressed ${p.join(',')}` };
      });
      await check('/ 1440 chips: exactly one chip is pressed after every change', async () => {
        // Without view.js the click/Enter/Space steps leave chip 0 pressed, so the states are not the expected ones.
        const want = [1, 2, 3];
        const ok = seen.length === 3 && seen.every((p, i) => onlyOne(p) && p[want[i]] === 'true');
        return { ok, detail: seen.map((p) => p.join(',')).join(' | ') };
      });
    } finally {
      await ctx.close();
    }
  }

  // ---- `/` (Task 8): product tabs (WAI-ARIA tabs), wishlist hearts and the header count, "Vista rápida"
  {
    const { ctx, page } = await newPage(browser, 1440, selftest, `${WP}/`);
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    try {
      page.setDefaultTimeout(3000);
      const clear = () => page.evaluate(() => window.localStorage.clear());
      await clear();
      const block = page.locator('[data-vl-block="carrusel-productos"]');
      const tabs = block.locator('[role="tab"]');
      const panels = block.locator('[role="tabpanel"]');
      const sel = () => tabs.evaluateAll((els) => els.map((e) => e.getAttribute('aria-selected')));
      const tabi = () => tabs.evaluateAll((els) => els.map((e) => e.tabIndex));
      const shown = () => panels.evaluateAll((els) => els.map((e) => !e.hidden && getComputedStyle(e).display !== 'none'));
      const focused = () => tabs.evaluateAll((els) => els.findIndex((e) => e === document.activeElement));
      const only = (arr, i, v = true) => arr.every((x, k) => (k === i ? x === v : x !== v));
      const expectTitles = (id) => [...BOARD_SETS[id]].sort((a, b) => MENU_ORDER[a] - MENU_ORDER[b]).map((k) => BOARD_P[k].title);
      const titles = (i) => panels.nth(i).locator('h3.woocommerce-loop-product__title').allTextContents();

      await check('/ 1440 tabs: server-rendered state (4 tabs, first selected, only panel 1 visible, roving tabindex)', async () => {
        const [s, t, v] = [await sel(), await tabi(), await shown()];
        return { ok: s.join() === 'true,false,false,false' && t.join() === '0,-1,-1,-1' && v.join() === 'true,false,false,false', detail: `selected ${s}, tabindex ${t}, visible ${v}` };
      });
      await check('/ 1440 tabs: clicking each tab shows its 4 products (board set, menu_order) and hides the others', async () => {
        const seen = [];
        for (let i = 0; i < BOARD_TABS.length; i++) {
          await tabs.nth(i).click();
          await until(async () => (await shown())[i] === true);
          const v = await shown(), t = await titles(i);
          const want = expectTitles(BOARD_TABS[i][0]);
          seen.push(only(v, i) && t.join('|') === want.join('|'));
          if (!seen[i]) return { ok: false, detail: `tab ${i}: visible ${v}, products ${t.join(' / ')} (want ${want.join(' / ')})` };
        }
        return { ok: seen.every(Boolean), detail: 'all 4 tabs: set and menu_order order' };
      });
      await tabs.nth(0).click();
      await check('/ 1440 tabs: Right/Left move focus and selection (wrapping)', async () => {
        await tabs.nth(0).focus();
        const steps = [];
        for (const [key, want] of [['ArrowRight', 1], ['ArrowRight', 2], ['ArrowLeft', 1], ['ArrowLeft', 0], ['ArrowLeft', 3], ['ArrowRight', 0]]) {
          await page.keyboard.press(key);
          await until(async () => (await focused()) === want);
          const f = await focused(), s = await sel(), v = await shown();
          steps.push(`${key}->${f}`);
          if (f !== want || !only(s, want, 'true') || !only(v, want)) return { ok: false, detail: `${steps.join(' ')}; selected ${s}; visible ${v}` };
        }
        return { ok: true, detail: steps.join(' ') };
      });
      await check('/ 1440 tabs: Home/End move focus and selection', async () => {
        await tabs.nth(1).focus();
        await tabs.nth(1).press('End');
        await until(async () => (await focused()) === 3);
        const a = [await focused(), await sel(), await shown()];
        await tabs.nth(3).press('Home');
        await until(async () => (await focused()) === 0);
        const b = [await focused(), await sel(), await shown()];
        return { ok: a[0] === 3 && only(a[1], 3, 'true') && only(a[2], 3) && b[0] === 0 && only(b[1], 0, 'true') && only(b[2], 0), detail: `End -> ${a[0]}, Home -> ${b[0]}` };
      });
      await check('/ 1440 tabs: roving tabindex follows the selection', async () => {
        await tabs.nth(2).click();
        await until(async () => (await tabi())[2] === 0);
        const t = await tabi();
        return { ok: t.join() === '-1,-1,0,-1', detail: `tabindex ${t}` };
      });
      await tabs.nth(0).click();

      // Wishlist
      const hearts = block.locator('.vl-product-card__wish');
      const badge = page.locator('[data-vl-block="header"] .vl-header__tools a[href$="/mi-cuenta/lista-de-deseos/"] .vl-count');
      const stored = () => page.evaluate(() => window.localStorage.getItem('villeda:wishlist'));
      const first = panels.nth(0).locator('.vl-product-card__wish').first();
      let id = null;
      await check('/ 1440 wishlist: the heart toggles aria-pressed and saves the product ID in localStorage', async () => {
        id = Number(await first.getAttribute('data-product-id'));
        if ((await first.getAttribute('aria-pressed')) !== 'false') return { ok: false, detail: 'not unpressed at the start' };
        await first.click();
        await until(async () => (await first.getAttribute('aria-pressed')) === 'true');
        const on = await first.getAttribute('aria-pressed'), st = await stored();
        return { ok: on === 'true' && st === JSON.stringify([id]), detail: `aria-pressed ${on}, localStorage ${st}` };
      });
      await check('/ 1440 wishlist: header count badge goes 0 -> 1 -> 0 (created, then removed)', async () => {
        const one = await until(async () => (await badge.count()) === 1);
        const t1 = one ? (await badge.textContent()).trim() : null;
        const label = await page.locator('[data-vl-block="header"] a[href$="/mi-cuenta/lista-de-deseos/"]').getAttribute('aria-label');
        await first.click();
        const zero = await until(async () => (await badge.count()) === 0);
        return { ok: one && t1 === '1' && zero && (await first.getAttribute('aria-pressed')) === 'false' && (await stored()) === '[]' && label === 'Lista de deseos, 1 pieza',
          detail: `badge ${t1}, label "${label}", then ${zero ? 'removed' : 'still there'}, localStorage ${await stored()}` };
      });
      await check('/ 1440 wishlist: the state and the header badge persist across a reload (hearts of hidden panels too)', async () => {
        const hidden = panels.nth(1).locator('.vl-product-card__wish').first();
        const hid = Number(await hidden.getAttribute('data-product-id'));
        await page.evaluate((v) => window.localStorage.setItem('villeda:wishlist', JSON.stringify(v)), [hid]);
        await page.reload({ waitUntil: 'load' });
        await until(async () => (await badge.count()) === 1);
        const pressed = await panels.nth(1).locator(`.vl-product-card__wish[data-product-id="${hid}"]`).getAttribute('aria-pressed');
        const n = await badge.count();
        const txt = n ? (await badge.textContent()).trim() : null;
        await tabs.nth(1).click();
        const vis = await panels.nth(1).locator(`.vl-product-card__wish[data-product-id="${hid}"]`).isVisible();
        await panels.nth(1).locator(`.vl-product-card__wish[data-product-id="${hid}"]`).click();
        const gone = await until(async () => (await badge.count()) === 0);
        return { ok: pressed === 'true' && n === 1 && txt === '1' && vis && gone, detail: `hidden-panel heart ${pressed}, badge ${txt}, after unpress ${gone ? 'badge removed' : 'badge stays'}` };
      });
      await check('/ 1440 wishlist: malformed localStorage is treated as empty (no error, no badge)', async () => {
        const errs0 = pageErrors.length;
        await page.evaluate(() => window.localStorage.setItem('villeda:wishlist', '{not json'));
        await page.reload({ waitUntil: 'load' });
        await page.waitForTimeout(200);
        const pressed = await block.locator('.vl-product-card__wish[aria-pressed="true"]').count();
        const badge0 = await badge.count();
        // Without view.js nothing handles the click either, so a heart click must flip aria-pressed and create the badge.
        await block.locator('.vl-product-card__wish').first().click();
        const after = await until(async () => (await badge.count()) === 1);
        return { ok: pageErrors.length === errs0 && pressed === 0 && badge0 === 0 && after, detail: `errors ${pageErrors.length - errs0}, pressed before ${pressed}, badge before ${badge0}, badge after a click ${after ? 1 : 0}` };
      });
      await clear();
      await check('/ 1440 "Vista rápida" navigates to the product permalink', async () => {
        await page.reload({ waitUntil: 'load' });
        const card = panels.nth(0).locator('li.vl-product-card').first();
        const href = await card.locator('a.woocommerce-LoopProduct-link').getAttribute('href');
        await card.hover();
        await card.locator('.vl-product-card__quick').click();
        const ok = await until(async () => page.url() === href);
        return { ok, detail: `${page.url()} (want ${href})` };
      });
    } finally {
      await page.evaluate(() => window.localStorage.clear()).catch(() => {});
      await ctx.close();
    }
  }

  // ---- `/` (Task 8, after the CSS split fix): the carousel's 2-column rule at <= 1080 px comes from tarjeta-producto.css, not guia-regalos.css
  {
    const cols = async (blockGift) => {
      const ctx = await browser.newContext({ ...CONTEXT, viewport: { width: 834, height: HEIGHT } });
      let removed = 0;
      if (blockGift) {
        await ctx.route(`${WP}/`, async (route) => {
          const resp = await route.fetch();
          const body = (await resp.text()).replace(/<(style|link)[^>]*id=['"]villeda-block-guia-regalos(-inline)?-css['"][^>]*>(?:[\s\S]*?<\/style>)?/g, () => { removed++; return ''; });
          await route.fulfill({ response: resp, body });
        });
      }
      const page = await ctx.newPage();
      try {
        await page.goto(`${WP}/`, { waitUntil: 'load' });
        const gift = await page.evaluate(() => !!document.querySelector('[id^="villeda-block-guia-regalos"]'));
        const t = await page.locator('[data-vl-block="carrusel-productos"] [role="tabpanel"]:not([hidden]) .vl-product-grid').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
        return { t, gift, removed };
      } finally {
        await ctx.close();
      }
    };
    await check('/ 834 the product grid has 2 columns without guia-regalos.css (rule comes from tarjeta-producto.css)', async () => {
      const [without, withIt] = [await cols(true), await cols(false)];
      return { ok: without.removed === 1 && !without.gift && without.t === 2 && withIt.gift && withIt.t === 2,
        detail: `without guia-regalos.css: ${without.t} columns (stylesheet removed ${without.removed}x, still present ${without.gift}); with it: ${withIt.t}` };
    });
  }

  // ---- `/` (Task 9): store cards. Links, and the open-now badge computed in the browser from the time in America/Guatemala (UTC-6, no DST).
  {
    const { ctx, page } = await newPage(browser, 1440, selftest, `${WP}/`);
    try {
      await check('/ 1440 stores: tel, Waze (new tab, noopener) and "Agendar en esta tienda" links', async () => {
        const rows = await page.locator('[data-vl-block="tarjetas-tiendas"] .vl-store-card').evaluateAll((cards) => cards.map((c) => {
          const a = [...c.querySelectorAll('a')];
          return { tel: a[0].getAttribute('href'), book: a[1].getAttribute('href'), waze: a[2].getAttribute('href'), target: a[2].target, rel: a[2].rel };
        }));
        const want = [['tel:+50223365696', '/agendar-cita/?tienda=oakland-place', 'Oakland%20Place%2C%20Diagonal%206%2013-01%20Zona%2010%2C%20Guatemala'],
          ['tel:+50224742671', '/agendar-cita/?tienda=cc-miraflores', 'Centro%20Comercial%20Miraflores%2C%20Guatemala'],
          ['tel:+50223854109', '/agendar-cita/?tienda=galerias-la-pradera', 'Galer%C3%ADas%20La%20Pradera%2C%20Zona%2010%2C%20Guatemala']];
        const ok = rows.length === 3 && rows.every((r, i) => r.tel === want[i][0] && new globalThis.URL(r.book, WP).pathname + new globalThis.URL(r.book, WP).search === want[i][1]
          && r.waze === `https://waze.com/ul?q=${want[i][2]}&navigate=yes` && r.target === '_blank' && /\bnoopener\b/.test(r.rel));
        return { ok, detail: JSON.stringify(rows.map((r) => [r.tel, r.book.replace(WP, ''), r.waze.slice(0, 40)])) };
      });
    } finally {
      await ctx.close();
    }
    for (const [name, iso, want] of [['15:00', '2026-11-24T15:00:00-06:00', 'open'], ['21:00', '2026-11-24T21:00:00-06:00', 'closed']]) {
      const ctx2 = await browser.newContext({ ...CONTEXT, viewport: { width: 1440, height: HEIGHT } });
      if (selftest) await ctx2.route('**/blocks/tarjetas-tiendas/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest */' }));
      // Make the server-rendered badge say the opposite, so only view.js can produce the expected state.
      await ctx2.route(`${WP}/`, async (route) => {
        const resp = await route.fetch();
        let body = await resp.text();
        body = want === 'open'
          ? body.replace(/vl-badge vl-badge--open" data-vl-store-status>Abierto ahora/g, 'vl-badge vl-badge--soldout" data-vl-store-status>Cerrado · abre 10:00')
          : body.replace(/vl-badge vl-badge--soldout" data-vl-store-status>Cerrado · abre 10:00/g, 'vl-badge vl-badge--open" data-vl-store-status>Abierto ahora');
        await route.fulfill({ response: resp, body });
      });
      const pg = await ctx2.newPage();
      try {
        await pg.clock.setFixedTime(new Date(iso));
        await pg.goto(`${WP}/`, { waitUntil: 'load' });
        const label = want === 'open' ? '/ 1440 stores at 15:00 Guatemala: all three cards say "Abierto ahora" (vl-badge--open), even if the server said closed'
          : '/ 1440 stores at 21:00 Guatemala: all three cards say "Cerrado · abre 10:00" (vl-badge--soldout), even if the server said open';
        await check(label, async () => {
          const get = () => pg.locator('[data-vl-block="tarjetas-tiendas"] [data-vl-store-status]').evaluateAll((els) => els.map((e) => [e.textContent.trim(), e.className]));
          const exp = want === 'open' ? ['Abierto ahora', 'vl-badge vl-badge--open'] : ['Cerrado · abre 10:00', 'vl-badge vl-badge--soldout'];
          await until(async () => (await get()).every((b) => b[0] === exp[0]));
          const b = await get();
          return { ok: b.length === 3 && b.every((x) => x[0] === exp[0] && x[1] === exp[1]), detail: JSON.stringify(b) };
        });
      } finally {
        await ctx2.close();
      }
    }
  }

  // ---- `/` (Task 10): newsletter form (no request, Spanish messages, polite live region)
  {
    const { ctx, page } = await newPage(browser, 1440, selftest, `${WP}/`);
    try {
      page.setDefaultTimeout(3000);
      const form = page.locator('[data-vl-block="newsletter"] form');
      const input = form.locator('input[type="email"]');
      const status = form.locator('[role="status"]');
      const submit = form.locator('button[type="submit"]');
      const focusedIsInput = () => input.evaluate((e) => document.activeElement === e);
      await check('/ 1440 newsletter: an empty or invalid email shows "Escribe un correo válido." and focus stays in the field', async () => {
        const seen = [];
        for (const v of ['', 'no-es-un-correo']) {
          await input.fill(v);
          await submit.click();
          await until(async () => (await status.textContent()).trim() !== '');
          seen.push([v, (await status.textContent()).trim(), await focusedIsInput(), await input.getAttribute('aria-invalid'), await status.isVisible()]);
          await page.evaluate(() => { document.querySelector('[data-vl-block="newsletter"] [role="status"]').textContent = ''; });
          await page.locator('body').click({ position: { x: 5, y: 5 } });
        }
        return { ok: seen.every((x) => x[1] === 'Escribe un correo válido.' && x[2] && x[3] === 'true' && x[4]), detail: JSON.stringify(seen) };
      });
      await check('/ 1440 newsletter: a valid email shows the thank-you in the polite live region and makes no network request', async () => {
        const reqs = [];
        const onReq = (r) => reqs.push(r.url());
        const before = page.url();
        await input.fill('ana@example.com');
        page.on('request', onReq);
        await submit.click();
        const ok = await until(async () => (await status.textContent()).trim() === '¡Gracias! Te escribiremos con las próximas novedades.');
        await page.waitForTimeout(300);
        page.off('request', onReq);
        const live = await status.getAttribute('aria-live'), role = await status.getAttribute('role');
        return { ok: ok && reqs.length === 0 && live === 'polite' && role === 'status' && page.url() === before && (await input.inputValue()) === '' && (await status.isVisible()),
          detail: `message ${ok}, ${reqs.length} request(s) ${reqs.join(' ')}, aria-live ${live}, url unchanged ${page.url() === before}` };
      });
    } finally {
      await ctx.close();
    }
  }

  // ---- `/` (Task 10): the dock is a mobile bar (shown <= 640 px, as on the board); the bubble opens the assistant (step 7)
  {
    const probe = async (width) => {
      const { ctx, page } = await newPage(browser, width, selftest, `${WP}/`);
      try {
        return await page.evaluate(() => {
          const bar = document.querySelector('[data-vl-block="dock-movil"] .vl-dock__bar');
          const bubble = document.querySelector('[data-vl-block="dock-movil"] .vl-chat-bubble');
          const r = bar.getBoundingClientRect(), b = bubble.getBoundingClientRect();
          return { bar: getComputedStyle(bar).display, barTop: Math.round(r.top), barBottom: Math.round(r.bottom), innerHeight, bubble: b.width > 0, hint: getComputedStyle(document.querySelector('.vl-chat-hint')).display };
        });
      } finally {
        await ctx.close();
      }
    };
    for (const width of [1440, 834, 390]) {
      const p = await probe(width);
      await check(`/ ${width} dock bar is ${width === 390 ? 'visible, fixed to the bottom' : 'hidden'}`, async () => ({
        ok: width === 390 ? p.bar === 'grid' && p.barBottom === p.innerHeight : p.bar === 'none',
        detail: `bar display ${p.bar}, bottom ${p.barBottom}/${p.innerHeight}, bubble ${p.bubble}, hint ${p.hint}` }));
    }
    const { ctx, page } = await newPage(browser, 390, selftest, `${WP}/`);
    try {
      page.setDefaultTimeout(3000);
      await ctx.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>wa</title>' }));
      await check('/ 390 dock: the chat bubble opens the assistant (step 7), not WhatsApp; the bar\'s WhatsApp button keeps the prefilled message', async () => {
        let popup = false;
        ctx.on('page', () => { popup = true; });
        await page.locator('[data-vl-block="dock-movil"] .vl-chat-bubble').click();
        const open = await page.locator('#vl-chat').isVisible();
        await page.locator('#vl-chat .vl-chat__back').click();
        const barHref = await page.locator('[data-vl-block="dock-movil"] .vl-dock__bar a').nth(1).getAttribute('href');
        return { ok: open && !popup && barHref === WA, detail: `panel ${open}, popup ${popup}, bar ${barHref.slice(0, 40)}` };
      });
    } finally {
      await ctx.close();
    }
  }

  // ---- `/` hero meta line (owner correction 2026-11-26): "Relojería · Oro · Diamantes · Boda" aligns with the copy above it.
  for (const width of [1440, 834]) {
    const { ctx, page } = await newPage(browser, width, false, `${WP}/`);
    try {
      await check(`/ ${width} hero meta line aligns with the title and buttons`, async () => {
        const x = await page.evaluate(() => ({ title: Math.round(document.querySelector('.vl-hero__title').getBoundingClientRect().left), ctas: Math.round(document.querySelector('.vl-hero__ctas').getBoundingClientRect().left), meta: Math.round(document.querySelector('.vl-hero__meta > span').getBoundingClientRect().left) }));
        return { ok: Math.abs(x.meta - x.title) <= 1 && Math.abs(x.meta - x.ctas) <= 1, detail: JSON.stringify(x) };
      });
    } finally {
      await ctx.close();
    }
  }

  // ---- `/` focus indicators (WCAG 2.4.7 / 1.4.11): Tab through the whole page; every stop must show a visible indicator.
  // Visible = a non-zero box AND (an outline with width > 0 and style not none and a non-transparent colour, OR a box-shadow other
  // than none, OR a border whose width or colour differs from the unfocused state, with >= 3:1 contrast between the focused and
  // unfocused colour when only the colour changes). Elements inside [aria-hidden="true"] are skipped. The selftest injects
  // `*:focus{outline:none!important}`: the check must then FAIL.
  for (const width of [1440, 390]) {
    const { ctx, page } = await newPage(browser, width, false, `${WP}/`);
    try {
      page.setDefaultTimeout(5000);
      if (selftest) await page.addStyleTag({ content: '*:focus{outline:none!important} html{scroll-padding-bottom:0!important}' });
      let swept = [];
      await check(`/ ${width} every tab stop has a visible focus indicator`, async () => {
        await page.evaluate(() => {
          const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
          const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
          const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const backdrop = (e) => { for (let n = e.parentElement; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c[3] > 0) return c; } return [255, 255, 255, 1]; };
          const over = (c, bg) => [0, 1, 2].map((i) => c[i] * c[3] + bg[i] * (1 - c[3]));
          const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
          const snap = (e) => { const cs = getComputedStyle(e); return { bc: cs.borderBottomColor, bw: cs.borderBottomWidth, bs: cs.borderBottomStyle, btc: cs.borderTopColor, btw: cs.borderTopWidth }; };
          window.__vlFocus = { unfocused: new Map([...document.querySelectorAll('a,button,input,select,textarea,summary,[tabindex]')].map((e) => [e, snap(e)])),
            async judge(e) {
              for (const a of e.getAnimations()) { try { a.finish(); } catch (_) { /* infinite animation */ } } // let a border-color transition end
              const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
              // Overlap with the fixed dock bar, when it is shown (390), for elements outside it.
              // .vl-dock is a 0-height sticky wrapper; the visible bar is .vl-dock__bar (shown at <= 640px).
              const dock = document.querySelector('.vl-dock__bar'), dr = dock && getComputedStyle(dock).display !== 'none' ? dock.getBoundingClientRect() : null;
              const under = dr && !dock.contains(e) ? Math.max(0, Math.min(r.bottom, dr.bottom) - Math.max(r.top, dr.top)) : 0;
              const label = `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
              if (e.closest('[aria-hidden="true"]')) return { skip: true, label };
              const j = window.__vlFocus.judgeIndicator(e, r, cs, label);
              return { ...j, under: Math.round(under) };
            },
            judgeIndicator(e, r, cs, label) {
              if (!(r.width > 0 && r.height > 0)) return { ok: false, label, why: `box ${r.width}x${r.height}` };
              const oc = rgba(cs.outlineColor);
              if (parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== 'none' && oc[3] > 0) return { ok: true, label, how: 'outline' };
              if (cs.boxShadow !== 'none') return { ok: true, label, how: 'box-shadow' };
              const u = window.__vlFocus.unfocused.get(e), f = snap(e);
              if (u && f.bs !== 'none') {
                if (parseFloat(f.bw) !== parseFloat(u.bw) || parseFloat(f.btw) !== parseFloat(u.btw)) return { ok: true, label, how: 'border width' };
                if (f.bc !== u.bc) { const bg = backdrop(e), c = contrast(over(rgba(f.bc), bg), over(rgba(u.bc), bg)); if (c >= 3) return { ok: true, label, how: `border colour ${c.toFixed(2)}:1` }; return { ok: false, label, why: `outline none, border ${u.bc} -> ${f.bc} only ${c.toFixed(2)}:1 (< 3:1)` }; }
              }
              return { ok: false, label, why: `outline ${cs.outlineStyle} ${cs.outlineWidth}, no box-shadow, border unchanged` };
            } };
          document.activeElement?.blur();
        });
        const stops = [], seen = new Set();
        for (let i = 0; i < 400; i++) {
          await page.keyboard.press('Tab');
          const r = await page.evaluate(async () => {
            const e = document.activeElement;
            if (!e || e === document.body) return null;
            if (!e.__vlSeen) { e.__vlSeen = true; return await window.__vlFocus.judge(e); }
            return { again: true };
          });
          if (r === null || r.again) { if (r?.again || stops.length) break; continue; }
          stops.push(r);
        }
        swept = stops;
        const judged = stops.filter((s) => !s.skip), bad = judged.filter((s) => !s.ok);
        for (const b of bad) console.log(`  no visible focus: ${b.label} (${b.why})`);
        const how = {};
        for (const s of judged.filter((x) => x.ok)) how[s.how.replace(/ [\d.]+:1/, '')] = (how[s.how.replace(/ [\d.]+:1/, '')] ?? 0) + 1;
        const borderOnly = judged.filter((x) => x.ok && /^border/.test(x.how)).map((x) => `${x.label} ${x.how}`);
        return { ok: judged.length > 20 && bad.length === 0, detail: `${stops.length} stops, ${stops.length - judged.length} skipped (aria-hidden), ${bad.length} without indicator; ${JSON.stringify(how)}${borderOnly.length ? `; border-only: ${borderOnly.join(', ')}` : ''}` };
      });
      if (width === 390) {
        await check('/ 390 no focused element is under the mobile dock', async () => {
          const judged = swept.filter((s) => !s.skip), hidden = judged.filter((s) => s.under > 1);
          for (const h of hidden) console.log(`  under the dock: ${h.label} (${h.under}px overlap)`);
          return { ok: judged.length > 20 && hidden.length === 0, detail: `${judged.length} stops, ${hidden.length} overlapping the dock` };
        });
      }
    } finally {
      await ctx.close();
    }
  }

  const failures = results.filter((r) => !r.ok).length;
  if (!quiet) console.log(`${failures ? 'FAIL' : 'PASS'} interact (${URL}, ${WP}/): ${results.length - failures}/${results.length} assertions passed`);
  return { results, failures };
}

async function main() {
  const selftest = process.argv.includes('--selftest');
  const t0 = Date.now();
  const browser = await chromium.launch({ headless: true });
  try {
    if (!selftest) return (await runInteract(browser)).failures ? 1 : 0;
    console.log('selftest: blocks/header/view.js, blocks/guia-regalos/view.js and blocks/carrusel-productos/view.js and blocks/tarjetas-tiendas/view.js, blocks/newsletter/view.js and blocks/dock-movil/view.js replaced with empty scripts');
    const r = await runInteract(browser, { selftest: true });
    const missed = JS_DRIVEN.filter((n) => r.results.find((x) => x.name === n)?.ok !== false);
    console.log(`${missed.length ? 'FAIL' : 'PASS'} interact selftest: ${JS_DRIVEN.length - missed.length}/${JS_DRIVEN.length} JS-driven assertions failed without view.js`
      + `${missed.length ? ` (still passing: ${missed.join('; ')})` : ''}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const fmissed = FOCUS_DRIVEN.filter((n) => r.results.find((x) => x.name === n)?.ok !== false);
    console.log(`${fmissed.length ? 'FAIL' : 'PASS'} interact selftest (focus): ${FOCUS_DRIVEN.length - fmissed.length}/${FOCUS_DRIVEN.length} focus-indicator assertions failed with *:focus{outline:none!important} injected${fmissed.length ? ` (still passing: ${fmissed.join('; ')})` : ''}`);
    const dmissed = DOCK_DRIVEN.filter((n) => r.results.find((x) => x.name === n)?.ok !== false);
    console.log(`${dmissed.length ? 'FAIL' : 'PASS'} interact selftest (dock): ${DOCK_DRIVEN.length - dmissed.length}/${DOCK_DRIVEN.length} dock-overlap assertions failed with scroll-padding-bottom:0 forced${dmissed.length ? ` (still passing: ${dmissed.join('; ')})` : ''}`);
    return missed.length || fmissed.length || dmissed.length ? 1 : 0;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((c) => process.exit(c), (e) => { console.error(`FAIL: ${e.stack || e}`); process.exit(1); });
}
