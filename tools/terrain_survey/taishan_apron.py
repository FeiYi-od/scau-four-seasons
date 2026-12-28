# SPDX-License-Identifier: GPL-3.0-only
"""Join the East Court's south lip to the east wheel track on Taishan 1st Road.

The kerb and the two asphalt faces are separate surfaces in R74.3. The
concrete ends at z=622.84. An unrefined triangle to its south drops a
tyre 105 mm onto the bank, even though the road continues past the slab.
Keep the same owner and contact page. No terrain samples are displaced.
"""

from itertools import pairwise

import numpy as np
from historic_steps import strip

PAGE = "595642edea0d8482"
ROAD = [121, 123, 119, 5]
# Source millimetres before teaching_court.street_skin moves the buried
# asphalt. The two fragments use different WSP quantisation.
SOURCE = [
    (
        18,
        31104,
        901,
        [136, 136, 130, 0],
        [
            [806580, -844, 622856],
            [822980, -844, 622856],
            [822980, -844, 622824],
        ],
    ),
    (
        18,
        31104,
        522,
        ROAD,
        [
            [820900, -934, 620500],
            [820600, -912, 624000],
            [821300, -1022, 622700],
        ],
    ),
    (
        20,
        32987,
        165,
        ROAD,
        [
            [821300, -1170, 628500],
            [821300, -1023, 622700],
            [820600, -911, 624000],
        ],
    ),
]


def _flat(edges, depths):
    out = []
    for a, b in pairwise(edges):
        strip(out, [[a, -0.836, z] for z in depths], [[b, -0.836, z] for z in depths])
    return out


def fit(site, mesh):
    """Replace only the last, coplanar subdivision on contact page 25.19."""
    old = _flat([806.76, 814, 821.48, 822.98], [608, 615.42, 622.84])
    if len(mesh) != 424 or not np.array_equal(mesh[-12:], old):
        raise ValueError("changed south edge of East Court")
    for chunk, fragment, face, ink, expected in SOURCE:
        _, pos = site.face([PAGE, chunk, fragment, face])
        row = site.faces[pos]
        mm = np.rint(row["p"].astype(float) * 1000)
        if not np.array_equal(row["ink"], ink) or not np.array_equal(mm, expected):
            raise ValueError(f"changed Taishan road at {chunk}/{face}")

    # Keep both ends of the original slab in this single 32 m tile. Two
    # interior cuts had no change in slope. Reuse their eight triangles
    # for the shoulder instead of changing the offsets of later pages.
    flat = _flat([806.76, 821.48, 822.98], [608, 622.84])
    # Ring in cm. Its north edge starts where the support meets the lip.
    # End the taper at the kerb's outer arris (622.856), off the shared
    # straight lip. On the exact Float32 edge a lower corner at 622.84
    # would incorrectly expose two standing heights on the same XZ.
    # The other edges track the two existing bed cells. Split exactly on
    # their diagonal at (820.96, 625.04) to meet the bank within 1.2 mm.
    ring = np.array(
        [
            [82004, -84, 62284],
            [82076, -84, 62284],
            [82115, -100, 62286],
            [82100, -97, 62400],
            [82096, -100, 62504],
            [82095, -101, 62600],
            [82000, -91, 62600],
            [82000, -84, 62400],
        ]
    )
    # The east tyre crosses the two joined asphalt fragments here.
    center = np.tile([82075, -89, 62400], (len(ring), 1))
    apron = np.stack([ring, center, np.roll(ring, -1, axis=0)], axis=1)
    return mesh[:-12] + flat + (apron / 100).tolist()
