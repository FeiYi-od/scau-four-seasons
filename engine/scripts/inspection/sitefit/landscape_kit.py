# SPDX-License-Identifier: MIT
"""Shared metre units, palette sources and plant IDs, also read by the client."""
from pathlib import Path
import json

KIT = json.loads((Path(__file__).resolve().parents[3]/'src/content/landscape-kit.json').read_bytes())
if (KIT['schema'], KIT['units'], KIT['up']) != (1, 'm', '+Y'):
    raise ValueError('Unknown landscape coordinate system')
SWATCHES = {r['channel']: r for r in KIT['finishes'] if 'channel' in r}
SWATCH = {SWATCHES[c]['map']: SWATCHES[c]['sha256'] for c in 'rgb'}
PAVING = {r['id']: (r['kind'], r['tone']) for r in KIT['finishes'] if 'kind' in r}
COVER = {r['id']: r['slot'] for r in KIT['groundcover']}
if sorted(COVER.values()) != list(range(len(KIT['groundcover']))):
    raise ValueError('Ambiguous planting slots')

# Keep physical categories and authoring codes separate from the visible dry tone.
STREETS = KIT['streets']
ASPHALT = STREETS['asphalt']
WALK = STREETS['walk']
if (ASPHALT['kind'], ASPHALT['deck'], WALK['kind']) != (5, 7, 0):
    raise ValueError('Unknown street material')
ROAD_CODES = tuple((int(tone,16) << 8) + ASPHALT['kind']
                   for tone in [ASPHALT['survey'], *ASPHALT['aliases']])
WALK_CODES = tuple(int(WALK[k],16) << 8 for k in ('concrete', 'trail', 'light'))
PAD_CODE = int(WALK['pavers'],16) << 8
if len(set(ROAD_CODES)) != len(ROAD_CODES):
    raise ValueError('Duplicate road aliases')
HARD_INKS = frozenset(f'{v:08x}' for v in (*ROAD_CODES,*WALK_CODES,PAD_CODE))
