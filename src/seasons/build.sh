#!/bin/zsh
# SPDX-License-Identifier: GPL-3.0-only
set -eu
cd "${0:A:h}"
blender -b --factory-startup -t 12 --python-exit-code 1 -P assemble.py
