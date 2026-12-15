#!/bin/bash
# SPDX-License-Identifier: GPL-3.0-only
set -euo pipefail
cd "$(dirname "$0")"
export BAKE_ONLY66=1 SAVE66=1 GATE66=1 SKY66=2.25 SOFT66=1.18 GRADE66=base FILTER66=1.12 SHUTTER66=.22 FIXED66=1 RAND66=0 CRF66=11
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
if [ "$#" -eq 0 ]; then set -- lift clasp; fi
for id in "$@";do
 case "$id" in lift|clasp) ;; *) echo "Use lift or clasp" >&2; exit 2 ;; esac
 read -r tag zone shot n first last ev < <(awk -v id="$id" '$1==id{print $0}' shots67.tsv)
 test "$tag" = "$id"
 target="qa_$id"
 test ! -e "$target"
 if test "$id" = low;then export SHUTTER66=.135;else export SHUTTER66=.22;fi
 if "$B" -b --factory-startup --disable-autoexec -t 5 --python-exit-code 1 -P film66.py -- "$target" "$zone" "$shot" 1600 96 haze 120 "$ev" "$n" "$first" "$last" >"$target.log" 2>&1;then
 "$P" - "$target" <<'CHECK'
import sys,json,pathlib
doc=json.loads((pathlib.Path(sys.argv[1])/'shot.json').read_text())
q=doc['measurements']
assert doc['playback_max_m']<.002 and not doc['external_missing']
print(doc['tag'],doc['frames'],doc['playback_max_m'],q.get('cord_range_m'),q.get('speedbump',{}).get('width_m'),flush=True)
CHECK
 else echo "REJECTED $id";tail -11 "$target.log"|cut -c1-122;exit 1;fi
done
