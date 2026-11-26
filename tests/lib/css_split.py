"""Split the design CSS (css/vl.css + css/vl-pages.css + the Home board's inline
<helmet><style> in design/Main.dc.html) into the theme's base.css and blocks/<slug>.css,
and check that the split is lossless.

Run from the project root:
  python3 -I tests/lib/css_split.py --write   # write base.css + blocks/*.css (deterministic)
  python3 -I tests/lib/css_split.py --check   # verify the files on disk (exit 1 on failure)

Assignment of a rule (selector list) to a file:
  * root class of a selector = its first .vl-* class minus any __elem / --mod suffix;
    shared context classes (CONTEXT) are skipped in favour of the next .vl-* class;
  * OVERRIDES wins; otherwise a root used in the boards (design/*.dc.html, inside <x-dc>)
    inside exactly one data-vl-block and never outside one goes to that block;
  * a selector with no .vl- class is attributed by its first .woocommerce-* class (full
    name), using the same board-usage rule;
  * everything else (shared roots, no .vl-/.woocommerce- class) goes to base.css;
  * a selector list that mixes owners is split into one rule per owner (same wrapper and
    declarations, source order), in every source: block CSS prints after base.css, so a mixed
    list kept in base.css would lose to a block's own rule (step 3: .vl-shop__grid at 640px);
  * @keyframes X goes to the only file whose rules use X in animation / animation-name,
    else base. Rules inside @media/@container/@supports keep their wrapper.
  * Board sources (STYLE_BOARDS): each board's <helmet><style> (Home, then Producto), read after vl-pages.css in source
    order, minus BOARD_EXCLUDE. Its rules use the same assignment, except BOARD_OVERRIDES /
    BOARD_SELECTOR_OVERRIDES, which apply to its rules only (step-1 assignments never move).
    Its animation references do not count for @keyframes ownership, for the same reason.
    (Mixed selector lists are split per owner in all three sources; see above.)
"""
import collections
import glob
import os
import re
import sys
import urllib.request
from html.parser import HTMLParser

SOURCES = ["css/vl.css", "css/vl-pages.css"]
# Board sources: the <style> inside each board's <helmet>, read after SOURCES in this order (Home first, then the
# step-3 pages whose boards add page-level rules). Each is its own source in --check.
STYLE_BOARDS = ["design/Main.dc.html", "design/Producto.dc.html"]
BOARD = STYLE_BOARDS[0]
BOARD_LABELS = [b + " <helmet><style>" for b in STYLE_BOARDS]
BOARD_LABEL = BOARD_LABELS[0]
# Prototype resets in the board's <style>, not ported: canvas frame resets; base.css already
# styles links. (normalised selector, normalised declarations)
BOARD_EXCLUDE = (
    ("body", ("margin:0", "background:#302E29")),
    ("a", ("color:inherit",)),
    ("a:hover", ("color:inherit",)),
)
# Per board: the canvas body background differs (the Home board's canvas is carbon, the page boards' ivory).
BOARD_EXCLUDES = {
    "design/Main.dc.html": BOARD_EXCLUDE,
    "design/Producto.dc.html": (("body", ("margin:0", "background:#FAF6F1")),) + BOARD_EXCLUDE[1:],
}
THEME = "app/public/wp-content/themes/villeda"
CSS_DIR = THEME + "/assets/css"
BASE = CSS_DIR + "/base.css"
BLOCKS_DIR = CSS_DIR + "/blocks"
FRONT_URL = "http://localhost:10003/"
BOARDS = "design/*.dc.html"

CONTEXT = ("vl-on-dark", "vl-site")
OVERRIDES = {
    "vl-mega": "mega-menu",
    "vl-mobile-menu": "header",
    "vl-chat": "chatbot", "vl-chat-card": "chatbot", "vl-chat-bubble": "chatbot", "vl-chat-hint": "chatbot",
    "vl-dock": "dock-movil",
    "vl-drawer": "catalogo", "vl-drawer-backdrop": "catalogo", "vl-filter": "catalogo",
    "vl-range": "catalogo", "vl-shop": "catalogo",
    "vl-specs-empty": "especificaciones",
    "vl-product-card": "tarjeta-producto", "vl-product-grid": "tarjeta-producto",
    "vl-booking": "agendar-cita", "vl-radio-card": "agendar-cita", "vl-radio-cards": "agendar-cita",
    "vl-pdp": "ficha-producto",
    "vl-page-hero": "hero-pagina",
    "vl-search": "buscador",
    "vl-store-row": "tarjetas-tiendas",
    "vl-state": "estados", "vl-state-label": "estados", "vl-state-panel": "estados", "vl-skeleton": "estados",
    "vl-table": "mi-cuenta",
    "vl-inv": "_design-docs",
}
# Page-level redefinitions of shared classes that only the Home board makes. Applied to BOARD
# rules only. In the board these rules come after vl.css, and block CSS loads after base.css,
# so giving them to the Home block that uses them keeps the cascade order.
BOARD_OVERRIDES = {
    "vl-tabs": "carrusel-productos",        # Home product tabs restyle the shared tabs
    "vl-trust": "sellos-confianza",         # trust band of the Home board
    "vl-stores": "tarjetas-tiendas",        # Home store cards section (head + grid)
    "vl-store-card": "tarjetas-tiendas",    # Home store card
    "vl-view-detail": "ficha-producto",     # Producto board: the gallery's zoomed detail view
}
# (at-rule path or None for any, selector prefix, owner, why) -- BOARD rules only.
BOARD_SELECTOR_OVERRIDES = (
    (None, ".vl-product-grid", "carrusel-productos",
     "the Home board's own .vl-product-grid rules (and > li entrance): page-level copies of the design's grid; in the "
     "shared card CSS they would override .vl-product-grid--3 on every page (step 3: account wishlist)"),
    (("@container site (max-width:640px)",), ".vl-footer", "dock-movil",
     "room under the footer for the mobile dock (exact selector)"),
)
DROP_ROOT_PREFIXES = ("--wp--preset--", "--wp--custom--")
HEADER = "/* {} — ported from {} by tests/lib/css_split.py */\n"
STEP1_LABEL = "css/vl.css + css/vl-pages.css"


# ---------------------------------------------------------------- board ownership
VOID = {"img", "br", "hr", "input", "meta", "link", "source", "area", "col", "wbr", "path", "circle",
        "rect", "line", "polyline", "polygon", "ellipse", "use", "stop"}


def root_of(cls):
    return re.split(r"__|--", cls)[0]


def class_owners():
    """{root_class: {block_or_'_none': count}} from the board markup."""
    owners = {}

    class P(HTMLParser):
        def __init__(self):
            super().__init__()
            self.stack = []

        def handle_starttag(self, t, a):
            a = dict(a)
            blk = a.get("data-vl-block")
            cur = blk or (self.stack[-1] if self.stack else None)
            for c in (a.get("class") or "").split():
                if c.startswith(("vl-", "woocommerce-")):
                    d = owners.setdefault(root_of(c) if c.startswith("vl-") else c, {})
                    k = cur or "_none"
                    d[k] = d.get(k, 0) + 1
            if t not in VOID:
                self.stack.append(cur)

        def handle_startendtag(self, t, a):
            self.handle_starttag(t, a)
            if t not in VOID:
                self.stack.pop()

        def handle_endtag(self, t):
            if t not in VOID and self.stack:
                self.stack.pop()

    for f in sorted(glob.glob(BOARDS)):
        h = open(f, encoding="utf-8").read()
        i, j = h.find("<x-dc"), h.find("</x-dc>")
        if i >= 0:
            P().feed(h[i:j])
    return owners


# ---------------------------------------------------------------- tokenizer / parser
def skip_comment(s, i):
    j = s.find("*/", i + 2)
    return len(s) if j < 0 else j + 2


def skip_string(s, i):
    q = s[i]
    i += 1
    while i < len(s) and s[i] != q:
        i += 2 if s[i] == "\\" else 1
    return i + 1


def match_brace(s, i):
    """s[i] == '{'; return index just after the matching '}'."""
    depth = 0
    while i < len(s):
        c = s[i]
        if s.startswith("/*", i):
            i = skip_comment(s, i)
            continue
        if c in "\"'":
            i = skip_string(s, i)
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    raise SystemExit("FAIL: unbalanced braces")


def has_top_level_brace(s):
    i = 0
    while i < len(s):
        if s.startswith("/*", i):
            i = skip_comment(s, i)
        elif s[i] in "\"'":
            i = skip_string(s, i)
        elif s[i] == "{":
            return True
        else:
            i += 1
    return False


def line_indent(s, i):
    k = s.rfind("\n", 0, i) + 1
    pre = s[k:i]
    return pre if pre.strip() == "" else ""


def parse(s, lo=0, hi=None):
    """Parse s[lo:hi] into nodes: comment / rule / block (at-rule with nested rules) / stmt."""
    hi = len(s) if hi is None else hi
    nodes, i, start = [], lo, None
    while i < hi:
        c = s[i]
        if s.startswith("/*", i):
            j = skip_comment(s, i)
            if start is None:
                k = s.rfind("\n", 0, i) + 1
                standalone = s[k:i].strip() == ""
                if not standalone and nodes:
                    nodes[-1]["raw"] += s[nodes[-1]["end"]:j]
                    nodes[-1]["end"] = j
                else:
                    nodes.append({"kind": "comment", "raw": s[i:j], "start": i, "end": j, "indent": line_indent(s, i),
                                  "src": s})
            i = j
            continue
        if c.isspace():
            i += 1
            continue
        if start is None:
            start = i
        if c in "\"'":
            i = skip_string(s, i)
            continue
        if c == ";":
            nodes.append({"kind": "stmt", "prelude": s[start:i], "raw": s[start:i + 1], "start": start,
                          "end": i + 1, "indent": line_indent(s, start)})
            start, i = None, i + 1
            continue
        if c == "{":
            j = match_brace(s, i)
            prelude, body = s[start:i], s[i + 1:j - 1]
            node = {"prelude": prelude, "body": body, "raw": s[start:j], "start": start, "end": j,
                    "indent": line_indent(s, start)}
            if prelude.lstrip().startswith("@") and has_top_level_brace(body):
                node["kind"] = "block"
                node["children"] = parse(s, i + 1, j - 1)
            else:
                node["kind"] = "rule"
            nodes.append(node)
            start, i = None, j
            continue
        i += 1
    return nodes


# ---------------------------------------------------------------- normalisation
def strip_comments(s):
    out, i = [], 0
    while i < len(s):
        if s.startswith("/*", i):
            i = skip_comment(s, i)
            out.append(" ")
        elif s[i] in "\"'":
            j = skip_string(s, i)
            out.append(s[i:j])
            i = j
        else:
            out.append(s[i])
            i += 1
    return "".join(out)


def ws(s):
    return re.sub(r"\s+", " ", s).strip()


def split_top(s, sep):
    parts, depth, cur, i = [], 0, [], 0
    while i < len(s):
        c = s[i]
        if c in "\"'":
            j = skip_string(s, i)
            cur.append(s[i:j])
            i = j
            continue
        if c in "([":
            depth += 1
        elif c in ")]":
            depth -= 1
        if c == sep and depth == 0:
            parts.append("".join(cur))
            cur = []
        else:
            cur.append(c)
        i += 1
    parts.append("".join(cur))
    return parts


def norm_selector(sel):
    sel = ws(strip_comments(sel))
    return ",".join(ws(p) for p in split_top(sel, ","))


def declarations(body):
    """[(property, value)] with comments stripped and whitespace normalised."""
    out = []
    for d in split_top(strip_comments(body), ";"):
        d = ws(d)
        if not d:
            continue
        p, _, v = d.partition(":")
        out.append((p.strip(), ws(v)))
    return out


def norm_decls(body):
    return tuple("{}:{}".format(p, v) for p, v in declarations(body))


# ---------------------------------------------------------------- rule collection
def flatten(nodes, path=()):
    """Yield (path, node) for every rule/stmt, path = tuple of normalised at-rule preludes."""
    for n in nodes:
        if n["kind"] == "block":
            p = path + (ws(strip_comments(n["prelude"])),)
            if not n["children"] or all(c["kind"] == "comment" for c in n["children"]):
                yield p, {"kind": "empty-block", "prelude": "", "body": ""}
            yield from flatten(n["children"], p)
        elif n["kind"] in ("rule", "stmt"):
            yield path, n


def rule_key(path, n):
    if n["kind"] == "rule":
        return (path, norm_selector(n["prelude"]), norm_decls(n["body"]))
    return (path, n["kind"], ws(strip_comments(n.get("prelude", ""))))


def is_root_rule(path, n):
    return not path and n["kind"] == "rule" and norm_selector(n["prelude"]) == ":root"


def root_segments(body):
    """Split a :root body into raw segments [(property, raw)]; a same-line trailing comment
    stays with the declaration it follows. The final element is the trailing remainder."""
    segs, i, start, depth = [], 0, 0, 0
    while i < len(body):
        c = body[i]
        if body.startswith("/*", i):
            i = skip_comment(body, i)
            continue
        if c in "\"'":
            i = skip_string(body, i)
            continue
        if c in "([":
            depth += 1
        elif c in ")]":
            depth -= 1
        elif c == ";" and depth == 0:
            j = i + 1
            while True:  # absorb same-line whitespace + comments
                m = re.match(r"[ \t]*", body[j:])
                k = j + m.end()
                if body.startswith("/*", k):
                    j = skip_comment(body, k)
                    continue
                break
            raw = body[start:j]
            prop = ws(strip_comments(raw)).partition(":")[0].strip()
            segs.append((prop, raw))
            start = i = j
            continue
        i += 1
    return segs, body[start:]


def filtered_root(n):
    segs, tail = root_segments(n["body"])
    kept = [raw for prop, raw in segs if not prop.startswith(DROP_ROOT_PREFIXES)]
    dropped = [(p, raw) for p, raw in segs if p.startswith(DROP_ROOT_PREFIXES)]
    body = ("\n" + "".join(kept).lstrip("\n") if kept else "") + tail
    raw = n["prelude"] + "{" + body + "}"
    return dict(n, body=body, raw=raw), dropped


def board_css(board=BOARD):
    h = open(board, encoding="utf-8").read()
    m = re.search(r"<helmet>.*?<style>(.*?)</style>.*?</helmet>", h, re.S)
    if not m:
        raise SystemExit("FAIL: no <helmet><style> in " + board)
    return m.group(1)


def mark_board(nodes):
    for n in nodes:
        n["board"] = True
        if n["kind"] == "block":
            mark_board(n["children"])


def load_sources():
    """[vl.css tree, vl-pages.css tree, one tree per board in STYLE_BOARDS]; board nodes carry board=True and
    the BOARD_EXCLUDE rules are removed (each must be found exactly once per board)."""
    trees = []
    for f in SOURCES:
        s = open(f, encoding="utf-8").read()
        trees.append(parse(s))
    for b, label in zip(STYLE_BOARDS, BOARD_LABELS):
        found = collections.Counter()
        kept = []
        for n in parse(board_css(b)):
            k = (norm_selector(n["prelude"]), norm_decls(n["body"])) if n["kind"] == "rule" else None
            if k in BOARD_EXCLUDES[b]:
                found[k] += 1
            else:
                kept.append(n)
        for k in BOARD_EXCLUDES[b]:
            if found[k] != 1:
                raise SystemExit("FAIL: BOARD_EXCLUDE rule {} found {} times in {}".format(k, found[k], label))
        mark_board(kept)
        trees.append(kept)
    return trees


# ---------------------------------------------------------------- assignment
class Assigner:
    def __init__(self, owners):
        self.owners = owners
        self.kf_owner = {}

    def root_classes(self, selector):
        """Root class per selector of the list (None when it has no attributable .vl- class)."""
        roots = []
        for sel in split_top(ws(strip_comments(selector)), ","):
            root = None
            for c in re.findall(r"\.(vl-[A-Za-z0-9_-]+)", sel):
                r = root_of(c)
                if r in CONTEXT:
                    continue
                root = r
                break
            if root is None:
                ctx = [root_of(c) for c in re.findall(r"\.(vl-[A-Za-z0-9_-]+)", sel)]
                root = ctx[0] if ctx else None
            if root is None:
                # No .vl- class: a .woocommerce-* class (full name) is attributed by board
                # usage like a .vl- root (one data-vl-block only -> that block, else base).
                wc = re.findall(r"\.(woocommerce-[A-Za-z0-9_-]+)", sel)
                root = wc[0] if wc else None
            roots.append(root)
        return roots

    def owner_of_root(self, root, board=False):
        if root is None:
            return "base"
        if board and root in BOARD_OVERRIDES:
            return BOARD_OVERRIDES[root]
        if root in OVERRIDES:
            return OVERRIDES[root]
        if root in CONTEXT:
            return "base"
        d = self.owners.get(root, {})
        keys = [k for k in d if d[k]]
        if len(keys) == 1 and keys[0] != "_none":
            return keys[0]
        return "base"

    def owner_of_selector(self, selector, board=False, path=()):
        if ws(strip_comments(selector)) == ":root":
            return "base"
        if board:
            sel = norm_selector(selector)
            for at, prefix, owner, _why in BOARD_SELECTOR_OVERRIDES:
                exact = at is not None
                if (at is None or tuple(path) == at) and (sel == prefix if exact else sel.startswith(prefix)):
                    return owner
        owners = {self.owner_of_root(r, board) for r in self.root_classes(selector)}
        return owners.pop() if len(owners) == 1 else "base"

    def expand(self, path, n):
        """[(owner, node)] for a rule/stmt. A rule whose selector list mixes owners becomes one
        sub-rule per owner (source order); everything else is one entry."""
        if n["kind"] == "rule" and not self.keyframes_name(path):
            sels = split_top(ws(strip_comments(n["prelude"])), ",")
            owners = [self.owner_of_selector(x, n.get("board", False), path) for x in sels]
            if len(set(owners)) > 1:
                out = []
                for o in dict.fromkeys(owners):
                    prelude = ",".join(ws(x) for x, ox in zip(sels, owners) if ox == o)
                    out.append((o, dict(n, prelude=prelude, raw=prelude + " {" + n["body"] + "}")))
                return out
        return [(self.owner(path, n), n)]

    @staticmethod
    def keyframes_name(path):
        for p in path:
            m = re.match(r"@(?:-webkit-)?keyframes\s+(\S+)", p)
            if m:
                return m.group(1)
        return None

    def prepare_keyframes(self, rules):
        """rules: [(path, node)]. Computes keyframe-name -> owner from animation references."""
        names = sorted({self.keyframes_name(p) for p, _ in rules if self.keyframes_name(p)})
        refs = collections.defaultdict(set)
        for path, n in rules:
            if n["kind"] != "rule" or self.keyframes_name(path) or n.get("board"):
                continue  # board references never move a step-1 @keyframes
            owner = self.owner_of_selector(n["prelude"])
            for prop, val in declarations(n["body"]):
                if prop.lower() in ("animation", "animation-name"):
                    for name in names:
                        if re.search(r"(?<![\w-])" + re.escape(name) + r"(?![\w-])", val):
                            refs[name].add(owner)
        self.kf_owner = {nm: (refs[nm].pop() if len(refs[nm]) == 1 else "base") for nm in names}

    def owner(self, path, n):
        kf = self.keyframes_name(path)
        if kf:
            return self.kf_owner.get(kf, "base")
        if n["kind"] != "rule":
            return "base"
        return self.owner_of_selector(n["prelude"], n.get("board", False), path)


def all_source_rules(trees):
    rules = []
    for t in trees:
        rules.extend(flatten(t))
    return rules


def node_owner_set(n, path, A):
    """Set of owners of every rule under node n (for blocks)."""
    if n["kind"] == "block":
        p = path + (ws(strip_comments(n["prelude"])),)
        out = set()
        for c in n["children"]:
            out |= node_owner_set(c, p, A)
        return out or {"base"}
    if n["kind"] in ("rule", "stmt"):
        return {o for o, _ in A.expand(path, n)}
    return set()


# ---------------------------------------------------------------- writer
def heading_text(group):
    """A run of consecutive standalone comments, with the original spacing between them."""
    return group[0]["indent"] + group[0]["src"][group[0]["start"]:group[-1]["end"]]


def emit(nodes, path, A, out):
    """Append raw chunks to out[file] preserving source order. Section comments (standalone
    comment groups) are emitted into a file before that file's first rule after them."""
    heading, heading_id = [], 0
    last_heading = collections.defaultdict(lambda: -1)
    prev_comment = False
    for n in nodes:
        if n["kind"] == "comment":
            if not prev_comment:
                heading, heading_id = [], heading_id + 1
            heading.append(n)
            prev_comment = True
            continue
        prev_comment = False
        owners = node_owner_set(n, path, A)
        if n["kind"] == "block" and len(owners) > 1:
            p = path + (ws(strip_comments(n["prelude"])),)
            for f in sorted(owners, key=lambda o: (o != "base", o)):
                if heading and last_heading[f] != heading_id:
                    out[f].append(("\n" if out[f] else "") + heading_text(heading))
                    last_heading[f] = heading_id
            sub = collections.defaultdict(list)
            emit(n["children"], p, A, sub)
            for f in sub:
                out[f].append(n["indent"] + n["prelude"].strip() + " {\n" + "\n".join(sub[f]).strip("\n") + "\n" + n["indent"] + "}")
            continue
        pieces = A.expand(path, n) if n["kind"] in ("rule", "stmt") else [(owners.pop(), n)]
        for f, sub in pieces:
            if heading and last_heading[f] != heading_id:
                out[f].append(("\n" if out[f] else "") + heading_text(heading))
                last_heading[f] = heading_id
            if is_root_rule(path, sub):
                sub, _ = filtered_root(sub)
            out[f].append(sub["indent"] + sub["raw"])


def build():
    trees = load_sources()
    A = Assigner(class_owners())
    A.prepare_keyframes(all_source_rules(trees))
    out = collections.defaultdict(list)
    step1_files, from_board = set(), collections.defaultdict(list)  # file -> labels of the boards it gets rules from
    for i, t in enumerate(trees):
        before = {f: len(c) for f, c in out.items()}
        emit(t, (), A, out)
        if i == len(SOURCES):  # the first board tree
            step1_files = set(before)
        if i >= len(SOURCES):
            for f in out:
                if len(out[f]) > before.get(f, 0):
                    from_board[f].append(BOARD_LABELS[i - len(SOURCES)])
    files = {}
    for f, chunks in out.items():
        slug = "base" if f == "base" else f
        path = BASE if f == "base" else "{}/{}.css".format(BLOCKS_DIR, f)
        # The header names the sources the file's rules come from.
        label = STEP1_LABEL
        if f in from_board:
            label = (STEP1_LABEL + " + " if f in step1_files else "") + " + ".join(from_board[f])
        files[path] = HEADER.format(slug, label) + "\n" + "\n".join(chunks).strip("\n") + "\n"
    return files, A


def write():
    files, _ = build()
    os.makedirs(BLOCKS_DIR, exist_ok=True)
    for old in glob.glob(BLOCKS_DIR + "/*.css"):
        if old not in files:
            os.remove(old)
    for path in sorted(files):
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(files[path])
    print("wrote {} files".format(len(files)))


# ---------------------------------------------------------------- check
def theme_files():
    return [BASE] + sorted(glob.glob(BLOCKS_DIR + "/*.css"))


def slug_of(path):
    return "base" if path == BASE else os.path.basename(path)[:-4]


def front_vars(html):
    return dict(re.findall(r"(--[A-Za-z0-9_-]+)\s*:\s*([^;}]*)", html))


def check():
    fail = []
    trees = load_sources()
    src_rules = all_source_rules(trees)
    A = Assigner(class_owners())
    A.prepare_keyframes(src_rules)

    # Expected (file, rule) pairs, counted per source: vl.css, vl-pages.css, the Home board.
    # Empty blocks carry no owner (file None). Placement (every rule in the file the rules say)
    # is proved by comparing (file, rule) pairs, so a rule moved to another file is both
    # missing from its file and extra in the other.
    names = SOURCES + BOARD_LABELS
    expected, dropped, exp_src = collections.Counter(), [], []
    for i, t in enumerate(trees):
        c = collections.Counter()
        for path, n in flatten(t):
            if is_root_rule(path, n):
                n2, d = filtered_root(n)
                dropped.extend(d)
                n = n2
            if n["kind"] == "empty-block":
                c[(None, rule_key(path, n))] += 1
                continue
            for f, sub in A.expand(path, n):  # a split rule counts as its sub-rules
                c[(f, rule_key(path, sub))] += 1
        exp_src.append(c)
        expected += c

    actual, per_file, theme_rules = collections.Counter(), {}, []
    for f in theme_files():
        if not os.path.exists(f):
            fail.append("missing " + f)
            continue
        s = open(f, encoding="utf-8").read()
        rules = list(flatten(parse(s)))
        per_file[f] = len(rules)
        for path, n in rules:
            fk = None if n["kind"] == "empty-block" else slug_of(f)
            actual[(fk, rule_key(path, n))] += 1
            theme_rules.append((f, path, n))

    # (a) lossless, and (d) every rule sits in the file its assignment says
    missing, extra = expected - actual, actual - expected
    if missing or extra:
        fail.append("(a)/(d) split is not lossless or a rule is in the wrong file: {} missing, {} extra/duplicated".format(
            sum(missing.values()), sum(extra.values())))
        for (f, k), c in list(missing.items())[:40]:
            print("  - missing from {} x{}: {}".format(f, c, k))
        for (f, k), c in list(extra.items())[:40]:
            print("  + extra in {} x{}: {}".format(f, c, k))
    print("rules per source (in -> out, placed where the rules say):")
    left = collections.Counter(actual)
    for nm, c in zip(names, exp_src):
        got = c & left
        left -= got
        print("  {:5d} -> {:5d}  {}".format(sum(c.values()), sum(got.values()), nm))
        if sum(got.values()) != sum(c.values()):
            fail.append("(a) source {}: {} rules in, {} found in place".format(nm, sum(c.values()), sum(got.values())))
    print("  extra (not from any source): {}".format(sum(left.values())))

    # (b) no preset/custom definitions
    for f, path, n in theme_rules:
        if n["kind"] == "rule":
            for p, _ in declarations(n["body"]):
                if p.startswith(DROP_ROOT_PREFIXES):
                    fail.append("(b) {} defines {}".format(f, p))

    # (c) every var() resolves
    try:
        html = urllib.request.urlopen(FRONT_URL, timeout=20).read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        html = ""
        fail.append("(c) could not fetch {}: {}".format(FRONT_URL, e))
    wp = front_vars(html)
    defined = set(wp)
    local = set()
    for f, path, n in theme_rules:
        if n["kind"] != "rule":
            continue
        for p, _ in declarations(n["body"]):
            if p.startswith("--"):
                if f == BASE and not path and norm_selector(n["prelude"]) == ":root":
                    defined.add(p)
                else:
                    local.add(p)
    used, with_fallback = set(), set()
    for f in theme_files():
        if os.path.exists(f):
            for name, comma in re.findall(r"var\(\s*(--[A-Za-z0-9_-]+)\s*(,?)",
                                          strip_comments(open(f, encoding="utf-8").read())):
                (with_fallback if comma else used).add(name)
    undefined = sorted(v for v in used if v not in defined and v not in local)
    for v in undefined:
        fail.append("(c) var({}) is used but not defined by WP global styles or base.css :root".format(v))
    fallback_only = sorted(v for v in with_fallback - used if v not in defined and v not in local)
    if fallback_only:
        print("vars only used with a fallback and not defined in CSS (info): " + ", ".join(fallback_only))

    # info: dropped :root values vs WP output
    print("dropped :root vars vs front end (info):")
    mism = 0
    for p, raw in dropped:
        v = ws(strip_comments(raw)).partition(":")[2].rstrip(";").strip()
        w = wp.get(p)
        if w is None:
            print("  {}: '{}' -> NOT OUTPUT by WP".format(p, v))
            mism += 1
        elif ws(w) != v:
            same = re.sub(r"\s|\"|'", "", w).lower() == re.sub(r"\s|\"|'", "", v).lower()
            print("  {}: css '{}' vs wp '{}'{}".format(p, v, ws(w), " (formatting only)" if same else ""))
            mism += 1
    print("  {} of {} dropped vars differ".format(mism, len(dropped)))
    if local:
        print("component-scoped custom properties (defined in rules, treated as defined): " + ", ".join(sorted(local)))

    # (e) summary
    print("rules per file:")
    for f in theme_files():
        if f in per_file:
            print("  {:5d}  {}".format(per_file[f], os.path.relpath(f, CSS_DIR)))
    print("  {:5d}  total (source: {})".format(sum(per_file.values()), sum(expected.values())))
    base_roots, mixed = set(), 0
    for f, path, n in theme_rules:
        if f != BASE or n["kind"] != "rule" or A.keyframes_name(path):
            continue
        roots = A.root_classes(n["prelude"])
        base_roots |= {r for r in roots if r and A.owner_of_root(r) == "base"}
        mixed += len({A.owner_of_root(r) for r in roots}) > 1
    print("shared roots (base.css): " + " ".join(sorted(base_roots)))
    print("rules in base.css because their selector list mixes owners: {}".format(mixed))

    if fail:
        print("\n".join("FAIL: " + x for x in fail))
        sys.exit(1)
    print("css_split: all checks passed")


if __name__ == "__main__":
    if sys.argv[1:] == ["--write"]:
        write()
    elif sys.argv[1:] == ["--check"]:
        check()
    else:
        sys.exit("usage: css_split.py --write | --check")
