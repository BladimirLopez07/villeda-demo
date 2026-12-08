#!/usr/bin/env node
// Headless visual check: board reference pages (board.mjs) vs WordPress, block by block.
//
//   node diff.mjs --page parts|home [--page …] [--block <slug>] [--interact] [--selftest]
//
// One headless Chromium for the whole run (closed in finally). Per width (1440, 834, 390): one context
// with reducedMotion 'reduce', timezone America/Guatemala, clock fixed at 2026-11-24 15:00 (set before
// navigation, same for both pages). Waits for document.fonts.ready and every <img> loaded.
// For each [data-vl-block] of the reference: element screenshots in both pages (foreign fixed/sticky
// elements hidden), padded to the same size, pixelmatch threshold 0.1, ratio = diff pixels / total pixels,
// compared to thresholds.json. A reference block missing in WordPress FAILs unless it is in the page's
// `pending` list; a pending block that WordPress already renders FAILs too ("remove from pending").
// WordPress page only: horizontal overflow (scrollWidth <= innerWidth), console/page errors,
// axe-core (wcag2a + wcag2aa).
// Output: out/<page>/<width>/<block>-{ref,wp,diff}.png and out/<page>/report.json. Exit 1 on any failure.
// --interact also runs interact.mjs (header behaviour on /?p=1) in the same browser.
//
// --selftest proves the harness can fail, without touching theme files (first --page only):
// (a) a footer CSS change injected with page.addStyleTag must push the footer over its threshold;
// (b) an injected 1600px-wide element must trigger the overflow failure;
// (c) the footer removed from the WordPress DOM must FAIL as "missing in WordPress".
// Exit 0 only if all three are detected. Output: out/<page>-selftest/.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { buildBoards, FIXED_TIME } from './board.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');
export const WP = process.env.VL_WP_URL || 'http://localhost:10003';
export const WIDTHS = [1440, 834, 390];
export const HEIGHT = 1000;
// The cookie banner (blocks/banner-cookies) is fixed over the page until a choice is saved: every context starts with the choice saved
// so it never covers the pages under test. The estados tests that exercise the banner use contexts without it.
const COOKIES_CHOSEN = { cookies: [], origins: [{ origin: WP, localStorage: [{ name: 'villeda:cookies', value: 'accepted' }] }] };
export const CONTEXT = { deviceScaleFactor: 1, reducedMotion: 'reduce', timezoneId: 'America/Guatemala', locale: 'es-GT', storageState: COOKIES_CHOSEN };

// page → WordPress URL and the boards that hold the reference blocks (first board holding a slug wins).
const PAGES = {
  parts: { url: '/?p=1', boards: ['Header', 'Footer'] },
  home: { url: '/', boards: ['Main'] },
};

function parseArgs(argv) {
  const a = { pages: [], block: null, selftest: false, interact: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--page') a.pages.push(argv[++i]);
    else if (argv[i] === '--block') a.block = argv[++i];
    else if (argv[i] === '--selftest') a.selftest = true;
    else if (argv[i] === '--interact') a.interact = true;
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  if (!a.pages.length || a.pages.some((p) => !PAGES[p])) {
    throw new Error('usage: node diff.mjs --page parts|home [--page …] [--block <slug>] [--interact] [--selftest]');
  }
  return a;
}

// Max |top WP - top board| of a compared block (document coordinates), px.
const TOP_TOLERANCE = 2;
const pct = (r) => (r * 100).toFixed(3) + '%';

async function settle(page) {
  // Lazy images would only load once scrolled to; load them all now (behaviour only, not looks).
  await page.evaluate(async () => {
    document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; });
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null
      : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }))));
    // Large raster images (the WooCommerce product PNGs) are decoded off-thread: a screenshot taken right after `complete` can miss them.
    await Promise.all([...document.images].map((img) => (img.decode ? img.decode().catch(() => null) : null)));
  });
}

async function open(ctx, url, { mutateCss, mutateOverflow, mutateRemove, collect } = {}) {
  const page = await ctx.newPage();
  if (collect) {
    page.on('console', (m) => { if (m.type() === 'error') collect.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => collect.push(`pageerror: ${e.message}`));
  }
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto(url, { waitUntil: 'load' });
  if (mutateCss) await page.addStyleTag({ content: mutateCss });
  if (mutateOverflow) {
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.id = 'vl-selftest-overflow';
      d.style.cssText = 'width:1600px;height:1px';
      document.body.appendChild(d);
    });
  }
  if (mutateRemove) await page.evaluate((sel) => document.querySelectorAll(sel).forEach((e) => e.remove()), `[data-vl-block="${mutateRemove}"]`);
  await settle(page);
  return page;
}

async function slugs(page) {
  return page.evaluate(() => [...new Set([...document.querySelectorAll('[data-vl-block]')].map((e) => e.dataset.vlBlock))]);
}

function pad(png, w, h) {
  if (png.width === w && png.height === h) return png;
  const out = new PNG({ width: w, height: h }); // transparent padding: counts as different where the other has pixels
  PNG.bitblt(png, out, 0, 0, png.width, png.height, 0, 0);
  return out;
}

// Fixed/sticky elements outside the block (the sticky overlay header, the mobile dock, the chat bubble)
// would be painted over a block screenshot. While a block is captured, every element with computed
// position fixed|sticky that is not the block, inside it or one of its ancestors gets
// data-vl-overlay-hidden (visibility:hidden, no layout change). Same on both pages; restored afterwards.
export async function hideOverlays(page, slug) {
  return page.evaluate((sel) => {
    if (!document.getElementById('vl-overlay-hide')) {
      const st = document.createElement('style');
      st.id = 'vl-overlay-hide';
      // transition:none so a visibility transition (1 ms under reduced motion) can't keep it painted.
      st.textContent = '[data-vl-overlay-hidden],[data-vl-overlay-hidden] *{visibility:hidden!important;transition:none!important}';
      document.head.appendChild(st);
    }
    const b = document.querySelector(sel);
    let n = 0;
    for (const e of document.querySelectorAll('body *')) {
      if (!b || e === b || b.contains(e) || e.contains(b)) continue;
      const p = getComputedStyle(e).position;
      if (p === 'fixed' || p === 'sticky') { e.setAttribute('data-vl-overlay-hidden', ''); n++; }
    }
    return n;
  }, `[data-vl-block="${slug}"]`);
}

export async function restoreOverlays(page) {
  await page.evaluate(() => {
    document.querySelectorAll('[data-vl-overlay-hidden]').forEach((e) => e.removeAttribute('data-vl-overlay-hidden'));
    document.getElementById('vl-overlay-hide')?.remove();
  });
}

export async function shot(page, slug) {
  const loc = page.locator(`[data-vl-block="${slug}"]`).first();
  if (!(await loc.isVisible())) return null;
  await hideOverlays(page, slug);
  try {
    // Integer inner box: top/left = ceil, bottom/right = floor of the block's fractional box (document coordinates), the
    // same rule on both pages. A fractional box would otherwise include the edge row of the neighbouring block
    // (carrusel-marcas at 1440: a 1-row diff from the pending neighbour).
    const clip = await loc.evaluate((e) => {
      const r = e.getBoundingClientRect(), sx = window.scrollX, sy = window.scrollY;
      const x = Math.ceil(r.left + sx), y = Math.ceil(r.top + sy);
      return { x, y, width: Math.floor(r.right + sx) - x, height: Math.floor(r.bottom + sy) - y };
    });
    if (clip.width < 1 || clip.height < 1) return await loc.screenshot({ animations: 'disabled', caret: 'hide', timeout: 15000 });
    return await page.screenshot({ clip, fullPage: true, animations: 'disabled', caret: 'hide', timeout: 15000 });
  } finally {
    await restoreOverlays(page);
  }
}

// Pads both images to the same size and pixelmatches them.
function compare(refBuf, wpBuf) {
  const ref = PNG.sync.read(refBuf), wp = PNG.sync.read(wpBuf);
  const w = Math.max(ref.width, wp.width), h = Math.max(ref.height, wp.height);
  const diff = new PNG({ width: w, height: h });
  const n = pixelmatch(pad(ref, w, h).data, pad(wp, w, h).data, diff.data, w, h, { threshold: 0.1 });
  return { ratio: n / (w * h), diffPixels: n, ref: [ref.width, ref.height], wp: [wp.width, wp.height],
    dw: wp.width - ref.width, dh: wp.height - ref.height, diffPng: PNG.sync.write(diff) };
}

const topY = (page, slug) => page.evaluate((sel) => {
  const e = document.querySelector(sel);
  return e ? e.getBoundingClientRect().top + window.scrollY : null;
}, `[data-vl-block="${slug}"]`);

// Sub-pixel phase: a block that starts at y = 113.59 px on WordPress (because of content above it that
// is not under test) and at y = 0 in the board is rasterised with different pixel rounding, which shows up
// as a diff of every text line. Before the screenshots, the REFERENCE page gets an invisible spacer
// (or extra margin-top in a flex/grid parent) of the fractional difference, so both blocks start at the same
// fractional y. WordPress is never modified. Returns the px added (0 to < 1).
async function alignPhase(ref, wp, slug) {
  const [ry, wy] = [await topY(ref, slug), await topY(wp, slug)];
  if (ry === null || wy === null) return 0;
  const delta = (((wy % 1) - (ry % 1)) % 1 + 1) % 1;
  if (delta < 0.001 || delta > 0.999) return 0;
  await ref.evaluate(([sel, d]) => {
    const e = document.querySelector(sel);
    const pd = getComputedStyle(e.parentElement).display;
    if (/flex|grid/.test(pd)) {
      e.style.marginTop = `calc(${getComputedStyle(e).marginTop} + ${d}px)`;
    } else {
      const sp = document.createElement('div');
      sp.setAttribute('aria-hidden', 'true');
      sp.style.cssText = `height:${d}px;margin:0;padding:0;border:0`;
      e.before(sp);
    }
  }, [`[data-vl-block="${slug}"]`, delta]);
  return delta;
}

async function runAxe(page, block) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async (sel) => {
    const r = await window.axe.run(sel ? { include: [[sel]] } : document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: String(v.nodes[0]?.target?.[0] ?? '') }));
  }, block ? `[data-vl-block="${block}"]` : null);
}

// thresholds.json: { default, blocks: {slug: {max, reason}}, pages: {page: {pending: [slug], blocks: {slug: {max|skip, shifts, reason}}}} }
function rules(page) {
  const t = JSON.parse(fs.readFileSync(path.join(HERE, 'thresholds.json'), 'utf8'));
  const pg = t.pages?.[page] ?? {};
  return {
    pending: pg.pending ?? [],
    rule: (slug) => ({ ...(t.blocks?.[slug] ?? {}), ...(pg.blocks?.[slug] ?? {}) }),
    max: (slug) => pg.blocks?.[slug]?.max ?? t.blocks?.[slug]?.max ?? t.default,
  };
}

// One full pass over the widths for one page. Returns the report.
async function pass(browser, page, opts, refs, outDir, mutation = {}) {
  const { pending, rule, max: limit } = rules(page);
  const report = { page, url: WP + PAGES[page].url, widths: {}, failures: [] };
  const fail = (msg) => report.failures.push(msg);
  const wanted = (slug) => !opts.block || slug === opts.block;
  for (const width of WIDTHS) {
    const ctx = await browser.newContext({ ...CONTEXT, viewport: { width, height: HEIGHT } });
    const errors = [];
    const W = { blocks: {}, tops: {}, skippedTops: {}, overflow: null, errors, axe: [] };
    report.widths[width] = W;
    try {
      const wp = await open(ctx, WP + PAGES[page].url, { ...mutation, collect: errors });
      const wpSlugs = await slugs(wp);
      const refSlugs = new Set();
      const dir = path.join(outDir, String(width));
      fs.mkdirSync(dir, { recursive: true });
      for (const [board, file] of Object.entries(refs)) {
        const ref = await open(ctx, pathToFileURL(file).href);
        // Document tops, taken before alignPhase adds its sub-pixel spacers to the reference.
        const refTops = {};
        for (const s of await slugs(ref)) refTops[s] = await topY(ref, s);
        for (const slug of await slugs(ref)) {
          refSlugs.add(slug);
          if (W.blocks[slug] || !wanted(slug)) continue;
          const r0 = rule(slug);
          const inWp = wpSlugs.includes(slug);
          if (r0.skip) { W.blocks[slug] = { board, status: 'SKIP', note: r0.reason || 'skip' }; continue; }
          if (pending.includes(slug)) {
            if (inWp) {
              W.blocks[slug] = { board, status: 'FAIL', note: 'rendered by WordPress: remove from pending' };
              fail(`${width} ${slug}: rendered by WordPress but listed as pending in thresholds.json (remove it from pending)`);
            } else {
              W.blocks[slug] = { board, status: 'PENDING', note: 'not built yet' };
            }
            continue;
          }
          if (!inWp) {
            W.blocks[slug] = { board, status: 'FAIL', note: 'missing in WordPress' };
            fail(`${width} ${slug}: missing in WordPress`);
            continue;
          }
          const phase = await alignPhase(ref, wp, slug);
          const [r, w] = [await shot(ref, slug), await shot(wp, slug)];
          if (!r && !w) { W.blocks[slug] = { board, status: 'skip', note: 'hidden in both (not visible until opened)' }; continue; }
          if (r && w) W.tops[slug] = { ref: refTops[slug], wp: (await topY(wp, slug)) - phase };
          if (!r || !w) {
            W.blocks[slug] = { board, status: 'FAIL', note: `visible only in ${r ? 'reference' : 'WordPress'}` };
            fail(`${width} ${slug}: visible only in ${r ? 'reference' : 'WordPress'}`);
            continue;
          }
          const c = compare(r, w);
          fs.writeFileSync(path.join(dir, `${slug}-ref.png`), r);
          fs.writeFileSync(path.join(dir, `${slug}-wp.png`), w);
          fs.writeFileSync(path.join(dir, `${slug}-diff.png`), c.diffPng);
          const max = limit(slug);
          const ok = c.ratio <= max;
          W.blocks[slug] = { board, status: ok ? 'PASS' : 'FAIL', ratio: c.ratio, max, diffPixels: c.diffPixels,
            refSize: c.ref, wpSize: c.wp, dw: c.dw, dh: c.dh, refPhasePx: phase };
          if (!ok) fail(`${width} ${slug}: ratio ${pct(c.ratio)} > max ${pct(max)}`);
        }
        await ref.close();
      }
      // Block position: the per-block captures can't see space BETWEEN blocks (a 24 px flow gap), so the
      // document top of each compared block must match the board's. Home only: the parts page has other content around.
      if (page === 'home') {
        // A block marked `shifts` in thresholds.json (an accepted deviation that changes its height) moves the blocks
        // below it by exactly its height change, and no more.
        const shiftAbove = (slug) => Object.entries(W.blocks).filter(([s, b]) => s !== slug && rule(s).shifts && W.tops[s] && W.tops[s].ref < W.tops[slug].ref).reduce((sum, [, b]) => sum + (b.dh || 0), 0);
        for (const [slug, t] of Object.entries(W.tops)) {
          t.shift = shiftAbove(slug);
          t.delta = t.wp - t.ref - t.shift;
          if (Math.abs(t.delta) > TOP_TOLERANCE) fail(`${width} ${slug}: top ${t.wp.toFixed(1)} vs board ${t.ref.toFixed(1)} (Δ ${t.delta.toFixed(1)} px > ${TOP_TOLERANCE})`);
        }
        for (const [slug, b] of Object.entries(W.blocks)) {
          if (!W.tops[slug] && b.board) W.skippedTops[slug] = b.status === 'SKIP' ? `skipped: ${b.note}` : b.status === 'skip' ? b.note : `${b.status}: ${b.note}`;
        }
      }
      for (const slug of pending) {
        if (!refSlugs.has(slug) && wanted(slug)) fail(`${width} ${slug}: listed as pending but not in the reference board(s)`);
      }
      for (const slug of wpSlugs) {
        if (!W.blocks[slug] && wanted(slug)) W.blocks[slug] = { status: 'skip', note: 'not in the reference board(s)' };
      }
      W.overflow = await wp.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
      if (W.overflow.scrollWidth > W.overflow.innerWidth) fail(`${width} overflow: scrollWidth ${W.overflow.scrollWidth} > innerWidth ${W.overflow.innerWidth}`);
      if (!mutation.mutateCss && !mutation.mutateOverflow && !mutation.mutateRemove) {
        W.axe = await runAxe(wp, opts.block);
        for (const v of W.axe) fail(`${width} axe ${v.id} (${v.impact}, ${v.nodes} nodes, first: ${v.target})`);
      }
      for (const e of errors) fail(`${width} ${e}`);
      await wp.close();
    } finally {
      await ctx.close();
    }
  }
  return report;
}

function printTable(report) {
  console.log(`== --page ${report.page} (${report.url})`);
  const rows = [['block', 'width', 'ratio', 'max', 'size Δ (w×h px)', 'status']];
  const slugsAll = [...new Set(Object.values(report.widths).flatMap((w) => Object.keys(w.blocks)))];
  for (const slug of slugsAll) {
    for (const width of WIDTHS) {
      const b = report.widths[width]?.blocks[slug];
      if (!b) continue;
      rows.push(b.ratio === undefined ? [slug, String(width), '-', '-', '-', `${b.status} (${b.note})`]
        : [slug, String(width), pct(b.ratio), pct(b.max), `${b.dw >= 0 ? '+' : ''}${b.dw}×${b.dh >= 0 ? '+' : ''}${b.dh}`, b.status]);
    }
  }
  const wd = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  for (const r of rows) console.log(r.map((c, i) => c.padEnd(wd[i])).join('  ').trimEnd());
  if (report.page === 'home') {
    console.log(`block top (document y, WP vs board; FAIL when |Δ| > ${TOP_TOLERANCE} px). At 834 the board page is 858 px wide (flag 40, store-card overflow); tops are still comparable.`);
    for (const width of WIDTHS) {
      const W = report.widths[width];
      const rows = [['block', 'board top', 'WP top', 'Δ', 'status']];
      for (const [slug, t] of Object.entries(W.tops)) rows.push([slug, t.ref.toFixed(1), t.wp.toFixed(1), (t.delta >= 0 ? '+' : '') + t.delta.toFixed(1), Math.abs(t.delta) > TOP_TOLERANCE ? 'FAIL' : 'ok']);
      const wd = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
      console.log(`-- ${width}`);
      for (const r of rows) console.log(r.map((c, i) => (i && i < 4 ? c.padStart(wd[i]) : c.padEnd(wd[i]))).join('  ').trimEnd());
      for (const [slug, why] of Object.entries(W.skippedTops)) console.log(`   excluded ${slug}: ${why}`);
    }
  }
  for (const width of WIDTHS) {
    const W = report.widths[width];
    if (!W) continue;
    const o = W.overflow;
    console.log(`${width}: overflow ${o ? `${o.scrollWidth}/${o.innerWidth} ${o.scrollWidth > o.innerWidth ? 'FAIL' : 'ok'}` : '-'}; console errors ${W.errors.length}; axe violations ${W.axe.length}`);
  }
}

async function selftest(browser, page, refs, t0) {
  const outDir = path.join(HERE, 'out', `${page}-selftest`);
  fs.rmSync(outDir, { recursive: true, force: true });
  const opts = { block: 'footer' };
  const at = (r, f) => WIDTHS.map((w) => `${w}: ${f(r.widths[w])}`).join(', ');
  const fb = (W) => W.blocks.footer ?? {};

  // Not 120px: spacing-70 already resolves to 120px at 1440, so that change would be invisible there.
  const css = '.vl-footer{padding-top:200px}';
  const a = await pass(browser, page, opts, refs, path.join(outDir, 'css'), { mutateCss: css });
  const nA = WIDTHS.filter((w) => fb(a.widths[w]).status === 'FAIL').length;
  console.log(`selftest (a) addStyleTag "${css}": footer over threshold at ${nA}/${WIDTHS.length} widths (${at(a, (W) => (fb(W).ratio !== undefined ? pct(fb(W).ratio) : fb(W).note))})`);

  const b = await pass(browser, page, opts, refs, path.join(outDir, 'overflow'), { mutateOverflow: true });
  const nB = WIDTHS.filter((w) => b.widths[w].overflow.scrollWidth > b.widths[w].overflow.innerWidth).length;
  console.log(`selftest (b) injected 1600px element: overflow detected at ${nB}/${WIDTHS.length} widths (${at(b, (W) => `${W.overflow.scrollWidth}/${W.overflow.innerWidth}`)})`);

  const c = await pass(browser, page, opts, refs, path.join(outDir, 'missing'), { mutateRemove: 'footer' });
  const nC = WIDTHS.filter((w) => fb(c.widths[w]).status === 'FAIL' && fb(c.widths[w]).note === 'missing in WordPress').length;
  console.log(`selftest (c) footer removed from the WordPress DOM: "missing in WordPress" at ${nC}/${WIDTHS.length} widths (${at(c, (W) => `${fb(W).status} ${fb(W).note ?? ''}`.trim())})`);

  // (d) block position: a 10px margin-top on one Home block moves it (and everything below) by 10 px. Home board, whatever --page says.
  const hrefs = buildBoards(PAGES.home.boards);
  const dcss = '[data-vl-block="newsletter"]{margin-top:10px}';
  const d = await pass(browser, 'home', { block: 'newsletter' }, hrefs, path.join(outDir, 'position'), { mutateCss: dcss });
  const nD = WIDTHS.filter((w) => Math.abs(d.widths[w].tops.newsletter?.delta ?? 0) > TOP_TOLERANCE && d.failures.some((f) => f.startsWith(`${w} newsletter: top`))).length;
  console.log(`selftest (d) addStyleTag "${dcss}": block-position FAIL at ${nD}/${WIDTHS.length} widths (${at(d, (W) => `Δ ${W.tops.newsletter?.delta?.toFixed(1)}`)})`);

  const okA = nA === WIDTHS.length && a.failures.length > 0;
  const okB = nB === WIDTHS.length && b.failures.length > 0;
  const okC = nC === WIDTHS.length && c.failures.length > 0;
  const okD = nD === WIDTHS.length;
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ css: a, overflow: b, missing: c, position: d }, null, 2));
  const word = (ok) => (ok ? 'detected' : 'NOT detected');
  console.log(`${okA && okB && okC && okD ? 'PASS' : 'FAIL'} selftest: CSS mutation ${word(okA)}, overflow mutation ${word(okB)}, missing block ${word(okC)}, block-position mutation ${word(okD)}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return okA && okB && okC && okD;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const t0 = Date.now();
  const browser = await chromium.launch({ headless: true });
  let failed = false;
  try {
    if (args.selftest) {
      const page = args.pages[0];
      failed = !(await selftest(browser, page, buildBoards(PAGES[page].boards), t0));
    } else {
      for (const page of args.pages) {
        const tp = Date.now();
        const outDir = path.join(HERE, 'out', page);
        fs.rmSync(outDir, { recursive: true, force: true });
        const report = await pass(browser, page, args, buildBoards(PAGES[page].boards), outDir);
        report.seconds = (Date.now() - tp) / 1000;
        fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
        printTable(report);
        for (const f of report.failures) console.log(`FAIL: ${f}`);
        console.log(`${report.failures.length ? 'FAIL' : 'PASS'} --page ${page}: ${report.failures.length} failure(s), ${report.seconds.toFixed(1)} s, report ${path.relative(process.cwd(), path.join(outDir, 'report.json'))}`);
        if (report.failures.length) failed = true;
      }
    }
    if (args.interact) {
      const { runInteract } = await import('./interact.mjs');
      const r = await runInteract(browser);
      if (r.failures) failed = true;
    }
    console.log(`${failed ? 'FAIL' : 'PASS'} total ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } finally {
    await browser.close();
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((c) => process.exit(c), (e) => { console.error(`FAIL: ${e.stack || e}`); process.exit(1); });
}
