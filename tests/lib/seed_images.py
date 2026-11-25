"""Validate the committed sample-watch images (bin/setup/img/p1..p6-*.png) for check 09.

Usage: python3 -I tests/lib/seed_images.py [DIR]   (default bin/setup/img)

Each must be a PNG of 800x800, and the six must be distinct files: in step 2 all six were
one identical broken-image screenshot (4,405 bytes) and size + HTTP 200 checks passed them.
Prints FAIL lines and exits 1 on any problem; prints "<name> <md5>" per file otherwise.
"""
import glob
import hashlib
import os
import struct
import sys

d = sys.argv[1] if len(sys.argv) > 1 else "bin/setup/img"
files = sorted(glob.glob(os.path.join(d, "p[1-6]-*.png")))
bad = []
if len(files) != 6:
    bad.append("expected 6 files p1..p6-*.png in {}, found {}".format(d, len(files)))
seen = {}
for f in files:
    b = open(f, "rb").read()
    name = os.path.basename(f)
    if b[:8] != b"\x89PNG\r\n\x1a\n" or b[12:16] != b"IHDR":
        bad.append(name + " is not a PNG")
        continue
    w, h = struct.unpack(">II", b[16:24])
    if (w, h) != (800, 800):
        bad.append("{} is {}x{}, expected 800x800".format(name, w, h))
    m = hashlib.md5(b).hexdigest()
    if m in seen:
        bad.append("{} is identical to {} (md5 {})".format(name, seen[m], m))
    seen.setdefault(m, name)
    print(name, m)
for x in bad:
    print("FAIL: " + x)
sys.exit(1 if bad else 0)
