#!/usr/bin/env python3
"""Assert stylesheet order in printed HTML: villeda-base first, then each given villeda style.

Usage: python3 -I tests/lib/style_order.py <label> <slug>... < styles.html
A slug matches <link id="<slug>-css"> or <style id="<slug>-inline-css"> (e.g. villeda-block-header, villeda-a11y).
Prints "FAIL: ..." lines; exit 1 if any.
"""
import re
import sys

label, slugs = sys.argv[1], sys.argv[2:]
html = sys.stdin.read()
fails = []


def pos(slug):
    hits = [m.start() for m in re.finditer(
        r"<(?:link|style)[^>]+id=['\"]" + re.escape(slug) + r"(?:-inline)?-css['\"]", html)]
    return min(hits) if hits else None


base = pos("villeda-base")
if base is None:
    fails.append(f"{label}: villeda-base stylesheet is not printed")
for slug in slugs:
    p = pos(slug)
    if p is None:
        fails.append(f"{label}: {slug} stylesheet is not printed")
    elif base is not None and p < base:
        fails.append(f"{label}: {slug} is printed before villeda-base")
if fails:
    print("\n".join("FAIL: " + f for f in fails))
    sys.exit(1)
