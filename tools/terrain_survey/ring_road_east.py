# SPDX-License-Identifier: GPL-3.0-only
"""Northern service road -106, east approach (way 653548721).

From the end of 914297528 to the bend at (400.159, -563.252) there is
one installed pavement and no separate tunnel shell. The original
layer -1 and private access are unchanged. Recover the 5.313 m fold
only on the pavement and the dry 2 m nodes under asphalt or edging.
The turf bordering the return bend has ten shared stone edges with
distinct elevations in the original export. Seat just these, plus the
adjacent depression where the same support triangle was restored.
"""

from road_recovery import ASPHALT, EDGE, Region, recover

SOURCE = "tools/terrain_survey/ring_road_east.py#fit"
ZONE = Region(
    SOURCE,
    [(389, -612), (405, -612), (405, -562), (389, -562)],
    supports=(ASPHALT, EDGE),
    joins=("89936f09",),
    links=(
        (393.2, -607, -11.128, -11.049),
        (394.4, -602, -11.137, -11.071),
        (394.8, -600.3, -11.169, -11.073),
        (397.8, -576.2, -11.032, -11.017),
        (399.7, -609.8, -11.195, -11.09),
        (399.9, -571.9, -11.084, -11.025),
        (400.6, -595.9, -11.127, -11.1095),
        (401.6, -602, -11.193, -11.13),
        (401.7, -598.7, -11.163, -11.136),
        (401.9, -600.6, -11.157, -11.142),
    ),
    seats=(
        ((400.9, -11.385, -605.9), ("89936f09",)),
    ),
)
RECEIPT = "4c4d396c05c1f7d1673c47745c0f275e9a4f5c04dc5aebfde1a92bbb53016cc4"


def fit(site):
    return recover(site, ZONE, RECEIPT)
