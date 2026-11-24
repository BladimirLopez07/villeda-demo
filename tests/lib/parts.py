#!/usr/bin/env python3
"""Check 05 helper: header/footer template parts in a rendered page.

Usage: python3 -I tests/lib/parts.py <base-url> <active-slug|-> <year> [static|overlay] < page.html
Prints one "FAIL: ..." line per problem; exit 1 if any.
"""
import re
import sys
import urllib.request
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

BASE, ACTIVE, YEAR = sys.argv[1], sys.argv[2], sys.argv[3]
VARIANT = sys.argv[4] if len(sys.argv) > 4 else "static"  # header variant: static (template part) or overlay (`/`)
ACTIVE = "" if ACTIVE == "-" else ACTIVE
HOST = urlparse(BASE).netloc
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}

fails = []


def fail(msg):
    fails.append(msg)


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.children, self.text = [], []
        if parent:
            parent.children.append(self)

    @property
    def classes(self):
        return (self.attrs.get("class") or "").split()

    def ancestors(self):
        n = self.parent
        while n:
            yield n
            n = n.parent

    def iter(self):
        for c in self.children:
            yield c
            yield from c.iter()

    def all_text(self):
        out = list(self.text)
        for c in self.children:
            out.append(c.all_text())
        return " ".join(" ".join(out).split())

    def find_all(self, tag=None, cls=None, **attrs):
        for n in self.iter():
            if tag and n.tag != tag:
                continue
            if cls and cls not in n.classes:
                continue
            if any(n.attrs.get(k.replace("_", "-")) != v for k, v in attrs.items()):
                continue
            yield n

    def find(self, *a, **kw):
        return next(self.find_all(*a, **kw), None)


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#root", [], None)
        self.cur = self.root
        self.order = []  # every element in document order

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.cur)
        self.order.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.order.append(Node(tag, attrs, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.text.append(data)


html = sys.stdin.read()
t = Tree()
t.feed(html)
doc = t.root


def path_of(href):
    u = urlparse(urljoin(BASE + "/", href or ""))
    return u.netloc, u.path + (("?" + u.query) if u.query else "")


def expect_href(node, want, what):
    if node is None:
        fail(f"{what}: element missing")
        return
    host, p = path_of(node.attrs.get("href"))
    if host != HOST or p != want:
        fail(f"{what}: href '{node.attrs.get('href')}' != {BASE}{want}")


def status(url):
    try:
        with urllib.request.urlopen(urljoin(BASE + "/", url), timeout=10) as r:
            return r.status
    except Exception as e:  # noqa: BLE001
        return getattr(e, "code", str(e))


# --- counts -----------------------------------------------------------------
headers = list(doc.find_all(data_vl_block="header"))
footers = list(doc.find_all(data_vl_block="footer"))
megas = list(doc.find_all(data_vl_block="mega-menu"))
if len(headers) != 1:
    fail(f'{len(headers)} data-vl-block="header" (want 1)')
if len(footers) != 1:
    fail(f'{len(footers)} data-vl-block="footer" (want 1)')
if len(megas) != 2:
    fail(f'{len(megas)} data-vl-block="mega-menu" (want 2)')
if not headers or not footers:
    print("\n".join("FAIL: " + f for f in fails))
    sys.exit(1)
header, footer = headers[0], footers[0]
if header.tag != "header" or "vl-header" not in header.classes or "vl-on-dark" not in header.classes:
    fail(f"header root is <{header.tag} class='{header.attrs.get('class')}'>, want <header class='vl-header … vl-on-dark'>")
if footer.tag != "footer" or "vl-footer" not in footer.classes:
    fail(f"footer root is <{footer.tag} class='{footer.attrs.get('class')}'>, want <footer class='vl-footer …'>")

if (VARIANT == "static") != ("vl-header--static" in header.classes):
    fail(f"header classes '{header.attrs.get('class')}': want the {VARIANT} variant ({'with' if VARIANT == 'static' else 'without'} vl-header--static)")

# --- .vl-site wraps both --------------------------------------------------------
sites = [n for n in t.order if "vl-site" in n.classes]
if len(sites) != 1:
    fail(f"{len(sites)} elements with class vl-site (want 1)")
for el, name in ((header, "header"), (footer, "footer")):
    if not any("vl-site" in a.classes for a in el.ancestors()):
        fail(f"{name} is not inside the .vl-site element")
mains = [n for n in t.order if n.tag == "main"]
if len(mains) != 1 or mains[0].attrs.get("id") != "contenido":
    fail(f"want exactly one <main id=\"contenido\">, got {[m.attrs.get('id') for m in mains]}")
elif sites and sites[0] not in list(mains[0].ancestors()):
    fail("<main> is not inside .vl-site")

# --- skip link -------------------------------------------------------------------
focusable = [n for n in t.order if (n.tag == "a" and n.attrs.get("href")) or n.tag in ("button", "input", "summary")]
first = focusable[0] if focusable else None
if not first or first.attrs.get("href") != "#contenido" or first.all_text() != "Saltar al contenido":
    fail("first focusable element is not <a href=\"#contenido\">Saltar al contenido</a>")
skips = [n for n in t.order if n.tag == "a" and n.attrs.get("href") == "#contenido"]
if len(skips) != 1:
    fail(f'{len(skips)} <a href="#contenido"> links (want exactly 1, the design skip link)')
if doc.find(id="wp-skip-link"):
    fail("WordPress' own skip link (#wp-skip-link) is still printed (duplicate skip link)")
# Legacy core fallback (the_block_template_skip_link on wp_footer) injects a second link with JS at runtime.
if re.search(r"id=['\"]skip-link-styles['\"]", html):
    fail('WordPress legacy skip-link styles (<style id="skip-link-styles">) are printed')
if "skip-link screen-reader-text" in html:
    fail("output contains WordPress' 'skip-link screen-reader-text' link markup")
for s in (n for n in t.order if n.tag == "script"):
    if re.search(r"skipLink|skip-link", " ".join(s.text)):
        fail(f"a <script{(' id=' + s.attrs['id']) if s.attrs.get('id') else ''}> references skipLink/skip-link (runtime-injected WP skip link)")

# --- nav -------------------------------------------------------------------------
nav = header.find("nav", aria_label="Principal")
want_nav = [("Relojes", "/relojes/", "relojes"), ("Joyería", "/joyeria/", "joyeria"), ("Boda", "/boda-y-compromiso/", "boda"),
            ("Tiendas", "/tiendas/", "tiendas"), ("Historia", "/nuestra-historia/", "historia")]
if nav is None:
    fail('no <nav aria-label="Principal"> in header')
else:
    links = list(nav.find_all("a", cls="vl-header__navlink"))
    got = [(a.all_text(), path_of(a.attrs.get("href"))) for a in links]
    want = [(lbl, (HOST, p)) for lbl, p, _ in want_nav]
    if got != want:
        fail(f"main nav links {got} != {want}")
    for a, (lbl, _, slug) in zip(links, want_nav):
        cur = a.attrs.get("aria-current")
        if slug == ACTIVE and cur != "page":
            fail(f"{lbl}: aria-current is {cur!r}, want 'page'")
        if slug != ACTIVE and "aria-current" in a.attrs:
            fail(f"{lbl}: has aria-current={cur!r}, want no attribute")
if 'aria-current="false"' in html:
    fail('output contains aria-current="false"')

# --- mega menus -------------------------------------------------------------------
want_titles = [["Marcas", "Categorías", "Por precio"], ["Por material", "Por pieza", "Regalos"]]
want_feature_img = [("watch-gold-dark-bg.svg", "Reloj automático de caja dorada sobre fondo oscuro"),
                    ("chain-ring-gold-set.svg", "Cadena de oro con anillo de diamante")]
megas_all = list(header.find_all(cls="vl-mega"))
if len(megas_all) != 2:
    fail(f"{len(megas_all)} .vl-mega panels in header (want 2)")
for i, m in enumerate(megas_all[:2]):
    titles = [p.all_text() for p in m.find_all("p", cls="vl-mega__title")]
    if titles != want_titles[i]:
        fail(f"mega {i + 1} titles {titles} != {want_titles[i]}")
    img = m.find("img")
    f, alt = want_feature_img[i]
    if not img or not (img.attrs.get("src") or "").split("?")[0].endswith("/assets/img/" + f) or img.attrs.get("alt") != alt:
        fail(f"mega {i + 1} feature img: want theme assets/img/{f} alt='{alt}'")
    elif status(img.attrs["src"]) != 200:
        fail(f"mega {i + 1} feature img {img.attrs['src']} not 200")
brands = [a.all_text() for a in header.find_all("a") if a.parent and "vl-mega__brands" in a.parent.classes]
want_brands = ["Raymond Weil", "Longines", "Tissot", "Movado", "Skagen", "Ferragamo", "Versace", "Fossil", "Guess", "Ver todas"]
if brands != want_brands:
    fail(f"mega brands {brands} != {want_brands}")
brand_links = {a.all_text(): a for a in header.find_all("a") if a.parent and "vl-mega__brands" in a.parent.classes}
expect_href(brand_links.get("Raymond Weil"), "/marca/raymond-weil/", "brand Raymond Weil")
expect_href(brand_links.get("Ver todas"), "/relojes/", "brand Ver todas")

# --- logo, tools, CTA, burger ---------------------------------------------------------
logo_a = header.find("a", cls="vl-header__logo")
expect_href(logo_a, "/", "logo link")
logo = logo_a.find("img") if logo_a else None
if not logo or logo.attrs.get("alt") != "Villeda Joyerías":
    fail('header logo <img alt="Villeda Joyerías"> missing')
else:
    if logo.attrs.get("width") != "146" or logo.attrs.get("height") != "46":
        fail("header logo width/height != 146/46")
    if not (logo.attrs.get("src") or "").split("?")[0].endswith("/assets/img/logo-ivory.png"):
        fail(f"header logo src {logo.attrs.get('src')} is not the theme's logo-ivory.png")
    elif status(logo.attrs["src"]) != 200:
        fail(f"header logo {logo.attrs['src']} not 200")

tools = header.find(cls="vl-header__tools")
icons = list(tools.find_all("a", cls="vl-icon-btn")) if tools else []
got = [(a.attrs.get("aria-label"), path_of(a.attrs.get("href"))) for a in icons]
want = [("Buscar", (HOST, "/?s=")), ("Mi cuenta", (HOST, "/mi-cuenta/")),
        ("Lista de deseos", (HOST, "/mi-cuenta/lista-de-deseos/")), ("Carrito", (HOST, "/carrito/"))]
if got != want:
    fail(f"header icon links {got} != {want}")
if header.find(cls="vl-count"):
    fail("a .vl-count badge is printed although counts are 0")
cta = header.find("a", cls="vl-header__cta")
if not cta or cta.all_text() != "Agendar visita":
    fail('CTA "Agendar visita" missing')
expect_href(cta, "/agendar-cita/", "CTA Agendar visita")

burger = header.find("button", cls="vl-header__burger")
if not burger:
    fail("burger button missing")
else:
    if burger.attrs.get("aria-label") != "Abrir menú":
        fail(f"burger aria-label {burger.attrs.get('aria-label')!r}")
    if burger.attrs.get("aria-expanded") != "false":
        fail(f"burger aria-expanded {burger.attrs.get('aria-expanded')!r}, want 'false'")
    ctl = burger.attrs.get("aria-controls")
    target = doc.find(id=ctl) if ctl else None
    if not target:
        fail(f"burger aria-controls={ctl!r} points at no element")
    elif "vl-mobile-menu" not in target.classes or "hidden" not in target.attrs:
        fail("burger aria-controls target is not a .vl-mobile-menu with the hidden attribute")
menus = list(doc.find_all(cls="vl-mobile-menu"))
if len(menus) != 1:
    fail(f"{len(menus)} .vl-mobile-menu (want 1)")
elif not any("vl-site" in a.classes for a in menus[0].ancestors()):
    fail(".vl-mobile-menu is not inside .vl-site")
elif menus[0].attrs.get("role") != "dialog" or menus[0].attrs.get("aria-modal") != "true":
    fail('.vl-mobile-menu lacks role="dialog" aria-modal="true"')
for el, name in ((header, "header"), (footer, "footer")):
    if el.find("h1"):
        fail(f"{name} contains an <h1>")

# --- footer -------------------------------------------------------------------------------
ftext = footer.all_text()
for s in ("Lun – Dom 10:00 – 20:00", "PBX (+502) 6671-9200", "info@joyeriasvilleda.com",
          f"© {YEAR} Joyerías Villeda. Todos los derechos reservados."):
    if s not in ftext:
        fail(f"footer lacks text {s!r}")
fhrefs = [a.attrs.get("href") for a in footer.find_all("a")]
for h in ("mailto:info@joyeriasvilleda.com", "https://www.instagram.com/joyeriasvilleda/",
          "https://www.facebook.com/JoyeriaVilleda/", "https://www.tiktok.com/@joyeriasvilleda"):
    if h not in fhrefs:
        fail(f"footer lacks link {h}")
fnavs = [(n.attrs.get("aria-label"), (n.find("p", cls="vl-footer__title") or Node("p", [], None)).all_text())
         for n in footer.find_all("nav")]
want_fnavs = [(x, x) for x in ("Comprar", "Tiendas", "Ayuda", "Villeda")]
if fnavs != want_fnavs:
    fail(f"footer nav columns {fnavs} != {want_fnavs}")
flogo = footer.find("img")
if not flogo or flogo.attrs.get("alt") != "Villeda Joyerías" or not (flogo.attrs.get("src") or "").split("?")[0].endswith("/assets/img/logo-ivory.png"):
    fail("footer logo (logo-ivory.png, alt 'Villeda Joyerías') missing")
legal = footer.find(cls="vl-footer__legal")
if not legal or f"© {YEAR}" not in legal.all_text():
    fail(f"legal line lacks © {YEAR}")

# --- cascade order: base.css must come before every header/mega-menu/footer block style ------------
# Block styles may be linked (<link id="villeda-block-<slug>-css">) or inlined (<style id="villeda-block-<slug>-inline-css">).
m = re.search(r"<link[^>]+id=['\"]villeda-base-css['\"]", html)
if not m:
    fail("no <link id=\"villeda-base-css\">")
else:
    for slug in ("header", "mega-menu", "footer"):
        hits = [x.start() for x in re.finditer(
            r"<(?:link|style)[^>]+id=['\"]villeda-block-" + re.escape(slug) + r"(?:-inline)?-css['\"]", html)]
        if not hits:
            fail(f"block style for {slug} not found (neither linked nor inlined)")
        elif min(hits) < m.start():
            fail(f"block style for {slug} is printed before villeda-base-css (base rules would override it)")

# --- prototype leftovers ------------------------------------------------------------------------
# Generated block CSS keeps a provenance comment naming design/*.dc.html (the hero's on `/`): look outside <style> only.
markup = re.sub(r"<style\b.*?</style>", "", html, flags=re.S)
for s in ("{{", "<sc-", ".dc.html", "/_blob/", "fonts.googleapis"):
    if s in markup:
        fail(f"output contains {s!r}")

if fails:
    print("\n".join("FAIL: " + f for f in fails))
    sys.exit(1)
