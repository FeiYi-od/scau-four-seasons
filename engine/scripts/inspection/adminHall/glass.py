# SPDX-License-Identifier: GPL-3.0-only
"""Associate R11 glazing with signed WSP faces, including the open sashes."""
import numpy as np
from scipy.spatial import cKDTree


def corners(local, ink, band, source):
    tags = np.zeros(local.shape[:2], dtype=int)

    def label(indices, frame, center):
        # Compute the existing paneCorners seed from a chamber or bay.
        # Give both triangles UVs in the actual sash frame even when the
        # lower edge opens outwards by 40 cm. Never put glass behind it.
        distance = np.linalg.norm(local[indices, :, None, :]-frame[:, None, :, :], axis=-1)
        assert distance.min(2).max() < .004
        uv = distance.argmin(2)
        xx = np.floor((center[:, 0]-491.27)/4.9).astype(int)
        zz = np.floor((194.52-center[:, 1])/4.9).astype(int)
        yy = np.floor((center[:, 2]-1.45)/3.5).astype(int)
        seed = (xx*0x1f123bb5 ^ zz*0x42724e13 ^ yy*0x19497df1) & 0xffffffff
        tags[indices] = (1+seed % 63)[:, None]*4+uv
        assert set(map(tuple, uv)) == {(0, 1, 3), (0, 3, 2)}

    cells = np.r_[source['office'], source['atrium']][:, [0, 1, 3, 2]]
    panes = np.flatnonzero(np.isin(ink, [0x4d677206, 0x58788706, 0x6e879006]))
    err, ref = cKDTree(cells.reshape(-1, 3)).query(local[panes])
    assert err.max() < .004 and (np.ptp(ref//4, axis=1) == 0).all()
    ids = ref[:, 0]//4
    assert len(cells) == 810 and (np.bincount(ids) == 2).all()
    assert np.bincount(band[panes]).tolist() == [28, 1592]
    # Each glass11._window builds two partitions and a rear wall for its
    # six panels. Transoms and outward leaves belong to the same office.
    center = cells.mean(1)
    offices = center[:600].reshape(100, 6, 3)
    assert (np.ptp(offices, axis=1)[:, 0] < 1.36).all()
    assert (np.ptp(offices, axis=1)[:, 2] < .88).all()
    offices[:] = offices.mean(1)[:, None, :]
    label(panes, cells[ids], center[ids])

    # The 22 x 9 clerestory and the retained lower atrium share their
    # coating with the twelve letterbox lights over the portico.
    lights = np.flatnonzero((ink == 0x566e7406) & (band == 1))
    center = (local[lights].min(1)+local[lights].max(1))/2
    original = source['clerestory'].reshape(-1, 4, 3)
    err, ref = cKDTree(original.mean(1)).query(center)
    keep = err < .004
    assert keep.sum() == 2*(22*9+14*6)
    panel = original[ref[keep]]
    label(lights[keep], panel, panel.mean(1))
    # architecture.portico, pane(div=1), plane offset .106 m.
    xs = [x+(j-(n-1)/2)*.884 for x, n in ((-7.395, 3), (0, 6), (7.395, 3)) for j in range(n)]
    stops = np.array([[x, -21.001, 11.407] for x in xs])
    # This WSP placed the narrow glass 9 mm forward and lowered this
    # section with the graded portico. Verify both measured changes.
    err, ref = cKDTree(stops[:, :1]).query(center[~keep, :1])
    assert len(ref) == 24 and err.max() < .004 and (np.bincount(ref) == 2).all()
    shift = center[~keep]-stops[ref]
    assert abs(shift[:, 1]+.009).max() < .0001
    assert (shift[:, 2] < -.023).all() and (shift[:, 2] > -.031).all()
    portico = center[~keep, None, :]+np.array([[u, 0, v] for v in (-.721, .721) for u in (-.212, .212)])
    label(lights[~keep], portico, stops[ref])
    return tags
