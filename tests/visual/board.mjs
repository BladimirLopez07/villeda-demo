#!/usr/bin/env node
// Builds a self-contained static reference page from a design board (design/<Board>.dc.html).
//
//   node board.mjs                 → Header, Footer, Main
//   node board.mjs Header Main     → only those boards
//
// Output: tests/visual/out/ref/<board>.html (lowercase name). No network:
// - the board's stylesheets (/_blob/<id> in <head> and <helmet>) and images map to local files via
//   assets/img/MANIFEST.tsv (absolute file:// URLs, the same bytes WordPress serves);
// - the Google Fonts <link>/preconnect is dropped and replaced by the theme's @font-face rules
//   (theme.json fontFace, same descriptors WordPress prints), with the theme's woff2 files inlined as
//   data: URIs (Chromium blocks file:// fonts from a file:// page);
// - the board's DCLogic class runs in a Node vm against a stub, with the clock fixed at
//   2026-11-24 15:00 America/Guatemala; its renderVals() expands <sc-for>, <sc-if> and {{holes}}.
// Exits 1 if any prototype leftover ({{, <sc-, <dc-, /_blob/, Google Fonts) remains.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../..');
export const THEME = path.join(ROOT, 'app/public/wp-content/themes/villeda');
export const OUT_REF = path.join(HERE, 'out/ref');
export const DEFAULT_BOARDS = ['Header', 'Footer', 'Main'];
// 2026-11-24 15:00 in America/Guatemala (UTC-6, no DST).
export const FIXED_TIME = Date.parse('2026-11-24T15:00:00-06:00');

const LEFTOVERS = [/\{\{/, /<sc-/i, /<dc-/i, /\/_blob\//, /fonts\.(googleapis|gstatic)\.com/];

function readManifest() {
  const map = new Map();
  const lines = fs.readFileSync(path.join(ROOT, 'assets/img/MANIFEST.tsv'), 'utf8').split('\n').slice(1);
  for (const line of lines) {
    const [id, file] = line.split('\t');
    if (id && file) map.set(id.trim(), path.join(ROOT, file.trim()));
  }
  return map;
}

function fontFaceCss() {
  const theme = JSON.parse(fs.readFileSync(path.join(THEME, 'theme.json'), 'utf8'));
  const rules = [];
  for (const fam of theme.settings?.typography?.fontFamilies ?? []) {
    for (const face of fam.fontFace ?? []) {
      const srcs = (Array.isArray(face.src) ? face.src : [face.src]).map((s) => {
        const file = path.join(THEME, s.replace(/^file:\.\//, ''));
        const b64 = fs.readFileSync(file).toString('base64');
        return `url(data:font/woff2;base64,${b64}) format('woff2')`;
      });
      const fname = /[\s"]/.test(face.fontFamily) ? `"${face.fontFamily}"` : face.fontFamily;
      rules.push(`@font-face{font-family:${fname};font-style:${face.fontStyle || 'normal'};font-weight:${face.fontWeight || '400'};font-display:${face.fontDisplay || 'fallback'};src:${srcs.join(',')};}`);
    }
  }
  return rules.join('\n');
}

const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Resolves a hole expression: a dotted path in scope, or a JSON-ish literal (true/false/null/number/'str').
function resolve(expr, scope) {
  const e = expr.trim();
  if (e === 'true') return true;
  if (e === 'false') return false;
  if (e === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(e)) return Number(e);
  if (/^'[^']*'$|^"[^"]*"$/.test(e)) return e.slice(1, -1);
  if (!/^[A-Za-z_$][\w$]*(\.[\w$]+)*$/.test(e)) throw new Error(`unsupported hole expression {{${expr}}}`);
  let v = scope;
  for (const k of e.split('.')) {
    if (v == null || !(k in Object(v))) throw new Error(`hole {{${e}}} is not defined by renderVals()`);
    v = v[k];
  }
  return v;
}

// Replaces holes in plain markup (no <sc-*> blocks inside).
function substitute(str, scope) {
  // Event attributes bound to holes: prototype behaviour, dropped.
  str = str.replace(/\s+on[a-z]+\s*=\s*"\{\{[^}]*\}\}"/gi, '');
  // Attributes whose whole value is one hole.
  str = str.replace(/(\s+)([a-zA-Z_:][-\w:.]*)\s*=\s*"\{\{([^}]*)\}\}"/g, (m, sp, name, expr) => {
    const v = resolve(expr, scope);
    if (typeof v === 'function' || v === undefined || v === null) return '';
    return `${sp}${name}="${escHtml(v)}"`;
  });
  // Holes inside text or partial attribute values.
  return str.replace(/\{\{([^}]*)\}\}/g, (m, expr) => {
    const v = resolve(expr, scope);
    if (typeof v === 'function') throw new Error(`hole {{${expr}}} is a function used as text`);
    return v == null ? '' : escHtml(v);
  });
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i'));
  return m ? m[1] : null;
}

// Expands <sc-for>/<sc-if> (nested, recursive) and holes.
function expand(str, scope) {
  let out = '';
  const open = /<sc-(for|if)\b[^>]*>/i;
  for (;;) {
    const m = str.match(open);
    if (!m) return out + substitute(str, scope);
    out += substitute(str.slice(0, m.index), scope);
    const kind = m[1].toLowerCase();
    const tagRe = new RegExp(`<(/?)sc-${kind}\\b[^>]*>`, 'gi');
    tagRe.lastIndex = m.index + m[0].length;
    let depth = 1, t, end = -1, closeLen = 0;
    while ((t = tagRe.exec(str))) {
      depth += t[1] ? -1 : 1;
      if (depth === 0) { end = t.index; closeLen = t[0].length; break; }
    }
    if (end < 0) throw new Error(`unclosed <sc-${kind}>`);
    const inner = str.slice(m.index + m[0].length, end);
    const listOrVal = attr(m[0], kind === 'for' ? 'list' : 'value');
    const hole = listOrVal && listOrVal.match(/^\{\{([^}]*)\}\}$/);
    if (!hole) throw new Error(`<sc-${kind}> without a {{hole}}: ${m[0]}`);
    const v = resolve(hole[1], scope);
    if (kind === 'for') {
      if (!Array.isArray(v)) throw new Error(`<sc-for list="{{${hole[1]}}}"> is not an array`);
      const as = attr(m[0], 'as');
      if (!as) throw new Error(`<sc-for> without as=: ${m[0]}`);
      for (const item of v) out += expand(inner, { ...scope, [as]: item });
    } else if (v) {
      out += expand(inner, scope);
    }
    str = str.slice(end + closeLen);
  }
}

function runLogic(source, props) {
  class FixedDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(FIXED_TIME); }
    static now() { return FIXED_TIME; }
  }
  const noop = () => {};
  const sandbox = {
    Date: FixedDate,
    console,
    window: { addEventListener: noop, removeEventListener: noop, scrollY: 0 },
    document: { documentElement: { scrollTop: 0 }, addEventListener: noop, removeEventListener: noop },
  };
  vm.createContext(sandbox);
  vm.runInContext(`class DCLogic { constructor(p){ this.props = p || {}; this.state = {}; } setState(s){ Object.assign(this.state, s); } }`, sandbox);
  const Component = vm.runInContext(`${source}\n;Component`, sandbox, { timeout: 2000 });
  return new Component(props).renderVals();
}

export function buildBoard(name, { manifest = readManifest(), fonts = fontFaceCss() } = {}) {
  // A board name (design/<name>.dc.html) or a path to a .dc.html file.
  const file = name.endsWith('.dc.html') ? path.resolve(name) : path.join(ROOT, 'design', `${name}.dc.html`);
  name = path.basename(file, '.dc.html');
  const src = fs.readFileSync(file, 'utf8');
  const head = src.slice(0, src.indexOf('</head>'));
  const xdc = src.match(/<x-dc>([\s\S]*?)<\/x-dc>/);
  if (!xdc) throw new Error(`${name}: no <x-dc> markup`);
  let body = xdc[1];
  const helmetM = body.match(/<helmet>([\s\S]*?)<\/helmet>/);
  const helmet = helmetM ? helmetM[1] : '';
  body = body.replace(/<helmet>[\s\S]*?<\/helmet>/, '');
  // Later boards pull the header/footer in with <dc-import name="Header|Footer" …>. Those parts are compared on their own
  // boards (--page parts), so a page reference drops the imports and keeps only the page's own blocks.
  body = body.replace(/<dc-import\b[^>]*>\s*<\/dc-import>/g, '');

  // Head stylesheets first (board order), then the helmet (minus Google Fonts), as in the prototype.
  const headLinks = (head.match(/<link\b[^>]*rel="stylesheet"[^>]*>/gi) || []);
  const helmetKept = helmet
    .replace(/<link\b[^>]*(fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>\s*/gi, '')
    .trim();

  const scriptM = src.match(/<script type="text\/x-dc" data-dc-script([^>]*)>([\s\S]*?)<\/script>/);
  let vals = {};
  if (scriptM) {
    const propsAttr = scriptM[1].match(/data-props='([^']*)'/);
    const props = {};
    if (propsAttr) {
      for (const [k, d] of Object.entries(JSON.parse(propsAttr[1]))) {
        if (!k.startsWith('$') && d && 'default' in d) props[k] = d.default;
      }
    }
    vals = runLogic(scriptM[2], props);
  }
  body = expand(body, vals);

  const lang = (src.match(/<html[^>]*\slang="([^"]*)"/) || [])[1] || 'es-GT';
  const title = (head.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || name;
  let html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} (reference)</title>
<!-- Built by tests/visual/board.mjs from design/${name}.dc.html. Do not edit. -->
<style id="ref-fonts">
${fonts}
</style>
${headLinks.join('\n')}
${helmetKept}
</head>
<body>
${body.trim()}
</body>
</html>
`;
  const unknown = [];
  html = html.replace(/\/_blob\/([0-9a-f]+)/g, (m, id) => {
    const f = manifest.get(id);
    if (!f) { unknown.push(id); return m; }
    return pathToFileURL(f).href;
  });
  const left = LEFTOVERS.filter((re) => re.test(html)).map((re) => {
    const i = html.search(re);
    return `${re} near: ${html.slice(Math.max(0, i - 60), i + 60).replace(/\s+/g, ' ')}`;
  });
  if (unknown.length) left.push(`unknown blob ids: ${unknown.join(', ')}`);
  if (left.length) throw new Error(`${name}: prototype leftovers:\n  ${left.join('\n  ')}`);

  fs.mkdirSync(OUT_REF, { recursive: true });
  const out = path.join(OUT_REF, `${name.toLowerCase()}.html`);
  fs.writeFileSync(out, html);
  return out;
}

export function buildBoards(names = DEFAULT_BOARDS) {
  const manifest = readManifest();
  const fonts = fontFaceCss();
  return Object.fromEntries(names.map((n) => [n, buildBoard(n, { manifest, fonts })]));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_BOARDS;
  let failed = 0;
  const manifest = readManifest();
  const fonts = fontFaceCss();
  for (const n of names) {
    try {
      const out = buildBoard(n, { manifest, fonts });
      console.log(`OK   ${n} → ${path.relative(ROOT, out)} (0 prototype leftovers)`);
    } catch (e) {
      failed = 1;
      console.error(`FAIL ${n}: ${e.message}`);
    }
  }
  process.exit(failed);
}
