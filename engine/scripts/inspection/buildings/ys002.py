# SPDX-License-Identifier: GPL-3.0-only
"""YS-002. Fit the first granite tread after the GLB crop and before Apron.build."""
from dataclasses import replace

import numpy as np

from .aprons import flat, oriented
from .source import require


def fit(parts, ground, spec):
    """R04 / site_ground.py:160–178. Retain the 0.94 width and 0.50 m depth.
    The installed grade rises outwards. The other four lower treads are buried.
    Do not translate the portico, extend the pad onto the road or alter the bed.
    """
    require(spec["id"] == "YS-002" and spec["glb"]["sha256"] ==
            "0ff567e38f187e461be4b8185da504540b427cba19e2bfcde84c6826c89b4ceb",
            "Re-survey the horticulture entrance")
    floor = next(q for q in parts if q.key == "22.0")
    lip = floor.triangles[24:26]
    a, b = lip[1, 2], lip[0, 2]
    span = b - a
    width = np.linalg.norm(span)
    require(abs(width-8.104) < .002 and np.allclose([a[1], b[1]], .05, atol=1e-5),
            "Source vestibule lip changed")
    axis = span[[0, 2]]/width
    normal = np.array([-axis[1], axis[0]])
    require(np.dot(normal, spec["approach"][3:]) > .99999, "Inverted entrance")
    rim = a[[0, 2]] + np.linspace(.03, .97, 21)[:, None]*span[[0, 2]]
    toe = rim + .50*normal
    # The two ends of 22.0 and the 21 tread samples snap separately to cm.
    rim -= .012*normal  # tuck the 30 mm lower edge inside the sill, not the floor
    # The inner 30 mm reveal is the original threshold. The edge meets
    # surveyed paving with a short, visible granite return. Both strips share
    # vertices, and the back joins the existing riser without a doubled wall.
    outer_y = ground.measure(toe) + .045
    xyz = np.vstack((np.c_[rim[:, 0], np.full(len(rim), .02), rim[:, 1]],
                     np.c_[toe[:, 0], outer_y, toe[:, 1]]))
    n = len(rim)
    j = np.arange(n-1)
    faces = np.vstack((np.c_[j, j+1, j+n], np.c_[j+n, j+1, j+n+1]))
    slopes = oriented(xyz, faces)
    require(np.all(np.linalg.norm(slopes[:, [0, 2]], axis=1) < .60*slopes[:, 1]),
            "Tread cannot fit current crossfall")
    weights = np.array([(i, j, 12-i-j) for i in range(13) for j in range(13-i)])/12
    check = (weights @ xyz[faces]).reshape(-1, 3)
    clearance = check[:, 1]-ground.measure(check[:, [0, 2]])
    require(clearance.min() > .014 and np.max(outer_y-ground.bed(toe)) < .085,
            "Recheck toe-in and intervening ground before use")
    tread = flat(floor, xyz[faces], "floor.granite", floor.name + " · 西北门首级")
    edge = np.r_[0, np.arange(n, 2*n), n-1]
    upper = xyz[edge]
    lower = upper.copy()
    lower[:, 1] = ground.bed(upper[:, [0, 2]])-.12
    sides = np.vstack([np.stack(row, axis=1) for row in
                       [(upper[:-1], upper[1:], lower[:-1]), (lower[:-1], upper[1:], lower[1:])]])
    trim = flat(floor, sides, "edge", floor.name + " · 首级收口")
    return [*parts, replace(tread, primitive="0.forestep"), replace(trim, primitive="0.return")]
