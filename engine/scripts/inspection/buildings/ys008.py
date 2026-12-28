# SPDX-License-Identifier: GPL-3.0-only
"""YS-008. Separate the signed south plaza and seat its existing plinth."""
from dataclasses import replace

import numpy as np

from .source import require


def fit(parts, ground, spec):
    """Apply after omit/omitParts and before Apron.build.

    6.0 includes three disjoint slabs. Only the middle one belongs to the
    entrance. The matching apron keeps the green row, its pedestrian opening
    and the front corner of tree 13701. No carriageway is part of this mesh.
    """
    require(spec["id"] == "YS-008" and spec["glb"]["sha256"] ==
            "5f404e266244b1fcc0b54e8e38e455f1f6108fde1b3387f4ee480df62de71dbe",
            "Review Shenyuan source and apron")
    by_key = {p.key: p for p in parts}
    court = by_key["6.0"]
    mid = court.triangles[:12]
    require(len(court.faces) == 36 and
            np.allclose(mid.min(axis=(0, 1)), [-34., -.85, 5.25], atol=1e-5) and
            np.allclose(mid.max(axis=(0, 1)), [34., .119, 16.1], atol=1e-5),
            "Source plaza bounds changed")
    by_key["6.0"] = replace(court, faces=court.faces[:12])

    # Check the registered toe over the full width, not only the centre
    # where the old yard dips by more than a metre.
    rim = np.column_stack((np.linspace(-31.935, 31.935, 321), np.full(321, 5.295)))
    room = .119-ground.measure(rim).max()
    require(.09 < room < .12, "Re-seat the rigid entrance against the mounted terrain")
    # A corner-only drop would expose the centre of the long foundation.
    # Use a buried datum per part, below every cell touching its skirt.
    # Only the old -0.85 m cut moves. All thresholds, stairs and glass stay put.
    for key in spec["foundation"]:
        part = by_key[key]
        p = part.position.copy()
        foot = np.abs(p[:, 1]+.85) < 1e-5
        require(foot.any() and np.all(p[:, 1] > -.851), "Unexpected base "+key)
        pairs = part.faces[foot[part.faces].sum(1) == 2]
        ends = p[pairs[foot[pairs]]].reshape(-1, 2, 3)
        # Along each edge the two-triangle bed can only change slope at
        # integer grid x, grid z or grid x+z. Evaluate those crossings too.
        samples = list(p[foot])
        for a, b in ends:
            uv = ((np.array([a, b])@ground.turn.T+ground.origin)[:, [0, 2]]-ground.base)/2
            for u, v in np.c_[uv, uv.sum(axis=1)].T:
                for j in range(int(np.floor(min(u, v)))+1, int(np.ceil(max(u, v)))):
                    samples.append(a+(b-a)*((j-u)/(v-u)))
        floor = ground.bed(np.array(samples)[:, [0, 2]])
        p[foot, 1] = min(-.85, floor.min()-.15)
        by_key[key] = replace(part, position=p)
    return list(by_key.values())
