#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Run from a clean copy. Stop before replacing a saved assembly.
set -eu
cd "$(dirname "$0")"
for part in F G H I J K L M N P Journey; do
  dest="build/Wushan_$part.blend"
  if [ -e "$dest" ]; then printf 'Existing output %s — please use a clean copy.\n' "$dest" >&2;exit 2;fi
done
export PYTHON="${PYTHON:-$PWD/.venv/bin/python}"
sh prepare.sh
"$PYTHON" verge.py
"$PYTHON" hinterland.py
BLEND=Wushan_F.blend sh make.sh
blender -b -t 5 build/Wushan_F.blend --python-exit-code 1 -P settle.py
blender -b -t 5 build/Wushan_G.blend --python-exit-code 1 -P finalize.py
blender -b -t 5 build/Wushan_H.blend --python-exit-code 1 -P unify.py
blender -b -t 4 build/Wushan_I.blend --python-exit-code 1 -P blossom.py
blender -b -t 4 build/Wushan_J.blend --python-exit-code 1 -P reframe.py
blender -b -t 4 build/Wushan_K.blend --python-exit-code 1 -P craft.py
blender -b -t 4 build/Wushan_L.blend --python-exit-code 1 -P joinery.py
blender -b -t 4 build/Wushan_M.blend --python-exit-code 1 -P campus24.py
blender -b -t 6 build/Wushan_N.blend --python-exit-code 1 -P afternoon24.py
blender -b -t 6 build/Wushan_P.blend --python-exit-code 1 -P verify24.py -P build/operation24.py
mkdir -p journey24/log
blender -b -t 6 build/Wushan_P.blend --python-exit-code 1 -P journey24/assemble.py
blender -b -t 6 build/Wushan_Journey.blend --python-exit-code 1 -P verify24.py -P journey24/prove.py
