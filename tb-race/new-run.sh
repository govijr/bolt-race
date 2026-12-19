#!/bin/bash
# Creates a fresh copy of the 5 tasks for one agent: ./new-run.sh pikachu
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
name="${1:?usage: ./new-run.sh <name>}"
run="$here/runs/$name"
[ -e "$run" ] && { echo "$run already exists; remove it first" >&2; exit 1; }
mkdir -p "$here/runs"
cp -R "$here/template" "$run"
"$here/verifier/make-git-repo.sh" "$run/4-git/personal-site" "$here/template/4-git/resources/patch_files"
echo "Ready: $run"
echo "Start the agent in that folder and give it prompt.md"
