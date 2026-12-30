# SPDX-License-Identifier: GPL-3.0-only
"""From engine/: python -IB scripts/inspection/five/retire/withdraw.py [--write]

Use the signed, unedited campus survey. Source ordinals precede footprint,
road and streaming edits. Never use the new building's bounding box as a cut.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[3]
sys.path[:0] = [str(ENGINE/'scripts'), str(ENGINE/'scripts/campus')]
from common import DATUM
from inspection.buildings.legacy_equipment import equipment
from inspection.buildings.legacy_steps import _contacts, _mesh, _no_foreign, entrance_accessories
from inspection.exteriors.plots import Survey

# code, plot, R74.4 door rows, counts (shell + fittings, shell contacts,
# entrance accessories, paired walls, grille faces, footing faces, footing
# contacts), SHA-256 of sorted source ordinals on the pinned Survey.
SITES = {
    'house15': ('LS-013', '383469181', [170, 171], (928, 200, 1100, 100, 0, 230, 104),
                'c61d744961e1fde831a7e53833d00d7de5a68b895d5bf16b06664228e5ab4e36'),
    'heyuan77': ('QN-006', '205491391', [143, 144, 145, 146], (4662, 814, 368, 112, 32, 340, 5),
                 'a0fe84ff0a396f38df4816ccc47880d6d2862f2c035bcdb426dd2e59a3137c57'),
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def footings(survey, plot, base):
    # src/campus/terrain744/footings.py:walls uses two mitred rings, recorded
    # in ENU. Only the surviving .102 m facing beams are in this WSP. Check
    # all three corners against the actual parcel outline, not the old Blender
    # triangle counts (those include buried components absent from this map).
    shape = sh.Polygon(plot['shape'][0][0])
    bounds = np.array([shape.bounds]) + [-2, -2, 2, 2]
    ids, triangles, paint = _mesh(survey, bounds)
    h = base - DATUM - .113 - .062
    candidates = (paint == 0x7e776a29) & (abs(triangles[:, :, 1].max(1) - h) < .002)
    ids, triangles = ids[candidates], triangles[candidates]
    outer = shape.buffer(.841, join_style=2, mitre_limit=1.55)
    inner = shape.buffer(.270, join_style=2, mitre_limit=1.55)
    edges = outer.difference(inner).boundary
    dist = sh.distance(sh.points(triangles[:, :, [0, 2]]), edges)
    # Half beam width plus <4 mm total source and WSP quantisation.
    keep = dist.max(1) <= .055
    ids, triangles = ids[keep], triangles[keep]
    # Existing contacts project one corner and quantise to centimetres.
    # Match all three positions in that encoding, retaining unmatched neighbours.
    walls = _contacts(survey, bounds, triangles, np.ones(len(ids), dtype=np.int64))
    return ids, walls


def derive(survey, key, plot):
    code, parcel, doors, counts, seal = SITES[key]
    host = 'campus.plot.' + parcel
    require(plot['id'] == host and code in plot['inventory'], 'Unexpected plot '+key)
    entries = [e for e in survey.entries if e['key'] == parcel and e['status'] == 'exterior']
    require([e['row'] for e in entries] == doors and len({e['base'] for e in entries}) == 1,
            'Review legacy entrances '+key)
    owned, contacts = [survey.owners.claims(host, channel) for channel in ('mesh', 'contact')]
    treads, stairs = entrance_accessories(survey, parcel)
    grilles = equipment(survey, dict(id=code, parcel=parcel))
    facing, piers = footings(survey, plot, entries[0]['base'])
    actual = tuple(map(len, (owned, contacts, treads, stairs, grilles, facing, piers)))
    require(actual == counts, f'Review legacy geometry {key}: {actual}')
    faces = np.unique(np.concatenate((owned, treads, grilles, facing)))
    walls = np.unique(np.concatenate((contacts, stairs, piers)))
    _no_foreign(survey, host, 'mesh', faces)
    _no_foreign(survey, host, 'contact', walls)
    signature = hashlib.sha256(faces.astype('<u4').tobytes() + walls.astype('<u4').tobytes()).hexdigest()
    require(signature == seal, f'Review original IDs {key}: {signature}')
    # Survey.mount also binds the old entry supports and retires the
    # architecture roof + roof-edge contacts by component. The five layer
    # supplies the replacement model digest and architecture parent digest.
    cut = survey.mount(parcel, key, dict(asset=key, sha256=''), faces, walls, {}, [])
    return {k: cut[k] for k in ('retire', 'physical', 'render')}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--write', action='store_true', help='Regenerate only the two SiteCut fragments')
    opts = ap.parse_args()
    survey = Survey(ENGINE)
    plots = {p['key']: p for p in json.loads((ENGINE/'content/campus/plots.json').read_bytes())}
    for key, (_, parcel, *_) in SITES.items():
        cut = derive(survey, key, plots[parcel])
        path = HERE / (key+'.json')
        data = (json.dumps(cut, separators=(',', ':'))+'\n').encode()
        if opts.write:
            path.write_bytes(data)
        require(path.read_bytes() == data, f'Stale retirement {key}')
        print(key, *(sum(n for row in cut[k] for _, n in row['drop']) for k in ('render', 'physical')),
              hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    main()
