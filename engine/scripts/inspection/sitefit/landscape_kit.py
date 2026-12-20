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
