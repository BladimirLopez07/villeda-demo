#!/usr/bin/env bash
# Runs every tests/checks/*.sh in sort order, from the project root.
cd "$(dirname "$0")/.."
failed=0
for f in $(ls tests/checks/*.sh | sort); do
  name=$(basename "$f" .sh)
  if out=$(bash "$f" 2>&1); then
    echo "PASS $name"
  else
    echo "FAIL $name"
    echo "$out" | sed 's/^/  /'
    failed=1
  fi
done
exit $failed
