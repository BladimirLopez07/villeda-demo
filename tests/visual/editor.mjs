#!/usr/bin/env node
// Headless editor test (Task 5, check 11): the shared editor script assets/js/block-fields.js.
//
//   node editor.mjs
//
// 1. A test administrator `vl-editor-test-<random>` is created with WP-CLI (random password, passed on stdin, never
//    printed or written to disk) and deleted in `finally`. Leftovers of a crashed run (same login prefix) are deleted first.
// 2. Logs in to wp-admin and opens "Inicio" in the editor:
//    - bootstrapped attributes keep `vlLabel`/`vlField` (how the labels reach the editor);
//    - the inserter lists the Villeda blocks under "Villeda" with their Spanish titles;
//    - the hero is selected, its sidebar fields have the Spanish labels, the eyebrow is changed in the sidebar, the page
//      is saved and the front end shows it; screenshots of the sidebar go to out/editor/;
//    - a temporary test-only block type (registered in the page through window.villedaBlockFields.register, nothing
//      shipped) proves the image and the array-of-objects generators: select image, alt, add / move / remove items.
// 3. Site Editor: the header and footer template parts and the front-page template load without a block error.
// 4. `finally`: "Inicio" is restored with `bin/wp eval-file bin/setup/front-page.php` and compared with
//    bin/setup/home-blocks.php, the test user is deleted, the browser is closed.
// Console `error` messages and page errors in the editor are collected; ALLOWED_CONSOLE lists the only exceptions.
// Exit 0 only if every assertion passes.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const WP = process.env.VL_WP_URL || 'http://localhost:10003';
const OUT = path.join(HERE, 'out', 'editor');
const PREFIX = 'vl-editor-test-';
const THEME = path.join(ROOT, 'app/public/wp-content/themes/villeda');

// Expected Spanish titles of every villeda/* block. Tasks 6-10 add their Home blocks to this map (category 'villeda').
// header/footer are template-part blocks in the core "theme" category, so they are not in the Villeda inserter panel.
const EXPECTED_TITLES = {
  'villeda/hero-editorial': { title: 'Héroe editorial', category: 'villeda' },
  'villeda/categorias-visuales': { title: 'Categorías visuales', category: 'villeda' },
  'villeda/carrusel-marcas': { title: 'Carrusel de marcas', category: 'villeda' },
  'villeda/banner-cta-visita': { title: 'Banner de visita', category: 'villeda' },
  'villeda/joyeria-material': { title: 'Joyería por material', category: 'villeda' },
  'villeda/boda-emocional': { title: 'Boda y compromiso', category: 'villeda' },
  'villeda/carrusel-productos': { title: 'Carrusel de productos', category: 'villeda' },
  'villeda/guia-regalos': { title: 'Guía de regalos', category: 'villeda' },
  'villeda/historia-breve': { title: 'Historia breve', category: 'villeda' },
  'villeda/sellos-confianza': { title: 'Sellos de confianza', category: 'villeda' },
  'villeda/tarjetas-tiendas': { title: 'Tarjetas de tiendas', category: 'villeda' },
  'villeda/newsletter': { title: 'Boletín', category: 'villeda' },
  'villeda/dock-movil': { title: 'Barra móvil', category: 'villeda' },
  'villeda/visto-en-redes': { title: 'Visto en redes', category: 'villeda' },
  'villeda/header': { title: 'Encabezado Villeda', category: 'theme' },
  'villeda/footer': { title: 'Pie de página Villeda', category: 'theme' },
  // Step 6, batch C: template blocks registered client-side (supports.autoRegister), not offered in the inserter.
  'villeda/banner-cookies': { title: 'Aviso de cookies', category: 'theme' },
  'villeda/estado-404': { title: 'Página no encontrada (404)', category: 'theme' },
  'villeda/marca': { title: 'Marca', category: 'theme' },
  // Page blocks of steps 3-6: registered in the editor through supports.autoRegister (otherwise core/missing in the Site Editor).
  'villeda/agendar-cita': { title: 'Agendar visita', category: 'villeda', inserter: false },
  'villeda/boda-y-compromiso': { title: 'Boda y compromiso', category: 'villeda', inserter: false },
  'villeda/carrito': { title: 'Carrito', category: 'villeda', inserter: false },
  'villeda/catalogo': { title: 'Catálogo de relojes', category: 'villeda', inserter: false },
  'villeda/checkout': { title: 'Finalizar compra', category: 'villeda', inserter: false },
  'villeda/faq': { title: 'Preguntas frecuentes y contacto', category: 'villeda', inserter: false },
  'villeda/ficha-producto': { title: 'Ficha de producto', category: 'villeda', inserter: false },
  'villeda/historia': { title: 'Nuestra historia', category: 'villeda', inserter: false },
  'villeda/joyeria': { title: 'Joyería', category: 'villeda', inserter: false },
  'villeda/mi-cuenta': { title: 'Mi cuenta', category: 'villeda', inserter: false },
  'villeda/portal': { title: 'Portal de asesores', category: 'villeda', inserter: false },
  'villeda/regalos': { title: 'Regalos', category: 'villeda', inserter: false },
  'villeda/servicios': { title: 'Servicios', category: 'villeda', inserter: false },
  'villeda/tiendas': { title: 'Tiendas', category: 'villeda', inserter: false },
};

// Console errors that are tolerated, each with the reason. Empty: anything logged as an error fails the run.
const ALLOWED_CONSOLE = [
  // { match: /regex on the message text/, reason: 'why this is not ours and harmless' },
];

const wpcli = (args, input) => execFileSync(path.join(ROOT, 'bin/wp'), args, { cwd: ROOT, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail && !ok ? ` -- ${detail}` : ''}${detail && ok ? ` (${detail})` : ''}`);
}

function cleanupUsers() {
  const ids = wpcli(['user', 'list', `--search=${PREFIX}*`, '--field=ID']).split('\n').filter(Boolean);
  for (const id of ids) wpcli(['user', 'delete', id, '--yes']);
  return ids.length;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const stale = cleanupUsers();
  if (stale) console.log(`INFO removed ${stale} leftover test user(s) from an earlier run`);

  const login = PREFIX + crypto.randomBytes(4).toString('hex');
  const password = crypto.randomBytes(18).toString('base64url') + 'aA1!';
  // The password goes through stdin (--prompt=user_pass); WP-CLI echoes it, so the output is dropped here.
  wpcli(['user', 'create', login, `${login}@example.invalid`, '--role=administrator', '--prompt=user_pass', '--porcelain'], password + '\n');

  const pageId = wpcli(['post', 'get', wpcli(['option', 'get', 'page_on_front']).trim(), '--field=ID']).trim();
  const blockJson = JSON.parse(fs.readFileSync(path.join(THEME, 'blocks/hero-editorial/block.json'), 'utf8'));
  const stamp = 'Prueba editor ' + crypto.randomBytes(3).toString('hex');

  let browser;
  const consoleErrors = [];
  try {
    browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'es-GT', timezoneId: 'America/Guatemala' });
    const page = await ctx.newPage();
    const where = { v: 'login' };
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const t = m.text();
      const ok = ALLOWED_CONSOLE.find((a) => a.match.test(t));
      if (!ok) consoleErrors.push(`[${where.v}] ${t} @ ${m.location().url}`);
    });
    page.on('pageerror', (e) => consoleErrors.push(`[${where.v}] pageerror: ${e.message}`));
    page.on('dialog', (d) => d.accept());

    // --- log in -------------------------------------------------------------------------------------------
    // Diagnosable and less fragile (flag 28): the user is confirmed first, the navigation of #wp-submit is awaited
    // (30 s, one retry) and must land on /wp-admin/ (not wp-login.php?redirect_to=...wp-admin...). On failure the URL,
    // title, #login_error text and a screenshot (out/editor/login-failure.png) are printed. The password is never printed.
    check('test administrator exists before login', wpcli(['user', 'get', login, '--field=ID']).trim() !== '');
    const attemptLogin = async () => {
      await page.goto(`${WP}/wp-login.php`, { waitUntil: 'load' });
      // Root cause of the earlier "URL never changed" timeouts (login-failure.png): the password ended up in the username
      // field, the password field stayed empty and the browser's "Please fill out this field" blocked the submit.
      // So fill, read the fields back (compared, never printed) and refill until they hold what was typed.
      for (let i = 0; i < 5; i++) {
        await page.fill('#user_login', login);
        await page.fill('#user_pass', password);
        if ((await page.inputValue('#user_login')) === login && (await page.inputValue('#user_pass')) === password) break;
        console.log(`INFO login form fields did not hold the typed values (try ${i + 1}), filling again`);
        await page.waitForTimeout(300);
      }
      await Promise.all([page.waitForNavigation({ timeout: 30000, waitUntil: 'commit' }), page.click('#wp-submit')]);
      if (!new URL(page.url()).pathname.startsWith('/wp-admin/')) throw new Error(`landed on ${page.url()}, not /wp-admin/`);
    };
    const loginDiagnostics = async (why) => {
      let err = '';
      try { err = (await page.locator('#login_error').first().innerText({ timeout: 2000 })).trim(); } catch { err = '(no #login_error)'; }
      let title = '';
      try { title = await page.title(); } catch { title = '(unavailable)'; }
      let form = '';
      try { form = await page.evaluate(() => `user_login ${document.querySelector('#user_login')?.value.length} chars, user_pass ${document.querySelector('#user_pass')?.value.length} chars, validation "${document.querySelector('#user_pass')?.validationMessage || document.querySelector('#user_login')?.validationMessage || ''}"`); } catch { form = '(unavailable)'; }
      console.log(`INFO login failure: ${why}\n  url:   ${page.url()}\n  title: ${title}\n  #login_error: ${err}\n  form:  ${form}`);
      await page.screenshot({ path: path.join(OUT, 'login-failure.png') }).catch(() => {});
    };
    let loggedIn = false;
    for (let attempt = 1; attempt <= 2 && !loggedIn; attempt++) {
      try {
        await attemptLogin();
        loggedIn = true;
      } catch (e) {
        await loginDiagnostics(`attempt ${attempt}: ${e.message}`);
        if (attempt === 1) console.log('INFO retrying the login once');
      }
    }
    check('login as the test administrator (lands on /wp-admin/)', loggedIn && new URL(page.url()).pathname.startsWith('/wp-admin/'), page.url());
    if (!loggedIn) throw new Error('login failed; see the diagnostics above');

    // --- open "Inicio" -------------------------------------------------------------------------------------
    where.v = 'editor Inicio';
    await page.goto(`${WP}/wp-admin/post.php?post=${pageId}&action=edit`);
    await page.waitForFunction(() => window.wp?.data?.select('core/block-editor')?.getBlocks().length > 0, null, { timeout: 60000 });
    await page.evaluate(() => {
      const prefs = wp.data.dispatch('core/preferences');
      prefs.set('core/edit-post', 'welcomeGuide', false);
      prefs.set('core/edit-post', 'fullscreenMode', false);
      prefs.set('core/edit-post', 'showBlockBreadcrumbs', false);
    });
    await page.waitForTimeout(500);

    // vlLabel / vlField reach the editor in the bootstrapped block type.
    const attrs = await page.evaluate(() => wp.blocks.getBlockType('villeda/hero-editorial')?.attributes);
    check('bootstrapped hero attributes carry vlLabel', attrs?.eyebrow?.vlLabel === 'Sobretítulo', JSON.stringify(attrs?.eyebrow));
    check('bootstrapped hero attributes carry vlField', attrs?.lead?.vlField === 'textarea' && attrs?.cta1Url?.vlField === 'url');

    // --- inserter: Villeda category ------------------------------------------------------------------------
    await page.evaluate(() => wp.data.dispatch('core/editor').setIsInserterOpened(true));
    await page.waitForSelector('.block-editor-inserter__menu');
    const home = Object.entries(EXPECTED_TITLES).filter(([, v]) => v.category === 'villeda' && v.inserter !== false).map(([, v]) => v.title).sort();
    const registered = await page.evaluate(() => Object.fromEntries(wp.data.select('core/blocks').getBlockTypes().filter((b) => b.name.startsWith('villeda/')).map((b) => [b.name, { title: b.title, category: b.category }])));
    const canon = (o) => JSON.stringify(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, v.title, v.category]));
    check('every villeda/* block has its expected Spanish title and category', canon(registered) === canon(EXPECTED_TITLES), JSON.stringify(registered));
    const cats = await page.evaluate(() => wp.data.select('core/blocks').getCategories().find((c) => c.slug === 'villeda')?.title);
    check('"Villeda" inserter category exists', cats === 'Villeda');
    await page.fill('.block-editor-inserter__menu input[type=search]', '');
    await page.waitForSelector('.block-editor-inserter__panel-title');
    const inPanel = (await page.locator(`xpath=//*[contains(@class,'block-editor-inserter__panel-title') and normalize-space()='Villeda']/ancestor::*[contains(@class,'block-editor-inserter__panel-header')]/following-sibling::*[1]//*[contains(@class,'block-editor-block-types-list__item-title')]`).allTextContents()).map((t) => t.trim()).sort();
    check('inserter shows exactly the expected Home blocks under "Villeda"', JSON.stringify(inPanel) === JSON.stringify(home), `${inPanel.join(' | ')} vs ${home.join(' | ')}`);
    await page.screenshot({ path: path.join(OUT, 'inserter.png') });
    await page.evaluate(() => wp.data.dispatch('core/editor').setIsInserterOpened(false));

    // --- select the hero, sidebar fields ---------------------------------------------------------------------
    const heroId = await page.evaluate(() => wp.data.select('core/block-editor').getBlocks().find((b) => b.name === 'villeda/hero-editorial')?.clientId);
    check('Inicio holds the hero block', !!heroId);
    await page.evaluate((id) => {
      wp.data.dispatch('core/block-editor').selectBlock(id);
      wp.data.dispatch('core/edit-post').openGeneralSidebar('edit-post/block');
    }, heroId);
    await page.waitForSelector('.block-editor-block-inspector');
    const labels = await page.$$eval('.block-editor-block-inspector label', (els) => els.map((e) => e.textContent.trim()));
    for (const [slug, a] of Object.entries(blockJson.attributes)) {
      check(`sidebar field "${a.vlLabel}" (${slug})`, labels.some((l) => l.startsWith(a.vlLabel)), labels.join(' | '));
    }
    check('no generic (raw attribute name) controls and no className field next to ours', !labels.some((l) => Object.keys(blockJson.attributes).includes(l) || l === 'className'), labels.join(' | '));
    const kinds = await page.evaluate(() => ({
      lead: document.querySelector('.block-editor-block-inspector textarea') !== null,
      url: document.querySelectorAll('.block-editor-block-inspector input[type=url]').length,
    }));
    check('lead is a textarea, the two button links are type=url inputs', kinds.lead && kinds.url === 2, JSON.stringify(kinds));
    // the preview is the server render
    await page.waitForFunction(() => document.querySelector('iframe[name="editor-canvas"]')?.contentDocument?.querySelector('[data-vl-block="hero-editorial"]'), null, { timeout: 30000 });
    check('editor preview is the server-rendered hero', true, 'data-vl-block in the canvas');
    // Flag 29: the preview re-renders on every edit, so entrance/reveal animations must not run in the editor canvas
    // (the title lines were caught mid-animation). Ambient motion (watch hands, halo, orbit) may keep running.
    const motion = await page.evaluate(() => {
      const doc = document.querySelector('iframe[name="editor-canvas"]').contentDocument;
      const sel = '[data-vl-block] .vl-split > span, [data-vl-block] .vl-fade-in, [data-vl-block] .vl-reveal, [data-vl-block] .vl-stagger > *, [data-vl-block] .vl-hero__watch';
      const els = [...doc.querySelectorAll(sel)], win = doc.defaultView;
      const moving = els.filter((e) => e.getAnimations().length > 0 || win.getComputedStyle(e).animationName !== 'none');
      return { n: els.length, moving: moving.map((e) => (e.className.baseVal ?? e.className) || e.tagName).slice(0, 6) };
    });
    check('no entrance animation runs in the editor canvas', motion.n > 0 && motion.moving.length === 0, `${motion.n} elements, ${motion.moving.length ? 'animated: ' + motion.moving.join(', ') : 'none animated'}`);
    await page.screenshot({ path: path.join(OUT, 'sidebar-hero.png') });

    // --- change the eyebrow, save, front end ---------------------------------------------------------------------
    await page.getByLabel(blockJson.attributes.eyebrow.vlLabel, { exact: true }).fill(stamp);
    await page.evaluate(() => wp.data.dispatch('core/editor').savePost());
    await page.waitForFunction(() => !wp.data.select('core/editor').isSavingPost() && !wp.data.select('core/editor').isEditedPostDirty(), null, { timeout: 30000 });
    await page.screenshot({ path: path.join(OUT, 'sidebar-hero-edited.png') });
    const front = await (await ctx.request.get(`${WP}/`)).text();
    check('front end shows the new eyebrow', front.includes(stamp));

    // --- generators: image + array of objects (temporary, test-only block type) ---------------------------------------
    where.v = 'generator test block';
    await ctx.route(/block-renderer(\/|%2F)villeda-test/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rendered: '<p data-test="stub">stub</p>' }) }));
    const hasApi = await page.evaluate(() => typeof window.villedaBlockFields?.register === 'function');
    check('window.villedaBlockFields.register exists', hasApi);
    if (hasApi) {
      await page.evaluate(() => {
        window.villedaBlockFields.register('villeda-test/fields', {
          title: 'Prueba de campos',
          attributes: {
            heading: { type: 'string', default: 'Hola', vlLabel: 'Encabezado' },
            body: { type: 'string', default: '', vlLabel: 'Cuerpo', vlField: 'textarea' },
            link: { type: 'string', default: '/x/', vlLabel: 'Enlace', vlField: 'url' },
            photo: { type: 'object', default: { id: 0, url: '', alt: '' }, vlLabel: 'Foto', vlField: 'image' },
            cards: {
              type: 'array', default: [{ name: 'Uno', href: '/uno/' }, { name: 'Dos', href: '/dos/' }], vlLabel: 'Tarjetas',
              vlItemLabel: 'Tarjeta',
              vlFields: {
                name: { type: 'string', vlLabel: 'Nombre' },
                href: { type: 'string', vlLabel: 'Destino', vlField: 'url' },
                pic: { type: 'object', vlLabel: 'Imagen de tarjeta', vlField: 'image' },
              },
            },
          },
        });
        const b = wp.blocks.createBlock('villeda-test/fields');
        window.__vlTestBlockId = b.clientId;
        wp.data.dispatch('core/block-editor').insertBlocks(b, undefined, undefined, true);
        wp.data.dispatch('core/block-editor').selectBlock(b.clientId);
        wp.data.dispatch('core/edit-post').openGeneralSidebar('edit-post/block');
      });
      const S = '.block-editor-block-inspector';
      await page.waitForSelector(`${S} input[type=url]`);
      const attr = (n) => page.evaluate((name) => wp.data.select('core/block-editor').getBlockAttributes(window.__vlTestBlockId)[name], n);
      check('string -> text input, textarea -> textarea, url -> type=url input',
        (await page.locator(`${S} input[type=text]`).count()) >= 1 && (await page.locator(`${S} textarea`).count()) === 1 && (await page.locator(`${S} input[type=url]`).count()) >= 1);
      await page.getByLabel('Encabezado', { exact: true }).fill('Cambiado');
      check('text field writes the attribute', (await attr('heading')) === 'Cambiado');

      // image: pick the first library item in the real media modal
      await page.locator(`${S} button`, { hasText: 'Seleccionar imagen' }).first().click();
      await page.locator('.media-modal #menu-item-browse').click();
      await page.waitForSelector('.media-modal .attachment', { timeout: 15000 });
      await page.locator('.media-modal .attachment').first().click();
      await page.locator('.media-modal .media-button-select').click();
      await page.waitForFunction(() => !document.querySelector('.media-modal:not([style*="display: none"])') || true);
      await page.waitForTimeout(300);
      const photo = await attr('photo');
      check('image field stores id + url + alt from the media library', photo?.id > 0 && /^https?:\/\//.test(photo.url) && typeof photo.alt === 'string', JSON.stringify(photo));
      await page.getByLabel('Foto, texto alternativo', { exact: true }).fill('Alt de prueba');
      check('image alt field writes the alt', (await attr('photo'))?.alt === 'Alt de prueba');
      await page.screenshot({ path: path.join(OUT, 'sidebar-generators-image.png') });
      await page.locator(`${S} button`, { hasText: 'Quitar imagen' }).first().click();
      const cleared = await attr('photo');
      check('image field "Quitar imagen" clears it', !cleared?.id && !cleared?.url);

      // array: two default items; add, move, remove
      const names = async () => (await attr('cards')).map((c) => c.name);
      check('array field renders the two default items', JSON.stringify(await names()) === '["Uno","Dos"]');
      await page.locator(`${S} button`, { hasText: 'Añadir Tarjeta' }).click();
      check('array "Añadir" appends an empty item', (await names()).length === 3);
      await page.getByLabel('Nombre', { exact: true }).last().fill('Tres');
      check('sub-field writes inside the item', JSON.stringify(await names()) === '["Uno","Dos","Tres"]', JSON.stringify(await names()));
      await page.locator(`${S} button[aria-label="Subir Tarjeta 3"]`).click();
      check('move up swaps with the previous item', JSON.stringify(await names()) === '["Uno","Tres","Dos"]', JSON.stringify(await names()));
      await page.locator(`${S} button[aria-label="Bajar Tarjeta 1"]`).click();
      check('move down swaps with the next item', JSON.stringify(await names()) === '["Tres","Uno","Dos"]', JSON.stringify(await names()));
      check('first item cannot move up, last cannot move down',
        (await page.locator(`${S} button[aria-label="Subir Tarjeta 1"]`).isDisabled()) && (await page.locator(`${S} button[aria-label="Bajar Tarjeta 3"]`).isDisabled()));
      await page.locator(`${S} button[aria-label="Quitar Tarjeta 1"]`).click();
      check('remove drops the item', JSON.stringify(await names()) === '["Uno","Dos"]', JSON.stringify(await names()));
      while (await page.locator(`${S} .vl-field__item button[aria-expanded=false]`).count()) await page.locator(`${S} .vl-field__item button[aria-expanded=false]`).first().click();
      check('sub-fields: url -> type=url, image -> picker inside the item',
        (await page.locator(`${S} input[type=url]`).count()) >= 3 && (await page.locator(`${S} button`, { hasText: 'Seleccionar imagen' }).count()) >= 3);
      await page.screenshot({ path: path.join(OUT, 'sidebar-generators-array.png') });

      // clean up the in-page block (never saved)
      await page.evaluate(() => {
        wp.data.dispatch('core/block-editor').removeBlock(window.__vlTestBlockId);
        wp.blocks.unregisterBlockType('villeda-test/fields');
      });
      const left = await page.evaluate(() => wp.data.select('core/block-editor').getBlocks().map((b) => b.name));
      check('test block removed again, only villeda/* content left', left.every((n) => n.startsWith('villeda/')), left.join(','));
    }

    // --- Site Editor: header + footer parts and the front-page template -----------------------------------------
    const theme = wpcli(['option', 'get', 'stylesheet']).trim();
    for (const [label, q, block] of [
      ['header part', `postType=wp_template_part&postId=${theme}%2F%2Fheader`, 'villeda/header'],
      ['footer part', `postType=wp_template_part&postId=${theme}%2F%2Ffooter`, 'villeda/footer'],
      ['front-page template', `postType=wp_template&postId=${theme}%2F%2Ffront-page`, 'villeda/header'],
      ['archive-product template', `postType=wp_template&postId=${theme}%2F%2Farchive-product`, 'villeda/catalogo'],
      ['order-confirmation template', `postType=wp_template&postId=${theme}%2F%2Forder-confirmation`, 'villeda/checkout'],
      ['page-agendar-cita template', `postType=wp_template&postId=${theme}%2F%2Fpage-agendar-cita`, 'villeda/agendar-cita'],
      ['page-boda-y-compromiso template', `postType=wp_template&postId=${theme}%2F%2Fpage-boda-y-compromiso`, 'villeda/boda-y-compromiso'],
      ['page-cart template', `postType=wp_template&postId=${theme}%2F%2Fpage-cart`, 'villeda/carrito'],
      ['page-checkout template', `postType=wp_template&postId=${theme}%2F%2Fpage-checkout`, 'villeda/checkout'],
      ['page-joyeria template', `postType=wp_template&postId=${theme}%2F%2Fpage-joyeria`, 'villeda/joyeria'],
      ['page-mi-cuenta template', `postType=wp_template&postId=${theme}%2F%2Fpage-mi-cuenta`, 'villeda/mi-cuenta'],
      ['page-nuestra-historia template', `postType=wp_template&postId=${theme}%2F%2Fpage-nuestra-historia`, 'villeda/historia'],
      ['page-portal template', `postType=wp_template&postId=${theme}%2F%2Fpage-portal`, 'villeda/portal'],
      ['page-preguntas-frecuentes template', `postType=wp_template&postId=${theme}%2F%2Fpage-preguntas-frecuentes`, 'villeda/faq'],
      ['page-regalos template', `postType=wp_template&postId=${theme}%2F%2Fpage-regalos`, 'villeda/regalos'],
      ['page-servicios template', `postType=wp_template&postId=${theme}%2F%2Fpage-servicios`, 'villeda/servicios'],
      ['404 template', `postType=wp_template&postId=${theme}%2F%2F404`, 'villeda/estado-404'],
      ['page-tiendas template', `postType=wp_template&postId=${theme}%2F%2Fpage-tiendas`, 'villeda/tiendas'],
      ['single-product template', `postType=wp_template&postId=${theme}%2F%2Fsingle-product`, 'villeda/ficha-producto'],
    ]) {
      where.v = `site editor ${label}`;
      await page.goto(`${WP}/wp-admin/site-editor.php?${q}&canvas=edit`);
      await page.waitForFunction(() => window.wp?.data?.select('core/block-editor')?.getBlocks().length > 0, null, { timeout: 60000 });
      await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-site', 'welcomeGuide', false));
      const info = await page.evaluate(() => {
        const all = [];
        const walk = (bs) => bs.forEach((b) => { all.push(b); walk(b.innerBlocks); });
        walk(wp.data.select('core/block-editor').getBlocks());
        return { names: all.map((b) => b.name), invalid: all.filter((b) => !b.isValid).map((b) => b.name) };
      });
      const frame = page.frameLocator('iframe[name="editor-canvas"]');
      const slug = block.split('/')[1];
      await frame.locator(`[data-vl-block^="${slug}"], .vl-editor-empty[data-vl-preview="${slug}"]`).first().waitFor({ timeout: 30000 }).catch(() => {});
      // Blocks that need a cart, a product or a signed-in client show the editor placeholder instead (block-fields.js).
      const rendered = await frame.locator(`[data-vl-block^="${slug}"], .vl-editor-empty[data-vl-preview="${slug}"]`).count();
      const warnings = await page.evaluate(() => [...document.querySelectorAll('.block-editor-warning')].map((e) => e.textContent.trim()).concat(
        [...(document.querySelector('iframe[name="editor-canvas"]')?.contentDocument?.querySelectorAll('.block-editor-warning') || [])].map((e) => e.textContent.trim())));
      const badText = await page.evaluate(() => /contiene contenido inesperado|no es compatible|unexpected or invalid|doesn.t include support/i.test(
        document.body.innerText + (document.querySelector('iframe[name="editor-canvas"]')?.contentDocument?.body.innerText || '')));
      check(`Site Editor ${label}: ${block} present, valid, no missing block, no block error`,
        info.names.includes(block) && !info.names.includes('core/missing') && info.invalid.length === 0 && warnings.length === 0 && !badText && rendered > 0,
        JSON.stringify({ names: info.names, invalid: info.invalid, warnings, rendered }));
      await page.screenshot({ path: path.join(OUT, `site-editor-${label.replace(/ /g, '-')}.png`) });
    }

    // --- Step 7 (C13): the assistant's copy is editable. The dock block (in every public template) has a Spanish-labelled
    // field for the greeting, the questions, the options and the WhatsApp message templates; a change reaches the block's attributes.
    where.v = 'site editor assistant fields';
    const dockJson = JSON.parse(fs.readFileSync(path.join(THEME, 'blocks/dock-movil/block.json'), 'utf8'));
    const dockLabelled = Object.entries(dockJson.attributes).filter(([, a]) => a.vlLabel);
    await page.goto(`${WP}/wp-admin/site-editor.php?postType=wp_template&postId=${theme}%2F%2Ffront-page&canvas=edit`);
    await page.waitForFunction(() => window.wp?.data?.select('core/block-editor')?.getBlocks().length > 0, null, { timeout: 60000 });
    await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-site', 'welcomeGuide', false));
    const dockId = await page.evaluate(() => { const find = (bs) => { for (const b of bs) { if (b.name === 'villeda/dock-movil') return b.clientId; const r = find(b.innerBlocks); if (r) return r; } return null; }; return find(wp.data.select('core/block-editor').getBlocks()); });
    check('front-page template holds the dock block (the assistant)', !!dockId);
    await page.evaluate((id) => { wp.data.dispatch('core/block-editor').selectBlock(id); wp.data.dispatch('core/interface').enableComplementaryArea('core/edit-site', 'edit-site/block-inspector'); }, dockId);
    await page.waitForSelector('.block-editor-block-inspector');
    await page.getByLabel(dockJson.attributes.greeting.vlLabel, { exact: true }).waitFor({ timeout: 30000 }); // the fields render after the panel
    const dockLabels = await page.$$eval('.block-editor-block-inspector label', (els) => els.map((e) => e.textContent.trim()));
    const missingDock = dockLabelled.filter(([, a]) => !dockLabels.some((l) => l.startsWith(a.vlLabel))).map(([k]) => k);
    check(`assistant: all ${dockLabelled.length} copy fields appear in the sidebar with their Spanish labels`, dockLabelled.length >= 100 && missingDock.length === 0, `missing ${missingDock.join(', ')}`);
    const must = ['greeting', 'optWatch', 'optJewelry', 'optWedding', 'optStores', 'optBook', 'optAdvisor', 'qGender', 'qBrand', 'qPrice', 'jIntro', 'jMetalQ', 'jBudgetQ', 'wIntro', 'wWhenQ', 'waTry', 'waJewelry', 'waWedding', 'waAdvisor', 'typedSorry'];
    check('assistant: greeting, questions, options and message templates are among the fields', must.every((k) => dockJson.attributes[k]?.vlLabel), must.filter((k) => !dockJson.attributes[k]?.vlLabel).join(','));
    const greetingLabel = dockJson.attributes.greeting.vlLabel;
    await page.getByLabel(greetingLabel, { exact: true }).fill(`${stamp} saludo`);
    const got = await page.evaluate((id) => wp.data.select('core/block-editor').getBlockAttributes(id).greeting, dockId);
    check('assistant: editing the greeting in the sidebar changes the block attribute', got === `${stamp} saludo`, got);
    await page.evaluate((id) => wp.data.dispatch('core/block-editor').updateBlockAttributes(id, { greeting: undefined }), dockId);

    check('no console errors or page errors in the editors', consoleErrors.length === 0, consoleErrors.join('\n      '));
  } finally {
    if (browser) await browser.close().catch(() => {});
    try {
      wpcli(['eval-file', 'bin/setup/front-page.php']);
      const content = wpcli(['post', 'get', pageId, '--field=post_content']).replace(/\n$/, '');
      const expected = wpcli(['eval', 'echo implode( "\\n\\n", include "bin/setup/home-blocks.php" );']);
      check('"Inicio" content equals bin/setup/home-blocks.php after the test', content === expected.replace(/\n$/, ''));
    } catch (e) {
      check('"Inicio" restored', false, String(e.message).split('\n')[0]);
    }
    const left = cleanupUsers();
    check('test user deleted', left >= 1 && wpcli(['user', 'list', `--search=${PREFIX}*`, '--field=ID']).trim() === '');
  }
}

try {
  await main();
} catch (e) {
  check('editor test ran to the end', false, e.stack || String(e));
}
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `FAIL editor: ${failed.length} of ${results.length} assertions failed` : `PASS editor: ${results.length} assertions`);
process.exit(failed.length ? 1 : 0);
