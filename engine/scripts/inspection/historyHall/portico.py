# SPDX-License-Identifier: GPL-3.0-only
"""Promote the six original WSP columns, keeping their native face IDs."""
import numpy as np
from scipy.spatial import cKDTree


def portico(scene, source, local, frames):
    # Only the four finishes used by landmarks.column, from both detail
    # bands. Check all three vertices against the independent Blender build.
    pigments = [0xd9b68600, 0xdfac5100, 0x9d464200, 0x42737200]
    colors = scene.tris['ink'].copy().view('>u4').ravel()
    candidates = np.flatnonzero(np.isin(colors, pigments) &
                                (abs(local[:, :, 0]).max(1) < 11) &
                                (abs(local[:, :, 1]+5.517).max(1) < 2))
    reference = source['columns']
    distance = cKDTree(reference).query(local[candidates])[0].max(1)
    chosen = candidates[distance < .012]
    # Three turned profiles, an impost and six bracket slabs per column.
    # Each capped sweep n x m contributes 2*n*m - 4 triangles.
    assert len(chosen) == 6*(196+116+124+7*12)
    assert cKDTree(local[chosen].reshape(-1, 3)).query(reference)[0].max() < .011
    for x in [-9.30, -6.535, -2.31, 2.31, 6.535, 9.30]:
        assert (abs(local[chosen, :, 0].mean(1)-x) < 1).sum() == 520
    assert (distance[distance >= .012] > .020).all()
    # The existing all-distance frame includes all six capitals. Resolve
    # its sandstone beam by size, height, colour and WSP ordinal.
    beam = np.flatnonzero((colors == pigments[0]) &
                          (abs(local[:, :, 0]).max(1) < 9.84) &
                          (abs(local[:, :, 1]+5.517).max(1) < .34) &
                          (np.ptp(local[:, :, 0], axis=1) > 19.64) &
                          (abs(local[:, :, 2]-7.545).max(1) < .35))
    assert len(beam) == 8 and len(set(scene.si[beam])) == 1
    host, slot, band, _, total, _ = scene.scene[scene.si[beam[0]]]
    assert band == 0
    _, x, y, z, q = frames[scene.si[beam[0]]]
    assert q == .001
    shift = np.array([x, y, z])
    points = scene.tris['p'][chosen].astype('d')
    encoded = np.rint((points-shift)*2000).astype(int)
    assert abs((encoded*.0005+shift)-points).max() < .000032
    # Share a corner only between faces that use the same material. The
    # render child is indexed, although its WSP source table is not.
    rgba = np.broadcast_to((colors[chosen] >> 8)[:, None, None], (len(chosen), 3, 1))
    nodes, index = np.unique(np.concatenate([encoded, rgba], axis=2).reshape(-1, 4),
                             axis=0, return_inverse=True)
    pages, spans = [], []
    totals = [0, 0, 0]
    blocks, faces = scene.si[chosen], scene.tris['face'][chosen]
    cut = np.flatnonzero((np.diff(blocks) != 0) | (np.diff(faces) != 1))+1
    for group in np.split(chosen, cut):
        k = scene.si[group[0]]
        key, chunk, level, fragment, count, _ = scene.scene[k]
        assert level in (1, 2) and frames[k][4] == .0005
        if key not in pages:
            pages.append(key)
        totals[level] += len(group)
        spans.append([pages.index(key), chunk, fragment, count, int(scene.tris['face'][group[0]]), len(group)])
    assert totals == [0, 624, 2496] and len(pages) == 2
    return dict(host=host, chunk=slot, count=total, origin=shift.tolist(),
                pages=pages, spans=spans, nodes=nodes.ravel().tolist(), indices=index.ravel().tolist())
