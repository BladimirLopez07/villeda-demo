#!/usr/bin/env python3
"""Check 10 helper: the front page `/` against the Home board (design/Main.dc.html).

Usage: python3 -I tests/lib/home.py <base-url> <page-content-file> <expected-content-file> < page.html
  page-content-file     post_content of the page "Inicio" as stored in the database
  expected-content-file the canonical block list written by bin/setup/front-page.php (bin/setup/home-blocks.php)

Checks: stored content equals the canonical list; the rendered Home blocks are those of the list, in board
order; per block, text (whitespace normalized), element/class structure, aria-labels and links vs the board
(`href="#"` on the board maps to LINKS); one h1; no href="#"; no prototype leftovers; the header is a direct
child of .vl-site (overlay variant); each block's CSS is printed after villeda-base-css and only for the blocks
on the page. Prints one "FAIL: ..." line per problem; exit 1 if any.
"""
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

BASE = sys.argv[1]
content = open(sys.argv[2], encoding="utf-8").read().strip()
expected = open(sys.argv[3], encoding="utf-8").read().strip()
HOST = urlparse(BASE).netloc
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
BOARD = "design/Main.dc.html"

# The board's href="#" placeholders become these URLs (plan Task 4, URL map in blocks/header/nav.php), in order.
# Brand slugs are the step-1 map (blocks/header/nav.php: sanitize_title of the brand name); the marquee lists them twice.
BRANDS = ["raymond-weil", "longines", "tissot", "movado", "skagen", "ferragamo", "versace", "fossil", "guess"]
INSTAGRAM = "https://www.instagram.com/joyeriasvilleda/"
LINKS = {
    "hero-editorial": ["/relojes/", "/agendar-cita/"],
    "categorias-visuales": ["/relojes/", "/joyeria/", "/boda-y-compromiso/"],
    "carrusel-marcas": ["/marca/%s/" % b for b in BRANDS] * 2,
    "banner-cta-visita": ["/agendar-cita/", "/tiendas/"],
    "joyeria-material": ["/joyeria/", "/joyeria/oro/", "/joyeria/plata/", "/joyeria/diamantes/"],
    "boda-emocional": ["/agendar-cita/?motivo=boda", "/boda-y-compromiso/#guia"],
    "guia-regalos": ["/regalos/", "/regalos/?para=ella", "/regalos/?para=el", "/regalos/?precio=menos-5000", "/regalos/?pieza=especial"],
    "historia-breve": ["/nuestra-historia/"],
    # External links (real social URLs, Task 7) are listed in full; the 6 feed tiles go to the Instagram profile.
    "visto-en-redes": [INSTAGRAM, "https://www.tiktok.com/@joyeriasvilleda", "https://www.facebook.com/JoyeriaVilleda/"] + [INSTAGRAM] * 6,
}
# Stylesheets (assets/css/blocks/<name>.css) each block loads; default is [slug].
CSS_FOR = {"header": ["header", "mega-menu"], "footer": ["footer"]}
# Blocks of the page outside the Home content (template).
TEMPLATE_BLOCKS = ["header", "footer"]

fails = []


def fail(msg):
    fails.append(msg)


def around(w, g, ctx=80):
    """(board, wp) excerpts of ctx chars each side of the first difference between str(w) and str(g)."""
    w, g = str(w), str(g)
    i = next((k for k, (a, b) in enumerate(zip(w, g)) if a != b), min(len(w), len(g)))
    a, b = max(0, i - ctx), i + ctx
    cut = lambda x: ("..." if a else "") + x[a:b] + ("..." if b < len(x) else "")
    return f"first difference at char {i}", cut(w), cut(g)


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.children, self.items = [], []  # items: ordered text strings and child Nodes
        if parent:
            parent.children.append(self)
            parent.items.append(self)

    @property
    def classes(self):
        return (self.attrs.get("class") or "").split()

    def iter(self):
        for c in self.children:
            yield c
            yield from c.iter()

    def ancestors(self):
        n = self.parent
        while n:
            yield n
            n = n.parent

    def texts(self):
        for i in self.items:
            if isinstance(i, str):
                yield i
            else:
                yield from i.texts()


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#root", [], None)
        self.cur = self.root
        self.order = []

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
        self.cur.items.append(data)


def parse(src):
    t = Tree()
    t.feed(src)
    return t


def norm(s):
    return " ".join(s.split())


def block_nodes(tree):
    return [n for n in tree.order if "data-vl-block" in n.attrs]


def signature(block, slug):
    """Comparable summary of a block: text, structure, aria-labels, links (board '#' mapped through LINKS)."""
    text = norm(" ".join(block.texts()))
    # wp-block-* classes are added by WordPress's get_block_wrapper_attributes().
    struct = [(n.tag, tuple(c for c in n.classes if not c.startswith("wp-block-"))) for n in [block] + list(block.iter())]
    aria = [n.attrs["aria-label"] for n in [block] + list(block.iter()) if "aria-label" in n.attrs]
    hrefs, mapped = [], iter(LINKS.get(slug, []))
    for n in [block] + list(block.iter()):
        if n.tag == "a" and "href" in n.attrs:
            h = n.attrs["href"]
            hrefs.append(next(mapped, "#unmapped") if h == "#" else path_of(h)[1] if path_of(h)[0] == HOST else h)
    # ARIA/keyboard attributes the class structure doesn't cover (the marquee's aria-hidden copy and tabindex="-1" links).
    flags = [(n.tag, k, n.attrs[k]) for n in [block] + list(block.iter()) for k in ("aria-hidden", "tabindex", "aria-labelledby", "role") if k in n.attrs]
    # Images: alt word for word and the theme file (board /_blob/<id> -> MANIFEST file; WP src ends with that file's name).
    imgs = [(n.attrs.get("alt"), img_file(n.attrs.get("src", ""))) for n in [block] + list(block.iter()) if n.tag == "img"]
    return text, struct, aria, hrefs, flags, imgs


def img_file(src):
    """Theme image file name of an <img src>: board /_blob/<id> through MANIFEST.tsv, WP URL by its last path segment."""
    if src.startswith("/_blob/"):
        return MANIFEST.get(src[len("/_blob/"):], "#unknown-blob")
    return urlparse(src).path.rsplit("/", 1)[-1]


MANIFEST = {}
for _line in open("assets/img/MANIFEST.tsv", encoding="utf-8").read().splitlines()[1:]:
    _id, _file, _ = _line.split("\t")
    MANIFEST[_id] = _file.rsplit("/", 1)[-1]


def path_of(href):
    u = urlparse(urljoin(BASE + "/", href))
    return u.netloc, u.path + (("?" + u.query) if u.query else "") + (("#" + u.fragment) if u.fragment else "")


html = sys.stdin.read()
page = parse(html)
board_src = open(BOARD, encoding="utf-8").read()


def expand_gift_chips(src):
    """The board prints the chips from DCLogic (<sc-for list="{{giftChips}}">, labels in giftLabels, the first one on).
    Expand that loop into the five buttons the prototype renders so the block can be compared like the others."""
    labels = re.findall(r"\['[a-z0-9]+', '([^']+)'\]", re.search(r"const giftLabels = (\[.*?\]);", src, re.S).group(1))
    buttons = "".join(f'<button class="vl-chip" type="button" aria-pressed="{"true" if i == 0 else "false"}">{l}</button>' for i, l in enumerate(labels))
    out, n = re.subn(r'<sc-for list="\{\{giftChips\}\}".*?</sc-for>', lambda m: buttons, src, flags=re.S)
    assert n == 1 and len(labels) == 5, "giftChips loop not found on the board"
    return out


board = parse(expand_gift_chips(board_src))

# --- stored content = canonical list -------------------------------------------------------------
if content != expected:
    fail("page 'Inicio' content differs from bin/setup/home-blocks.php (run: bin/wp eval-file bin/setup/front-page.php)")
listed = re.findall(r"<!-- wp:villeda/([a-z0-9-]+)", expected)

# --- blocks present, in board order ------------------------------------------------------------------
board_blocks = {b.attrs["data-vl-block"]: b for b in block_nodes(board)}
board_order = [b.attrs["data-vl-block"] for b in block_nodes(board) if b.attrs["data-vl-block"] in board_blocks]
home_rendered = [b.attrs["data-vl-block"] for b in block_nodes(page)
                 if b.attrs["data-vl-block"] not in TEMPLATE_BLOCKS + ["mega-menu"] and b.attrs["data-vl-block"] in board_order]
if home_rendered != listed:
    fail(f"rendered Home blocks {home_rendered} != blocks in the canonical list {listed}")
idx = [board_order.index(s) for s in listed if s in board_order]
if len(idx) != len(listed) or idx != sorted(idx):
    fail(f"canonical list {listed} is not in board order {board_order}")

# --- text, structure, links per block vs the board ------------------------------------------------------
wp_blocks = {b.attrs["data-vl-block"]: b for b in block_nodes(page)}
for slug in listed:
    if slug not in wp_blocks or slug not in board_blocks:
        fail(f"{slug}: not rendered or not on the board")
        continue
    want, got = signature(board_blocks[slug], slug), signature(wp_blocks[slug], slug)
    for name, w, g in zip(("text", "element/class structure", "aria-labels", "links", "aria-hidden/tabindex/labelledby/role attributes", "images (alt, theme file)"), want, got):
        if w != g:
            where, wx, gx = around(w, g)
            fail(f"{slug}: {name} differs from the board ({where})\n    board: {wx}\n    wp:    {gx}")
    # Links: URLs resolve on this site.
    for n in [wp_blocks[slug]] + list(wp_blocks[slug].iter()):
        if n.tag == "a" and "href" in n.attrs and not n.attrs["href"].startswith("#"):
            host, _ = path_of(n.attrs["href"])
            if host != HOST and slug in LINKS and n.attrs["href"] not in LINKS[slug]:
                fail(f"{slug}: link {n.attrs['href']} is not on {HOST}")
    exp = LINKS.get(slug)
    if exp:
        got_paths = [path_of(n.attrs["href"])[1] if path_of(n.attrs["href"])[0] == HOST else n.attrs["href"] for n in [wp_blocks[slug]] + list(wp_blocks[slug].iter())
                     if n.tag == "a" and "href" in n.attrs]
        if got_paths != exp:
            fail(f"{slug}: link paths {got_paths} != {exp}")

# --- h1, hrefs, leftovers ---------------------------------------------------------------------------------
h1 = [n for n in page.order if n.tag == "h1"]
if len(h1) != 1:
    fail(f"{len(h1)} <h1> on the page (want 1)")
# The footer's three legal links are href="#" from step 1 (flagged, not part of Task 4): only the page content is checked.
mains = [n for n in page.order if n.tag == "main"]
if len(mains) != 1:
    fail(f"{len(mains)} <main> (want 1)")
else:
    bad = [n for n in [mains[0]] + list(mains[0].iter()) if n.tag == "a" and n.attrs.get("href", "").strip() in ("#", "")]
    if bad:
        fail(f'{len(bad)} link(s) with href="#" in main')
# Generated block CSS keeps a provenance comment naming design/Main.dc.html: look outside <style> only.
markup = re.sub(r"<style\b.*?</style>", "", html, flags=re.S)
for s in ("{{", "<sc-", ".dc.html", "/_blob/", "fonts.googleapis", "onClick"):
    if s in markup:
        fail(f"output contains {s!r}")

# --- overlay header is a direct child of .vl-site (flag 6) ----------------------------------------------------
hdr = [n for n in page.order if n.attrs.get("data-vl-block") == "header"]
if len(hdr) != 1:
    fail(f"{len(hdr)} header blocks (want 1)")
else:
    h = hdr[0]
    if "vl-header--static" in h.classes:
        fail("front page header is the static variant (want overlay)")
    if not h.parent or "vl-site" not in h.parent.classes:
        fail("header is not a direct child of .vl-site (sticky overlay needs it)")
    if any("wp-block-template-part" in a.classes for a in h.ancestors()):
        fail("header is inside a wp-block-template-part wrapper")

# --- block CSS: after villeda-base-css, only for blocks on the page ----------------------------------------------
base = re.search(r"<link[^>]+id=['\"]villeda-base-css['\"]", html)
want_css = set()
for s in TEMPLATE_BLOCKS + listed:
    want_css.update(CSS_FOR.get(s, [s]))
printed = {}
for m in re.finditer(r"<(?:link|style)[^>]+id=['\"]villeda-block-([a-z0-9_-]+?)(?:-inline)?-css['\"]", html):
    printed.setdefault(m.group(1), m.start())
if not base:
    fail('no <link id="villeda-base-css">')
for name in sorted(want_css - set(printed)):
    fail(f"CSS for {name} is not printed")
for name in sorted(set(printed) - want_css):
    fail(f"CSS for {name} is printed but its block is not on the page")
if base:
    for name, pos in printed.items():
        if pos < base.start():
            fail(f"CSS for {name} is printed before villeda-base-css")
# Block scripts: only blocks on the page (header's view.js).
allowed = set(TEMPLATE_BLOCKS + listed)
scripts = [m.group(1) for m in re.finditer(r"<script[^>]+src=['\"][^'\"]*/blocks/([a-z0-9_-]+)/", html)]
for b in scripts:
    if b not in allowed:
        fail(f"script of block {b} loads but the block is not on the page")
# Task 7: guia-regalos has a view.js (the chips); it is printed exactly once while the block is on the page.
if "guia-regalos" in listed and scripts.count("guia-regalos") != 1:
    fail(f"guia-regalos/view.js printed {scripts.count('guia-regalos')} times (want 1)")

if fails:
    print("\n".join("FAIL: " + f for f in fails))
    sys.exit(1)
