# SPDX-License-Identifier: GPL-3.0-only
"""Indexed source runs for src/view/detailSpans.ts. Input must be in WSP coordinates."""
import base64
import numpy as np


def payload(scene, frames, indices, host, palette, pages, tags, pos):
    face = scene.tris['face']
    ink = scene.tris['ink'].copy().view('>u4').ravel()
    spans, packed = [], bytearray()
    edges = (np.diff(scene.si[indices]) != 0) | (np.diff(face[indices]) != 1)
    for run in np.split(indices, np.flatnonzero(edges)+1):
        i = scene.si[run[0]]
        key, chunk, band, first, n, _ = scene.scene[i]
        _, x, y, z, q = frames[i]
        assert (band in (1, 2) and q == .0005) or (band == 0 and q == .002)
        if key not in pages:
            pages.append(key)
        cells = np.rint((pos[run].astype('d')-[x, y, z])/q).astype(int)
        assert abs(cells).max() <= 32767
        assert abs((cells*q+[x, y, z])-pos[run]).max() < .000032
        # The packet stores signed local coordinates only once per
        # material and a run-local triangle index in original face order.
        slot = np.repeat(np.searchsorted(palette, ink[run]), 3)+tags[run].ravel()*8
        nodes, ids = np.unique(np.c_[cells.reshape(-1, 3), slot], axis=0, return_inverse=True)
        assert len(nodes) < 32768
        packed.extend(nodes.astype('<i2').tobytes())
        packed.extend(ids.astype('<i2').tobytes())
        spans.append([pages.index(key), chunk, first, n, int(face[run[0]]), len(run), x, y, z, len(nodes), int(q*2000)])
    key, chunk, band, _, n, _ = scene.scene[host]
    assert band == 0
    return dict(host=key, chunk=chunk, frame=frames[host], spans=spans,
                data=base64.b64encode(packed).decode('ascii'))
