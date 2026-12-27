# SPDX-License-Identifier: MIT
"""Recover the detached roof plant of the *old* 614119185 library annex.

From engine/, run python scripts/inspection/districts/info_louvers.py OUT.json.
The district builder and the client of the previous signed central layer read
the same runs. Neither changes the WSP, other buildings or collision records.
"""
import gzip
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
MANIFEST = ROOT / 'src/content/infoLouvers.json'


def roof_faces(ledger, record):
    """Give the original Ledger.replace ownership pass exact WSP faces."""
    return claimed_faces(ledger, record, MANIFEST, 'infobldg', '614119185', (-557, 25, -509, 50))


def claimed_faces(ledger, record, manifest, asset, parcel, bounds):
    packet = json.loads(manifest.read_bytes())
    if (ledger.atlas['geometry']['sha256'] != packet['geometry'] or
            record['glbSHA256'] != packet['model'] or record['asset'] != asset or
            str(record.get('parcel')) != parcel):
        raise ValueError('Check the replacement building and rebuild ' + manifest.name)
    blocks = {(page, chunk): (frag, first, count) for page, chunk, frag, first, count, *_
              in ledger.blocks_near(bounds)}
    rows = []
    for item in packet['spans']:
        fragment, base, count = blocks[item['page'], item['chunk']]
        first, n = item['first'], item['n']
        if ((fragment, count) != (item['fragment'], item['faces']) or
                not 0 <= first < first + n <= count):
            raise ValueError('Invalid roof fragment for ' + asset)
        rows.append(base + first + np.arange(n))
    return np.concatenate(rows)


def equipment(p, ink):
    # src/campus/{design.py,unify.py,roofwork.py}: housing() emits a separate
    # child "检修层 ｜ 614119185", missing from the original facade claims.
    # Use the library drawing frame. The boxes are constrained to the original
    # housings (including pipe tails), paint, height and all three corners.
    x, h, z = p.transpose(2, 0, 1)
    c, s = np.cos(np.deg2rad(11.73)), np.sin(np.deg2rad(11.73))
    u = (x + 496)*c - (z + 19)*s + 9.92
    v = -(x + 496)*s - (z + 19)*c
    boxes = []
    # For each service core, one dark backing and eight slats on each end.
    for mid, depth, width in [(-17.237, -48.384, 4.2), (-38.332, -49.746, 5.54),
                              (-54.641, -48.372, 4.2)]:
        for sign in (-1, 1):
            boxes.append((mid + sign*width/2, depth, .081, .844, 18.689, 19.771))
    for a, b in [(-27.890, -60.264), (-60.987, -51.218), (-45.518, -47.892), (-44.751, -43.818)]:
        boxes.append((a, b, .394, .394, 17.569, 18.46))
    for mid, n in [(-51.986, 3), (-41.591, 4)]:
        boxes.append((mid, -37.374, .78 + (n-1)*2.31/2, .94, 17.569, 18.906))
    keep = np.isin(ink, [0x28343700, 0xa6a59c00, 0xc8c8bd00, 0x887e7100,
                         0x58606100, 0x82908d00, 0xc3c1b700])
    group = np.full(len(h), -1)
    for i, (a, b, dx, dy, lo, hi) in enumerate(boxes):
        mask = (abs(u-a) < dx) & (abs(v-b) < dy) & (h >= lo) & (h <= hi)
        group[keep & mask.all(axis=1)] = i
    return group


def derive():
    sys.path.insert(0, str(ROOT / 'scripts'))
    from inspection.shells import signed_scene, scene_frames, unpack
    meta = json.loads((ROOT / 'content/campus/atlas.json').read_bytes())
    ref = next(r for r in meta['layers'] if r['path'] == 'campus/central.bin.gz')
    raw = (ROOT / 'public' / ref['path']).read_bytes()
    header = unpack(gzip.decompress(raw))[0]
    site = next(s for s in header['placements'] if s['site'] == 'center-info-building')
    model = hashlib.sha256((ROOT / 'public/models/infobldg.glb.gz').read_bytes()).hexdigest()
    if (hashlib.sha256(raw).hexdigest() != ref['sha256'] or
            header['geometry'] != meta['geometry']['sha256'] or site['asset'] != 'infobldg' or
            site['sha256'] != model or 'campus.plot.614119185.roof' not in site['retire']):
        raise ValueError('Mismatched library annex or its source roof')
    old = {(r['page'], r['chunk']): r for r in site['render']}
    blob = signed_scene(ROOT / 'public/campus', meta['geometry'])
    pages = {tuple(p[:3]): p for p in unpack(blob)[0]['pages']}
    runs, groups, bands = [], Counter(), Counter()
    for key, q, base, step, rgb, kind in scene_frames(blob):
        level, x, z, chunk = map(int, key.split('/'))
        page = pages[level, x, z]
        if not chunk:
            fragment = 0
        offset = fragment
        fragment += len(q)
        if page[4] > -509 or page[7] < -557 or page[6] > 50 or page[9] < 25:
            continue
        ink = np.ascontiguousarray(np.column_stack((rgb[:, 0], kind))).view('>u4').ravel()
        labels = equipment(base + q*step, ink)
        ids = np.flatnonzero(labels >= 0)
        if not len(ids):
            continue
        row = old.get((page[11], chunk))
        if row and any(((ids >= i) & (ids < i+n)).any() for i, n in row['drop']):
            raise ValueError('Already included in the central layer')
        if ids[-1] - ids[0] + 1 != len(ids):
            raise ValueError('Unexpected gaps in the equipment source')
        runs.append(dict(page=page[11], chunk=chunk, fragment=offset, faces=len(q),
                         first=int(ids[0]), n=len(ids)))
        groups.update(labels[ids])
        bands[level] += len(ids)
    if ([groups[i] for i in range(12)] != [108]*6 + [144]*4 + [2244, 2936] or
            bands != {0: 124, 1: 1028, 2: 5252} or len(runs) != 35):
        raise ValueError(('Unexpected equipment inventory', groups, bands))
    return dict(layer=ref['sha256'], geometry=header['geometry'], model=model, spans=runs)


if __name__ == '__main__':
    Path(sys.argv[1]).write_text(json.dumps(derive(), separators=(',', ':')) + '\n')
