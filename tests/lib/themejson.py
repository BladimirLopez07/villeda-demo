"""Compare settings/styles of design/DesignSystem.dc.html §09 with the theme's theme.json."""
import html
import json
import re
import sys

DESIGN = "design/DesignSystem.dc.html"
THEME = "app/public/wp-content/themes/villeda/theme.json"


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


def main():
    design = extract()
    try:
        theme = json.load(open(THEME, encoding="utf-8"))
    except (OSError, ValueError) as e:
        sys.exit(f"FAIL: cannot load {THEME}: {e}")
    out = []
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
