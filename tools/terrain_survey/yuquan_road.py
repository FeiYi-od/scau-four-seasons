# SPDX-License-Identifier: GPL-3.0-only
"""Northern service road -106, west approach (way 914297526).

The bend follows the east side of the campus boundary. Keep the inside
drive 914297523 and all its survey nodes unchanged. This WSP is a single
upper pavement. The separate tunnel in terrain743/northnet.py and
vault74.py is not in the installed geometry or contacts. Preserve its
source, private access and layer metadata; no new route is registered.

At x267.7 z-524.2 the grade fade left a corner 7.094 m below the
continuous carriageway. Include the 4x4 mask neighbourhood of the one
reviewed outer corner so the compressed window agrees with pavement.gz.
Join the two moving kerbs first. The other seven share a fixed stone
edge where the revived supports lift the verge. Two turf corners
shared by both paints follow their restored support triangles directly.
"""

from road_recovery import ASPHALT, EDGE, Region, recover

SOURCE = "tools/terrain_survey/yuquan_road.py#fit"
ZONE = Region(
    SOURCE,
    # Include only the adjacent two-colour grass tip 44 mm beyond the
    # west limit at z = -480.3. No extra road face or support grid cell.
    [(261.24, -469.15), (261.34309, -480.19), (261.299, -480.3),
     (261.34514, -480.41), (261.995, -550), (275, -550), (275, -460),
     (297, -422), (297, -405), (286.06, -408.68)],
    supports=(ASPHALT, EDGE),
    joins=("89936f09", "99b76104"),
    partial=((273.1, -461.2),),
    links=(
        (270, -510, -9.844, -9.838),
        (264, -469.1, -6.501, -6.557),
        (265.5, -464, -6.335, -6.273),
        (267.8, -458.3, -6.278, -6.269),
        (273, -464, -6.32, -6.288),
        (274.2, -461.2, -6.302, -6.288),
        (282.3, -420.9, -6.622, -6.585),
        (287.6, -426.7, -6.631, -6.533),
        (289.8, -420.9, -6.676, -6.663),
    ),
    seats=(
        ((261.3, -6.946, -480.3), ("89936f09", "99b76104")),
        ((261.6, -8.343, -500.4), ("89936f09", "99b76104")),
    ),
)
RECEIPT = "a407db6f6e056387c8b8d86282c3c848902cdfc2937390cc58dffdcff72c66a5"


def fit(site):
    return recover(site, ZONE, RECEIPT)
