#!/usr/bin/env bash
# Check 06: mega-menu column titles and focus ring use gold-deep (AA on the ivory panel), not the
# dark-header champagne (1.58:1); the feature-card captions on carbon stay champagne. Owner decision 2026-11-23 (flag 10). Override lives in a11y.css.
set -euo pipefail
cd "$(dirname "$0")/../.."

T=app/public/wp-content/themes/villeda
base=http://localhost:10003
fail=0
err() { echo "FAIL: $*"; fail=1; }

html=$(curl -s "$base/") || html=""
# here-string, not `echo | grep -q`: with pipefail, grep -q exiting early gives echo SIGPIPE once the page is larger than the pipe buffer
grep -q "id='villeda-a11y-css'[^>]*assets/css/a11y.css" <<< "$html" || err "a11y.css not linked on /"
code=$(curl -s -o /dev/null -w '%{http_code}' "$base/wp-content/themes/villeda/assets/css/a11y.css") || code=""
[ "$code" = "200" ] || err "a11y.css returned HTTP '$code'"

out=$(python3 -I - "$T/assets/css/a11y.css" "$T/theme.json" <<'PY'
import json, re, sys
css = re.sub(r"/\*.*?\*/", "", open(sys.argv[1]).read(), flags=re.S)
rules = re.findall(r"([^{}]+)\{([^}]*)\}", css)

def spec(sel):
    sel = re.sub(r":where\([^)]*\)", "", sel)           # :where() adds nothing
    return len(re.findall(r"\.[\w-]+|:(?!:)[\w-]+|\[[^\]]+\]", sel))

def find(need, prop):
    for sels, body in rules:
        for s in re.split(r",(?![^()]*\))", sels):          # top-level commas only
            s = s.strip()
            if all(n in s for n in need) and re.search(prop + r"\s*:\s*var\(--wp--preset--color--gold-deep\)", body):
                return s
    return None

errs = []
t = find([".vl-mega__title"], r"(?<![\w-])color")
if not t: errs.append("no .vl-mega__title rule setting color: gold-deep")
elif spec(t) <= 2: errs.append(f"'{t}' does not beat .vl-on-dark .vl-eyebrow (specificity {spec(t)} <= 2)")
# only the column titles sit on ivory; the feature-card captions (.vl-mega__feature .vl-eyebrow) are on carbon
for sels, body in rules:
    for s in re.split(r",(?![^()]*\))", sels):
        # Sand blocks (.vl-cta-visit__body, Task 6; .vl-history__body, Task 7; .vl-stores__head, Task 9; .vl-section--sand, step 3; .vl-page-hero--light and #contacto, step 6: light page heroes and the FAQ contact form, never inside the header) are not dark cards: their own contrast rules are
        # checked by axe in 08. The exemption is for selectors that START with the sand block's class (flag 33), so a
        # `.vl-on-dark .vl-cta-visit__body .vl-eyebrow` rule (a dark-context rule) is still caught.
        if ".vl-eyebrow" in s and ".vl-mega__title" not in s and not s.strip().startswith((".vl-cta-visit__body", ".vl-history__body", ".vl-stores__head", ".vl-section--sand", ".vl-page-hero--light", "#contacto")) and "gold-deep" in body:
            errs.append(f"'{s.strip()}' also recolours eyebrows on the dark feature cards (gold-deep on carbon is 2.60:1)")
f = find([".vl-mega", ":focus-visible"], r"outline-color")
if not f: errs.append("no .vl-mega :focus-visible rule setting outline-color: gold-deep")
elif spec(f) <= 2: errs.append(f"'{f}' does not beat .vl-on-dark :where(..):focus-visible (specificity {spec(f)} <= 2)")

pal = {c["slug"]: c["color"] for c in json.load(open(sys.argv[2]))["settings"]["color"]["palette"]}
def lum(h):
    h = h.lstrip("#"); ch = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    ch = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in ch]
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
a, b = sorted([lum(pal["gold-deep"]), lum(pal["ivory"])], reverse=True)
ratio = (a + 0.05) / (b + 0.05)
if ratio < 4.5: errs.append(f"gold-deep on ivory is {ratio:.2f}:1 (< 4.5)")
print("\n".join(errs))
PY
) || err "contrast script crashed"
[ -z "$out" ] || err "$out"

exit $fail
