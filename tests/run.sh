#!/usr/bin/env bash
# Runs every tests/checks/*.sh in sort order, from the project root.
cd "$(dirname "$0")/.."
failed=0
for f in $(ls tests/checks/*.sh | sort); do
  name=$(basename "$f" .sh)
  if out=$(bash "$f" 2>&1); then
    echo "PASS $name"
    echo "$out" | grep '^note:' | sed 's/^/  /'   # e.g. a network retry in check 12: visible even when the check passes
  else
    echo "FAIL $name"
    echo "$out" | sed 's/^/  /'
    failed=1
  fi
done
exit $failed
