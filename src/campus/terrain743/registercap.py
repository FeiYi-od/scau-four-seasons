# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import json
f=Path('model/extras.json')
d=json.loads(f.read_text());d['R74 · 盖板上覆土与门前场地']='backfill'
f.write_text(json.dumps(d,ensure_ascii=False,indent=1))
