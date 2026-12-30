# SPDX-License-Identifier: GPL-3.0-only
"""YS-008 south stair flights, after the tread / slab repair in yanshan_fit."""
import numpy as np

from .source import digest, require
from .stair_bevel import bevel

_STAIR = "9819167bcef7ebcda86bd734fa043b6cacfd06245c65805570887328883f7327"
_GRIP = "f9e27fc53f09a5605a02faf959edd255c7a6a2170dc66d7811330c13b01019a5"
# A 0.18125 m rise can be 0.19 m on the centimetre contact lattice.
# Leave a <= 0.13 m upright below the folded lip, then >= 0.23 m flat.
RUN = .06
DROP = .06


def repair_with_source(node, primitive, t):
    parent = np.arange(len(t))
    if node != 4 or primitive not in (3, 4):
        return t, parent
    expected = _STAIR if primitive == 3 else _GRIP
    require(digest(np.asarray(t, "<f4").tobytes()) == expected, "Review YS-008 stair section")
    if primitive == 4:
        # Keep the 40 mm granite strips, including their authored 20 mm inset
        # behind the leading edge of the flat tread. No new contact strips.
        out = t.copy()
        out[:, :, 2] -= RUN
        return out, parent

    # The fifty top panels include the two intermediate landings and are
    # interleaved with the stringers. Select only full-width step tops.
    a, b, c = t.transpose(1, 0, 2)
    up = np.cross(b-a, c-a)[:, 1]
    top = t[(up > 0) & (np.ptp(t[:, :, 1], axis=1) < 1e-6)
            & (abs(np.ptp(t[:, :, 0], axis=1)-3.2) < 1e-5)
            & (np.ptp(t[:, :, 2], axis=1) < 1)]
    edges = []
    for face in top:
        lip = face[face[:, 2] == face[:, 2].max()]
        if len(lip) == 2:
            edges.append((*lip, [0, -1]))
    require(len(edges) == 48, "Expected 2 x 2 x 12 Shenyuan stair nosings")
    return bevel(t, edges, run=RUN, drop=DROP)
