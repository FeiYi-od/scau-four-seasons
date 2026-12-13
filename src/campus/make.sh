#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
set -eu
cd "$(dirname "$0")"
blender -b -t 8 --factory-startup --python-exit-code 1 -P master.py
