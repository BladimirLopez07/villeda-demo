#!/usr/bin/env node
// Renders the board's 6 watch SVGs (design/Main.dc.html renderVals(): P.pN.img -> IMG -> MANIFEST.tsv)
// to 800x800 PNGs in bin/setup/img/pN-<brand>.png. Headless Playwright from tests/visual (one browser,
// closed in finally). Run: node bin/setup/render-images.mjs
// With --sample it renders instead the board's jewelry and wedding SVGs (assets/img/) used by the SAMPLE showcase pieces of
// bin/setup/sample-showcase.php to bin/setup/img/sample-<svg name>.png (the watches are left untouched).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(path.join(ROOT, 'tests/visual/package.json'))('playwright');

const board = fs.readFileSync(path.join(ROOT, 'design/Main.dc.html'), 'utf8');
const IMG = Object.fromEntries([...board.match(/const IMG = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): '\/_blob\/(\w+)'/g)].map((m) => [m[1], m[2]]));
const manifest = Object.fromEntries(fs.readFileSync(path.join(ROOT, 'assets/img/MANIFEST.tsv'), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t')));
const SAMPLE = process.argv.includes('--sample');
const SAMPLE_SVGS = ['chain-gold-pendant', 'chain-ring-gold-set', 'earrings-silver-drop', 'pendant-diamond-necklace', 'ring-diamond-solitaire', 'ring-diamond-with-band-dark', 'ring-wedding-bands-gold'];
const items = SAMPLE ? [] : [...board.matchAll(/(p\d): \{ brand: '([^']+)'[^}]*?img: IMG\.(\w+)/g)];
if (!SAMPLE && items.length !== 6) throw new Error(`expected 6 products in the board, found ${items.length}`);

const outDir = path.join(ROOT, 'bin/setup/img');
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 800 }, deviceScaleFactor: 1 });
  const jobs = SAMPLE
    ? SAMPLE_SVGS.map((n) => [null, 'sample', n, null])
    : items;
  for (const [, key, brand, imgKey] of jobs) {
    const svg = SAMPLE ? path.join(ROOT, 'assets/img', `${brand}.svg`) : path.join(ROOT, manifest[IMG[imgKey]]);
    // A data URI: a file:// <img> inside a setContent() page (about:blank) is blocked and screenshots as a broken image.
    const uri = `data:image/svg+xml;base64,${fs.readFileSync(svg).toString('base64')}`;
    await page.setContent(`<style>html,body{margin:0}img{display:block;width:800px;height:800px}</style><img src="${uri}">`);
    await page.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0);
    const slug = SAMPLE ? brand : brand.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-');
    await page.screenshot({ path: path.join(outDir, `${key}-${slug}.png`), clip: { x: 0, y: 0, width: 800, height: 800 } });
    console.log(`${key}-${slug}.png`);
  }
} finally {
  await browser.close();
}
