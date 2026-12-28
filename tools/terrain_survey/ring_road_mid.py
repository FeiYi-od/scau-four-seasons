# SPDX-License-Identifier: GPL-3.0-only
"""Northern service road -106, the 914297527/914297529 junction.

The installed WSP and the ground sheet have one continuous plan here,
with no second deck. The original tunnel study and access flags remain
independent. The 26 occurrences of the shared corner at (368.9, -619.3)
were 5.39 m low. Its outer knot has weight 249/255 and its actual cubic
coverage is 0.999999999724265. Preserve this specific kernel in full.
"""

from road_recovery import ASPHALT, EDGE, Region, recover

SOURCE = "tools/terrain_survey/ring_road_mid.py#fit"
ZONE = Region(
    SOURCE,
    [(364, -621), (377, -621), (377, -613), (364, -613)],
    supports=(ASPHALT, EDGE),
    partial=((368.9, -619.3),),
)
RECEIPT = "1cd2908ae354746fb62c72e8c27b2623265d42fde9b8ab9c0fc2e0d9d9659352"


def fit(site):
    return recover(site, ZONE, RECEIPT)
