# SPDX-License-Identifier: GPL-3.0-only
"""Close Huijing west's 32 exposed asphalt junctions and three long pavers.

Use only existing asphalt knots on the same side of the median and the
same native fragment. All short edges are part of the source signatures.
"""

from arena_chords import signed_panels
from huijing_kerb import kerb_panels

PAGE = "954e7bfadafd651a"
BOUNDS = (-255, 569, -211, 588)
# Long-edge parent, side, B-C parent, C-A parent. Neighbouring cuts may
# share a donor, so read the unchanged tape for the entire batch.
WEST = (
    (1253, 1, 1249, 1250), (1303, 2, 1306, 1307), (1363, 2, 1366, 1367),
    (1396, 1, 1392, 1393), (1398, 1, 1399, 1400), (1399, 2, 1403, 1404),
    (1445, 2, 1448, 1449), (1472, 1, 1468, 1469), (1676, 1, 1672, 1673),
    (1740, 2, 1742, 1743),
)
EAST = (
    (884, 1, 880, 881), (924, 1, 920, 921), (926, 1, 927, 928),
    (927, 2, 931, 932), (1049, 1, 1045, 1046), (1051, 1, 1052, 1053),
    (1052, 2, 1057, 1058), (1132, 2, 1138, 1139), (1133, 1, 1129, 1130),
    (1139, 1, 1127, 1128), (1208, 2, 1214, 1215), (1435, 2, 1441, 1442),
    (1438, 1, 1439, 1440), (1564, 2, 1570, 1571), (1565, 1, 1561, 1562),
    (1571, 1, 1559, 1560), (1583, 2, 1589, 1590), (1584, 1, 1581, 1582),
    (1590, 1, 1579, 1580), (1622, 1, 1618, 1619), (1624, 1, 1625, 1626),
    (1625, 2, 1630, 1631),
)


def panels(tape):
    return signed_panels(
        tape, PAGE, 2, 306, [1784, -248, -4, 596, 0.001],
        "9c5a8ebcea1129ae3d0f0868aa8bf1ca73c4eba0c1fec9c4fd2a8a22fa3097b3", WEST,
    ) + kerb_panels(tape) + signed_panels(
        tape, PAGE, 8, 4104, [1640, -216, -5, 600, 0.001],
        "d0dffcbafe471b3bd31ebd4f79112b2d2c52eec3ebbceaccd01f304fe0994ea7", EAST,
    )
