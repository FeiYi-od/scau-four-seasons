#!/bin/sh
# SPDX-License-Identifier: MIT
set -eu
cd "$(dirname "$0")"
mkdir -p build renders
PY=${PYTHON:-python3}
"$PY" region.py
"$PY" design.py &
worker=$!
"$PY" landscape.py
wait "$worker"
