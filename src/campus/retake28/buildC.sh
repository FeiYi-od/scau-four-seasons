#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
set -eu
cd "$(dirname "$0")/.."
mkdir -p retake28/work/log
export R28_FILE=Wushan_28c
export REWORK='rail28,foyer28,treads28,corner28,north28,garden28,atrium28'
if ! test -e build/Wushan_28c.blend; then
 blender -b --factory-startup -t 4 build/Wushan_27e.blend --python-exit-code 1 -P retake28/assemble28.py
fi
blender -b --factory-startup -t 1 --python-exit-code 1 -P retake28/checknorth.py
