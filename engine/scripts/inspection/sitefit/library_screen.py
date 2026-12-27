# SPDX-License-Identifier: GPL-3.0-only
"""Preserve the main library's south screen across WSP distance bands.

From engine/ with an empty work directory:
  node_modules/.bin/tsx scripts/inspection/sitefit/capture.ts "$out/site" -582 -122 -407 68 .5 --authoring
  python3 -B scripts/inspection/sitefit/library_screen.py "$out/site" "$out/screen.json"
  cmp "$out/screen.json" src/view/libraryScreen.json
  node_modules/.bin/tsx --test tests/library-screen.test.ts
"""
import argparse
import json
from pathlib import Path

import numpy as np

from detail_spans import payload
from section import Section

WALL, GLASS, BAR = 0x70383000, 0x667f8806, 0xe8e4d900


def pane_tags(points, panes):
    # Match paneCorners on these rectangular lights, including the native
    # 14 cm cutoff. Quantisation puts some on either side of it. Preserve
    # the untagged finish on narrow panes, the UVs and bay seeds on wider ones.
    tags = np.zeros(points.shape[:2], dtype=int)
    rect = points[panes]
    extent = np.ptp(rect, axis=1)
    width = np.hypot(extent[:, 0], extent[:, 2])
    assert np.all((width > .138) & (width < .142))
    indices = panes[width >= .14]
    assert len(indices) == 40
    v = points[indices]
    centre = (v.min(1)+v.max(1))*.5
    x, y, z = np.floor(centre/[4.9, 3.5, 4.9]).astype(int).T
    seed = (x*0x1f123bb5 ^ z*0x42724e13 ^ y*0x19497df1) & 0xffffffff
    tags[indices] = (1+seed % 63)[:, None]*4 + (v[:, :, 0] > centre[:, 0:1]) + 2*(v[:, :, 1] > centre[:, 1:2])
    return tags


def canopy(scene, ink, band, along, depth, h):
    # src/campus/libdetail.py:lobby. Black fascia at 19.463+.27/2
    # covers the top of the flashing at 17.51+4.15/2 by 13 mm.
    # Mark just its two front triangles and the upper two bevels.
    strip = (band == 0) & (np.ptp(along, axis=1) > 23)
    fascia = strip & (ink == 0x31353800) & (abs(depth-19.598) < .001).all(1)
    base = strip & (ink == 0xb3b1a900) & (abs(depth-19.585) < .001).all(1)
    bevel = strip & (ink == 0xb3b1a900) & (abs(depth-19.580) < .006).all(1)
    bevel &= (h.min(1) >= 12.545) & (h.max(1) <= 12.555)
    assert fascia.sum() == base.sum() == 2 and bevel.sum() == 4
    assert along[fascia].min() < along[base].min() and along[fascia].max() > along[base].max()
    delta = depth[fascia].mean()-depth[base].mean()
    # The signed 2 mm export grid leaves a 12.36 mm mean clearance.
    assert .0123 < delta < .0124
    indices = np.flatnonzero(base | bevel)
    page, chunk, _, _, count, _ = scene.scene[scene.si[indices[0]]]
    assert np.ptp(scene.si[indices]) == 0
    spans = []
    for face in scene.tris['face'][indices].tolist():
        if spans and spans[-1][2]+spans[-1][3] == face:
            spans[-1][3] += 1
        else:
            spans.append([chunk, count, face, 1])
    return dict(id='library.canopy.flashing', clearanceMm=round(delta*1000),
                source=scene.meta['source']+':src/campus/libdetail.py#lobby', pages={page: spans})


def build(folder):
    scene = Section(folder)
    frames = json.loads((folder/'fragment-frames.json').read_bytes())
    assert frames['geometry'] == scene.meta['geometry']
    band = np.array([row[2] for row in scene.scene])[scene.si]
    ink = scene.tris['ink'].copy().view('>u4').ravel()
    p = np.rint(scene.tris['p'].astype('d')*2000)/2000
    # Inverse of src/campus/libdetail.py:world for plot 614119184. Work
    # in the shipped south facade, including its newer recessed windows.
    a = np.deg2rad(11.73)
    x, h, z = p.transpose(2, 0, 1)
    along = (x+496)*np.cos(a)-(z+19)*np.sin(a)+9.92
    depth = (x+496)*np.sin(a)+(z+19)*np.cos(a)
    centre = (abs(along) < 10.65).all(1)
    outside = centre & (ink == WALL) & (abs(depth-14.898) < .003).all(1)
    assert np.bincount(band[outside]).tolist() == [80, 196]
    wall = outside & (band == 1)
    # Upper and lower slit windows with the corresponding 16 cm deep
    # reveals. Without the jambs an oblique view exposes overlapping backs.
    openings = ((h.min(1) == 13.507) & (h.max(1) == 16.143) |
                (h.min(1) == 16.677) & (h.max(1) == 19.877))
    glass = centre & openings & (ink == GLASS) & (abs(depth-14.695) < .003).all(1)
    returns = centre & openings & (ink == WALL) & (np.ptp(along, axis=1) < .003)
    returns &= (abs(depth.min(1)-14.734) < .002) & (abs(depth.max(1)-14.893) < .002)
    assert glass.sum() == 76 and returns.sum() == 304
    # The other half of the returns are the ends of abutting wall
    # sections, including coincident, opposed faces. Leave those in L1.
    jambs = np.zeros(len(p), dtype=bool)
    for low in (13.507, 16.677):
        row = h.min(1) == low
        lights = along[row & glass]
        sides = np.flatnonzero(row & returns)
        edge = along[sides].mean(1)
        for left, right in zip(np.sort(lights.min(1))[::2], np.sort(lights.max(1))[::2], strict=True):
            assert .138 < right-left < .142
            for x in (left-.004, right+.004):
                pair = sides[abs(edge-x) < .003]
                assert len(pair) == 2 and not jambs[pair].any()
                jambs[pair] = True
    assert jambs.sum() == 2*19*2*2
    # Nineteen horizontal bars on each of the six lateral bays. The
    # centre run and vertical members are already in the wall band.
    bars = (ink == BAR) & (abs(depth-15.272) < .0015).all(1) & (band == 1)
    assert bars.sum() == 228
    for side in (-1, 1):
        for left, right in ((6.38, 10.55), (11.44, 13.21), (13.66, 15.36)):
            bay = bars & (abs((side*along).min(1)-left) < .015) & (abs((side*along).max(1)-right) < .015)
            levels = (h[bay].min(1)+h[bay].max(1))*.5
            expected = np.linspace(12.31 if left < 11 else 12.07, 22.42, 19)
            assert np.max(abs(np.sort(levels)-expected.repeat(2))) < .001
    selected = np.flatnonzero(wall | jambs | glass | bars)
    assert len(selected) == 652 and (band[selected] == 1).all()
    assert np.array_equal(p[selected].astype('f4'), scene.tris['p'][selected])
    # Follow the existing upper wall, keeping each original source address.
    host = np.bincount(scene.si[outside & (band == 0)]).argmax()
    pages, palette = [], sorted([WALL, GLASS, BAR])
    tags = pane_tags(p, np.flatnonzero(glass))
    batch = payload(scene, frames['frames'], selected, host, palette, pages, tags, p)
    assert len(pages) == 3
    return dict(geometry=frames['geometry'], palette=palette, pages=pages, hosts=[batch],
                backings=[canopy(scene, ink, band, along, depth, h)])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('capture', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(build(args.capture), separators=(',', ':'))+'\n')
