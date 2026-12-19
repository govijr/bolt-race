#!/bin/bash
# Creates a fresh copy of the task for one agent: ./new-run.sh pikachu
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
name="${1:?usage: ./new-run.sh <name>}"
run="$here/runs/$name"
[ -e "$run" ] && { echo "$run already exists; remove it first" >&2; exit 1; }
mkdir -p "$here/runs"
cp -R "$here/template" "$run"
echo "Ready: $run"
