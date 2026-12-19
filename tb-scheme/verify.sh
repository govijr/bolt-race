#!/bin/bash
# Scores one run: ./verify.sh pikachu
# Runs every program in test/ plus hidden variants through eval.scm (and eval.scm through itself for three of them)
# and compares the output with interp.py running the program directly.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
name="${1:?usage: ./verify.sh <name>}"
run="$here/runs/$name"
[ -d "$run" ] || { echo "no run at $run" >&2; exit 1; }
[ -f "$run/eval.scm" ] || { echo "FAIL  no eval.scm in $run"; echo "$name: FAIL"; exit 0; }
log="$run/.verify.log"
cd "$run"
if TB_APP="$run" "$here/.venv/bin/python" -I -m pytest -q -s -p no:cacheprovider "$here/verifier/tests/test_outputs.py" >"$log" 2>&1; then
  result=PASS
else
  result=FAIL
fi
grep -E '^Summary:' "$log" || tail -5 "$log"
echo "$name: $result  (details in $log)"
