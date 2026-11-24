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
  '/ 1440 chips: Space on a focused chip presses it', '/ 1440 chips: exactly one chip is pressed after every change'];

async function newPage(browser, width, selftest, url = URL) {
  const ctx = await browser.newContext({ ...CONTEXT, viewport: { width, height: HEIGHT } });
  if (selftest) {
    await ctx.route('**/blocks/header/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest: header view.js removed */' }));
    await ctx.route('**/blocks/guia-regalos/view.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* selftest: guia-regalos view.js removed */' }));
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
    console.log('selftest: blocks/header/view.js and blocks/guia-regalos/view.js replaced with empty scripts');
    const r = await runInteract(browser, { selftest: true });
    const missed = JS_DRIVEN.filter((n) => r.results.find((x) => x.name === n)?.ok !== false);
    console.log(`${missed.length ? 'FAIL' : 'PASS'} interact selftest: ${JS_DRIVEN.length - missed.length}/${JS_DRIVEN.length} JS-driven assertions failed without view.js`
      + `${missed.length ? ` (still passing: ${missed.join('; ')})` : ''}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    return missed.length ? 1 : 0;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((c) => process.exit(c), (e) => { console.error(`FAIL: ${e.stack || e}`); process.exit(1); });
}
