#!/bin/sh
# SPDX-License-Identifier: MIT
set -eu
cd "$(dirname "$0")"
if test -e map.osm; then
  printf '%s\n' "Using the local OpenStreetMap snapshot"
  if test -f map.sha256; then shasum -a 256 -c map.sha256; else shasum -a 256 map.osm; fi
  exit
fi
curl -LsfS --max-time 30 -A 'SCAU-campus-planning/1.0' 'https://api.openstreetmap.org/api/0.6/map?bbox=113.337,23.152,113.369,23.171' -D map.headers -o map.osm
shasum -a 256 map.osm
