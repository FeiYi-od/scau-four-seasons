#!/bin/bash
# SPDX-License-Identifier: GPL-3.0-only
# From engine/, inside the project scratch wrapper. No modification of the
# installed survey or model. Compare both before accepting a new build.
set -euo pipefail
: "${WUSHAN_SCRATCH:?isolated working directory required}"
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1
d=scripts/inspection/five/sanjiao89
tmp="$WUSHAN_SCRATCH/sanjiao89"
mkdir "$tmp"
blender="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
font="${WUSHAN_CJK_FONT:-/System/Library/Fonts/STHeiti Medium.ttc}"
bg=( "$blender" --background --factory-startup --disable-autoexec -t 2 --python-exit-code 1 )
"${bg[@]}" -P ../models/sanjiao_service/build.py -- "$tmp/model" --font "$font"
"${bg[@]}" "$tmp/model/candidate.blend" -P "$d/extract.py" -- "$tmp/kiosk.npz"
node --import tsx "$d/survey.ts" "$tmp/survey.json"
"${PYTHON:-python3}" -B "$d/build.py" "$tmp/kiosk.npz" "$tmp/survey.json" "$tmp/out"
node "$d/verify.mjs" "$tmp/out/site.json" "$tmp/out/sanjiao89.glb.gz"
cmp "$tmp/out/site.json" "$d/site.json"
cmp "$tmp/out/sanjiao89.glb.gz" public/models/sanjiao89.glb.gz
