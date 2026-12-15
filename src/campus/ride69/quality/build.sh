#!/bin/sh
# SPDX-License-Identifier: MIT
set -eu
cd "$(dirname "$0")"
export TMPDIR="$PWD"
clang++ -std=c++17 -O3 -Wall -Wextra -fPIC -shared contact68.cpp -o contact68.dylib
