# SPDX-License-Identifier: GPL-3.0-only
"""Lift the intact administrative hall faces out of fine-only WSP bands.
Use the full-detail authoring survey. Do not decimate or resample its points.
"""
import json
import sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from glass import corners
from seams import seams
from layers import backings

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'sitefit'))
from section import Section
from detail_spans import payload

TILE, FASCIA, LINING = 0x32614a02, 0xd6cfbb00, 0xe9e5d800


def roofs(local, ink, band, source):
    tile = np.flatnonzero(ink == TILE)
    # Blender X,Y are unaffected by vertical terrain fitting. Match each
    # retained course vertex to the original sheet AND check its height.
    # In the WSP the two outer pavilions follow a graded entrance. Use
    # their actual Y ordinates throughout, never a rigid re-projection.
    owners = []
    for j, (x, y, z, w, d, h, ridge, flare) in enumerate(source['covers']):
        start, end = source['starts'][j:j+2]
        centers = local[tile].mean(1)
        inside = ((abs(centers[:, 0]-x) <= w/2) & (abs(centers[:, 1]-y) <= d/2) &
                  (centers[:, 2] > z-.65) & (centers[:, 2] < z+h+.005))
        pick = tile[inside]
        assert len(pick) == 304
        v = local[pick]
        tree = cKDTree(source['points'][start:end, :2])
        assert tree.query(v[:, :, :2])[0].max() < .004
        a, b, u = w/2, d/2, ridge/2
        dx, dy, dz = abs(v[:, :, 0]-x), abs(v[:, :, 1]-y), v[:, :, 2]-z
        t = np.minimum((a-dx)/(a-u), 1-dy/b)
        diff = dz-(h*(.62*t+.38*t*t)+flare*(dx*dy/(a*b))**6)
        assert diff.max() < .005 and diff.min() > (-.62 if abs(x) > 50 else -.035)
        # All four hips and every course together have the plan area of
        # the original eaves. Reject a partial survey or a second sheet.
        plan = np.cross(v[:, 1]-v[:, 0], v[:, 2]-v[:, 0])[:, 2]*.5
        assert (plan > 0).all() and abs(plan.sum()-w*d) < .08
        print('cover', x, y, np.bincount(band[pick], minlength=3),
              'missing m2', round(float(plan[band[pick] > 0].sum()), 3))
        owners.extend(pick)
    assert len(set(owners)) == 8*304
    top = local[owners].reshape(-1, 3)
    bottom = top-[0, 0, .29]  # architecture.roof, non-gate fascia

    def part(color, reference, expected):
        ids = np.flatnonzero(ink == color)
        error = cKDTree(reference).query(local[ids])[0].max(1)
        selected = ids[error < .004]
        assert (error[error >= .004] > .1).all()
        assert np.bincount(band[selected], minlength=3).tolist() == expected
        return selected

    lining = part(LINING, bottom, [1465, 831, 136])
    edge = part(FASCIA, np.r_[bottom, top], [80, 432, 0])
    assert np.bincount(band[owners]).tolist() == [1465, 831, 136]
    assert cKDTree(local[lining].reshape(-1, 3)).query(bottom)[0].max() < .004
    return np.array(owners), np.r_[owners, lining, edge]


def build(folder, source):
    scene = Section(folder)
    frame = json.loads((folder/'fragment-frames.json').read_bytes())
    frames = frame['frames']
    p = scene.tris['p'].astype('d')
    local = np.stack([p[:, :, 0]+491.27, 194.52-p[:, :, 2], p[:, :, 1]+1.45], axis=2)
    ink = scene.tris['ink'].copy().view('>u4').ravel()
    band = np.array([r[2] for r in scene.scene])[scene.si]
    tile, sheets = roofs(local, ink, band, source)
    selected = np.sort(sheets[band[sheets] != 0])
    assert len(np.unique(selected)) == len(selected) == 2366
    join = seams(scene, frames, sheets, p)
    tags = corners(local, ink, band, source)
    glass = np.flatnonzero(tags[:, 0])
    assert len(glass) == 2208
    selected = np.sort(np.r_[selected, glass])
    # Attach to the dominant roof fragment in each all-distance campus
    # page. The host stays a native WSP mesh with its own parent mapping.
    permanent = tile[band[tile] == 0]
    keys = sorted(set(scene.scene[i][0] for i in scene.si[permanent]))
    assert len(keys) == 2
    palette = sorted(map(int, set(ink[selected])))
    assert len(palette) <= 8
    pages, hosts = [], []
    west = p[selected, :, 0].mean(1) < -512
    for is_west, use in ((True, west), (False, ~west)):
        rows = permanent[(p[permanent, :, 0].mean(1) < -512) == is_west]
        host = np.bincount(scene.si[rows]).argmax()
        hosts.append(payload(scene, frames, selected[use], host, palette, pages, tags, p))
    assert {r['host'] for r in hosts} == set(keys)
    return (dict(geometry=frame['geometry'], palette=palette, pages=pages, hosts=hosts),
            dict(geometry=frame['geometry'], pages=join),
            backings(scene, frame['geometry'], p, ink, band))


if __name__ == '__main__':
    folder, source, out = map(Path, sys.argv[1:])
    out.mkdir(parents=True, exist_ok=True)
    packet, weld, levels = build(folder, np.load(source))
    for key, content in [('index', packet), ('seams', weld), ('layers', levels)]:
        (out/(key+'.json')).write_text(json.dumps(content, separators=(',', ':'))+'\n')
