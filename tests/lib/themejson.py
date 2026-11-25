"""Compare settings/styles of design/DesignSystem.dc.html §09 with the theme's theme.json."""
import html
import json
import re
import sys

DESIGN = "design/DesignSystem.dc.html"
THEME = "app/public/wp-content/themes/villeda/theme.json"
VL_CSS = "css/vl.css"

# Documented delta from §09. §09 omits these, but css/vl.css needs them:
# - spacing.defaultSpacingSizes false: WP 6.6+ drops theme spacing presets whose slugs
#   (20-80) collide with the default scale unless this is false.
# - custom.shadow.* and custom.layout.content/wide: used by vl.css as --wp--custom--* vars;
#   values copied from the css/vl.css :root (checked below at test time).
# Every other difference from §09 still fails.
ALLOWED_ADDITIONS = {
    "settings.spacing.defaultSpacingSizes": False,
    "settings.custom.shadow.soft": "0 1px 2px rgb(48 46 41 / .06), 0 12px 32px -12px rgb(48 46 41 / .18)",
    "settings.custom.shadow.lift": "0 2px 4px rgb(48 46 41 / .06), 0 28px 56px -20px rgb(48 46 41 / .32)",
    "settings.custom.layout.content": "1240px",
    "settings.custom.layout.wide": "1360px",
}


def extract():
    src = open(DESIGN, encoding="utf-8").read()
    i = src.find("09 · THEME.JSON")
    if i < 0:
        sys.exit("FAIL: '09 · THEME.JSON' not found in " + DESIGN)
    m = re.search(r"<pre[^>]*>(.*?)</pre>", src[i:], re.S)
    if not m:
        sys.exit("FAIL: no <pre> after §09 in " + DESIGN)
    return json.loads(html.unescape(re.sub(r"<[^>]+>", "", m.group(1))))


def diff(a, b, path, out):
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            p = f"{path}.{k}"
            if k not in a:
                out.append(f"{p}: only in theme")
            elif k not in b:
                out.append(f"{p}: only in design")
            else:
                diff(a[k], b[k], p, out)
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (x, y) in enumerate(zip(a, b)):
            diff(x, y, f"{path}[{i}]", out)
    elif a != b:
        out.append(f"{path}: design={json.dumps(a)[:80]} theme={json.dumps(b)[:80]}")


def vl_root_vars():
    css = re.sub(r"/\*.*?\*/", "", open(VL_CSS, encoding="utf-8").read(), flags=re.S)
    m = re.search(r":root\s*\{(.*?)\}", css, re.S)
    return {k: " ".join(v.split()) for k, v in re.findall(r"(--[\w-]+)\s*:\s*([^;]+);", m.group(1))} if m else {}


def take_allowed(theme, design, out):
    """Check and remove ALLOWED_ADDITIONS from theme so the rest can be deep-compared."""
    root = vl_root_vars()
    for path, value in ALLOWED_ADDITIONS.items():
        keys = path.split(".")
        node, dnode = theme, design
        for k in keys[:-1]:
            node = node.get(k, {}) if isinstance(node, dict) else {}
            dnode = dnode.get(k, {}) if isinstance(dnode, dict) else {}
        if keys[-1] in dnode:
            out.append(f"{path}: allowed addition is now in §09; drop it from ALLOWED_ADDITIONS")
        if not isinstance(node, dict) or keys[-1] not in node:
            out.append(f"{path}: allowed addition missing from theme.json")
            continue
        if node[keys[-1]] != value:
            out.append(f"{path}: theme={json.dumps(node[keys[-1]])} allowed={json.dumps(value)}")
        if keys[1] == "custom":
            var = "--wp--custom--" + "--".join(keys[2:])
            if root.get(var) != value:
                out.append(f"{path}: allowed value {json.dumps(value)} != {VL_CSS} :root {var}: {root.get(var)!r}")
        del node[keys[-1]]
        if not node:  # drop an object that only held allowed additions, unless §09 has it
            parent, dparent = theme, design
            for k in keys[:-2]:
                parent, dparent = parent[k], dparent.get(k, {})
            if keys[-2] not in dparent:
                del parent[keys[-2]]


def main():
    design = extract()
    try:
        theme = json.load(open(THEME, encoding="utf-8"))
    except (OSError, ValueError) as e:
        sys.exit(f"FAIL: cannot load {THEME}: {e}")
    out = []
    take_allowed(theme, design, out)
    for key in ("settings", "styles"):
        if key not in design:
            out.append(f"{key}: missing in design")
        elif key not in theme:
            out.append(f"{key}: missing in theme")
        else:
            diff(design[key], theme[key], key, out)
    tp = theme.get("templateParts", [])
    for name in ("header", "footer"):
        if not any(p.get("name") == name and p.get("area") == name for p in tp):
            out.append(f"templateParts: missing {{name:{name}, area:{name}}}")
    if out:
        print("FAIL: theme.json differs from DesignSystem §09:")
        print("\n".join(out))
        sys.exit(1)
    print("themejson: OK")


main()
