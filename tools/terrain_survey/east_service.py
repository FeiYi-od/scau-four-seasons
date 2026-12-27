# SPDX-License-Identifier: GPL-3.0-only
"""Recover the original ground road north of the Qilin crossing.

The east frontage bends twice between x492 z-404 and x554 z-282.
There is one supported layer here. At (519.8, -372) and (540, -334.4)
the low bed is still exposed through the road by 6.47 and 5.60 m.
Use the full-weight R74.4 controls at the road and its stone kerb.
The shared turf corner at (511.9, -377) must follow the original kerb.
Keep the separate motorway and the Qilin trench (z >= -255) intact.
"""

from road_recovery import ASPHALT, EDGE, Region, recover

SOURCE = "tools/terrain_survey/east_service.py#fit"
ZONE = Region(
    SOURCE,
    [
        [486, -405],
        [496, -406],
        [519, -382],
        [533, -360],
        [544, -339],
        [555, -312],
        [559, -286],
        [549, -286],
        [538, -320],
        [530, -339],
        [520, -363],
        [496, -390],
        [487, -396],
    ],
    supports=(ASPHALT, EDGE),
    joins=("89936f09",),
    # Original weights at the outer knots are >0.9999999999. Preserve
    # their fractional mask to evaluate both the local and full spline identically.
    partial=((501.1, -397.2), (541.05, -339.15)),
    # Seven adjoining corners were only partially owned by pavement.
    # Use the new measured footing, do not lower the full-weight threshold.
    seats=(
        ((505.4, -7.491, -393.7), (EDGE,)),
        ((509.2, -10.142, -389.7), (EDGE,)),
        ((509.4, -7.05, -389.9), (EDGE,)),
        ((510.7, -7.41, -380.0), (EDGE,)),
        ((513.9, -7.129, -374.7), (EDGE,)),
        ((514.8, -11.865, -374.7), (EDGE, ASPHALT)),
        ((516.7, -8.332, -372.0), (EDGE, ASPHALT)),
    ),
    shared=((511.9, -8.619, -377.0), (543.5, -10.478, -333.7)),
)
RECEIPT = "d427816cdddf48d9cd8c98c8be18cd35a951542522a035f16b0507c111dc27fa"


def fit(site):
    return recover(site, ZONE, RECEIPT)
