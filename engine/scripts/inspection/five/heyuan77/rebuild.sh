#!/bin/bash
# SPDX-License-Identifier: GPL-3.0-only
# From engine/, in an isolated task. Leave the checked-in files untouched.
set -eu
: "${WUSHAN_SCRATCH:?Run in kw-wushan-task or an isolated build directory}"
src=scripts/inspection/five/heyuan77
out="$WUSHAN_SCRATCH/heyuan77"
mkdir -p "$out/public/models"
node --import tsx "$src/terrain.mjs" "$out/terrain.json"
HOME="$out" BLENDER_USER_RESOURCES="$out" BLENDER_USER_CONFIG="$out" \
  "${BLENDER:-blender}" --factory-startup --disable-autoexec --background --offline-mode \
  -t 2 --python-exit-code 1 -P "$src/extract.py" -- "$out"
"${PYTHON:-python3}" -IB "$src/bake.py" "$out" "$out" "$out"
mv "$out/heyuan77.glb.gz" "$out/public/models/"
cmp "$out/public/models/heyuan77.glb.gz" public/models/heyuan77.glb.gz
cmp "$out/site.json" "$src/site.json"
"${PYTHON:-python3}" -IB "$src/verify.py"
