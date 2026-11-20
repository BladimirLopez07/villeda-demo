#!/usr/bin/env bash
# Check 01: design import (boards, canvas.json, blobs) is complete and intact.
set -euo pipefail
cd "$(dirname "$0")/../.."

fail=0
err() { echo "FAIL: $*"; fail=1; }

# Expected sha256 per canvas blob id (from the artifact's asset list).
EXPECTED="
  1ce67bdde6c672cd998188e0737fca01 2329b00bd97a1a06a4b7917334d1c89a1cec7b3acdd99126565f15c3c3d7a655
  82ac8e6f44a3b41a7609416312c40f61 f8ff38eb1fcbe40e010568c67824377e0dfe477fb25711500d174a1d79ff8ad7
  260bc889b8046514c68ffc8ecf777c0f f0900d343ad2e0c538fbf56e4ae3d5839d2b88f244d62867af6b2df1025e4053
  51549c45728f39f1b23fef71415a8d16 8a3047ed65041f3dc16752852191b31febda395b90020eb469458d509f9314cd
  18761f023c5ec82c5587a03fe963e734 2d82f7389cabb178973fc63f35cd8bd497c04f7e6229765a3b061104667d1a04
  8e667f6ed1a7605c21c0a7fe6c1ff660 eed0319c585f5182972fcf3c0b301c9b9e25ffaafb6250a1c08a55e5d52882db
  1340741b6b1e6289f9e5ea691d2f5f3c dea004d0a562b8b7a5202c4db24697b5deef874fec80b8520ea804ed693dde1e
  e3f6a47c89686b06b1c193d77a4dc166 8341bd277aa76e6054688fffa59ff3855b7c87c94afe8aca4a6fe123ee3378c6
  f878b94adc4344c004b32032bafa037d 6ed2b6d3eb44c9cf9b691e5978b04473fefcc12eaf72b1c36fcafe0ce34a1a06
  bab8f77a8092ee80cfbf9b8c397acb51 1b9c18d3df4b74d0be21643435f0215f851b0b6c6bf888c3c135f08a487dce9b
  c718e42c7a180b91143e3f7f41809799 b78effec7c033099065abf83c22e745495bbbe2d7eee8c1c73013bb135068667
  813e5bcf93fcae0122ca038ec9417bb1 ba93abdbd531f3e1611b7460e817c95f144a7da7d71c0bd6b054f76b498b4007
  a2c44a5b8524c9830cbf2d26af22083a 72847333aa6cce9ead57bd579d81168f34143391ad6ff80426dad03c1bcae16b
  e31c1df4e297ccba8ec1a50d8139da5e f26c05aea4c4dbe7f7c9d4a95d45729ed809a79eaff31355d337c469b75232db
  c3e99641356e98e9f9fb70a35e4d7cc8 65fd257b5b6ac9f119e9e044e9f7ea3a416bef7692fd7d7649fd8316b2e29584
  405a2833d19add0e171e5e470059e9b9 dd93c4c305cc3d5438e5b37b79edace931efc3efc78a59c6e7d6d987ac15335c
  44b675823bf6a6e60a30237675854fb4 b1443e23106a614e545d6e5786cbc9aa201ac4f53898a944f92c2a8514669365
  1d688453e8cfbc97523c3d725355855d 8e0bdeb82c05cac24a6c974fa05ad89d6ede5182ebd5ee3b53113137dd950c91
"

# 1. Boards and canvas.json
n=$(ls design/*.dc.html 2>/dev/null | wc -l | tr -d ' ')
[ "$n" -eq 40 ] || err "expected 40 design/*.dc.html files, found $n"
[ -f design/canvas.json ] || err "design/canvas.json is missing"

# 2. MANIFEST rows: file exists and hash matches the row
MANIFEST=assets/img/MANIFEST.tsv
[ -f "$MANIFEST" ] || { err "$MANIFEST is missing"; exit 1; }
while IFS=$'\t' read -r id file sha; do
  [ "$id" = "blob_id" ] && continue
  if [ ! -f "$file" ]; then err "MANIFEST file missing on disk: $file (blob $id)"; continue; fi
  actual=$(shasum -a 256 "$file" | awk '{print $1}')
  [ "$actual" = "$sha" ] || err "sha256 of $file is $actual, MANIFEST says $sha"
done < "$MANIFEST"

# 3. MANIFEST sha equals the expected value for every blob id
while read -r id sha; do
  [ -z "$id" ] && continue
  row=$(awk -F'\t' -v id="$id" '$1==id {print $3}' "$MANIFEST")
  if [ -z "$row" ]; then err "blob $id has no MANIFEST row"
  elif [ "$row" != "$sha" ]; then err "MANIFEST sha for $id is $row, expected $sha"; fi
done <<< "$EXPECTED"

# 4. Every /_blob/<id> referenced in design/*.html has a MANIFEST row
for id in $(grep -oh '/_blob/[0-9a-f]\{32\}' design/*.html | sed 's#/_blob/##' | sort -u); do
  awk -F'\t' -v id="$id" '$1==id {f=1} END {exit !f}' "$MANIFEST" || err "design references /_blob/$id but MANIFEST has no row"
done

[ "$fail" -eq 0 ] || exit 1
echo "01-import: all checks passed"
