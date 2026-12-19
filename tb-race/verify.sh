#!/bin/bash
# Scores one run: ./verify.sh pikachu
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
name="${1:?usage: ./verify.sh <name>}"
run="$here/runs/$name"
[ -d "$run" ] || { echo "no run at $run" >&2; exit 1; }
py="$here/.venv/bin/python"
export TB_PATCH="$here/template/4-git/resources/patch_files" CUDA_VISIBLE_DEVICES=""
score=0
for t in 1-access-logs:test_1_access_logs 2-temperatures:test_2_temperatures 3-countdown:test_3_countdown \
         4-git:test_4_git 5-maximal-square:test_5_maximal_square; do
  dir="${t%%:*}"; test="${t##*:}"
  log="$run/.verify-$dir.log"
  if TB_APP="$run/$dir" "$py" -I -m pytest -q -p no:cacheprovider -s "$here/verifier/tests/$test.py" >"$log" 2>&1; then
    echo "PASS  $dir"; score=$((score + 1))
  else
    echo "FAIL  $dir  (see $log)"
  fi
  [ "$dir" = 5-maximal-square ] && grep -E "faster|ms/call" "$log" | sed 's/^/      /'
done
echo "$name: $score/5"
