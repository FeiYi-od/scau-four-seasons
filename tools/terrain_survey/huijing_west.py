# SPDX-License-Identifier: GPL-3.0-only
"""Huijing North Road at Chashan, western approaches to the two bores.

R74.3 northnet.northpaths joins 738715333 → 205482905 → 205482907 and
442359268 → 442159757 → 442159756. Its separate vault74.limits design
covers west chainages 104..312 m with 4.64 m clearance. Never use this
surface-only repair with that vault. Retire this recipe when restoring
the two road levels together.

The installed WSP has one exposed course here. No portal, roof or wet
cell separates it from the sky. The old pavement fade left a 5.475 m
drop on 954e7bfadafd651a/7/607 and folded the same course into 356 wall
projections. Use only its original full-weight R74.4 knots. Seven dry
nodes sit under stone instead of asphalt, including the narrow median
a3cccb7cfc7749f3/13/2 at (-232, 580). Paint is never bearing.
"""

from road_recovery import ASPHALT, EDGE, Region, recover

SOURCE = "tools/terrain_survey/huijing_west.py#fit"
ZONE = Region(
    SOURCE,
    [(-273, 573), (-206, 567.5), (-206, 588), (-273, 594)],
    supports=(ASPHALT, EDGE),
)
RECEIPT = "a2a11dd3c30c95954df230f77054c71077720f533e6df3d3ebe01195ba49faae"


def fit(site):
    return recover(site, ZONE, RECEIPT)
