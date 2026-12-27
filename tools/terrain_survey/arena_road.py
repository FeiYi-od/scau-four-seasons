# SPDX-License-Identifier: GPL-3.0-only
"""South of the arena, Huijing North Road, ways 205482907 and 442359268.

The XZ plan is intact. Between split and elevated in decode.mjs, the
greatest rise across one triangle goes from 3 cm to 5.28 m. At (-41,
601.2) the early bed survived at Y -6.692 while the original full-weight
pavement gives -1.37755 m, also seen on the adjoining intact faces.
The installed world here has one layer. The separate vault in the Blender
study (northnet -107/-108) is not present in this signed WSP and contact.
"""

from road_recovery import Region, recover

SOURCE = "tools/terrain_survey/arena_road.py#fit"
ZONE = Region(SOURCE, [(-44, 588), (14, 588), (14, 618), (-44, 618)])
RECEIPT = "2705cdd8e389f16bfb60f0d5cc2be9dce34b05ebec0520becc2f20fa7733c674"


def fit(site):
    return recover(site, ZONE, RECEIPT)
