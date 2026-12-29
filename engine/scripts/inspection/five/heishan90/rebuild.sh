#!/bin/bash
# SPDX-License-Identifier: GPL-3.0-only
# Run from engine/. The temporary source library and inspection grid are
# never installed. Set OUT to generate an independent verification copy.
set -euo pipefail
: "${WUSHAN_SCRATCH:?Use kw-wushan-task --qa -- /bin/bash scripts/inspection/five/heishan90/rebuild.sh}"
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
here=scripts/inspection/five/heishan90
scratch="$WUSHAN_SCRATCH"
out="${OUT:-.}"
blender_cmd=("${BLENDER:-blender}" -b -t 2 --factory-startup --disable-autoexec --python-exit-code 1
             --python-expr 'import sys; sys.dont_write_bytecode=True')
node --import tsx "$here/survey.mjs" "$scratch/survey.json"
"${blender_cmd[@]}" -P ../models/heishan_lane/build.py -- "$scratch/src" --campus-frame
"${blender_cmd[@]}" -P "$here/build.py" -- "$scratch" "$scratch/ready"
node --import tsx --input-type=module - "$scratch/ready" <<'JS'
import {inspectGLB} from './src/content/compiler.ts'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const path=process.argv[2]
const {asset,dups}=inspectGLB(path+'/public/models/heishan90.glb.gz')
const site=JSON.parse(readFileSync(path+'/scripts/inspection/five/heishan90/site.json'))
assert(!dups.size&&asset.triangles<450000&&asset.bytes<3200000)
assert.deepEqual(site.road.at(-1),site.entry)
assert(site.support.length>10000&&site.walls.length>650)
assert(site.support.every(([x,,z,a,,b,c,,d])=>(a-x)*(d-z)<(b-z)*(c-x)))
console.log(asset)
JS
for file in public/models/heishan90.glb.gz "$here/site.json"; do
  mkdir -p "$out/$(dirname "$file")"
  cp "$scratch/ready/$file" "$out/$file"
  cmp "$scratch/ready/$file" "$out/$file"
done
