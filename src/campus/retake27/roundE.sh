#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
set -eu
cd "$(dirname "$0")/.."
export R27_FILE=Wushan_27e REWORK=plumage27,veil27,focus27,seats27,filaments27,tips27 PROBE_SET=u WIDTH=3840 SAMPLES=24
export PASSES='B12:0:1280:12,B12:60:1280:12,12,13;41,C43:107;C11:100;22'
python3 retake27/batch27.py
blender -b --factory-startup -t 1 --python-exit-code 1 -P retake27/rackcheck27.py
