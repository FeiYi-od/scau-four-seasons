# SPDX-License-Identifier: GPL-3.0-only
"""Two levels of native fan children and their actual supporting grade.
The compact vertex table uses the original half-mm grid. The field
underneath it is in centimetres on the native two-metre grid.
"""

import unittest
from copy import deepcopy
from types import SimpleNamespace

import numpy as np
import shapely as sh

from game_relief import field
from grade_lawns import architecture, wens
from lawn_faces import audit, measure

ARCH_PTS = [
    [-2095310, 18, -222000],
    [-2095200, 11, -218000],
    [-2095200, 904, -218000],
    [-2095000, -26, -210400],
    [-2094000, 20, -222000],
    [-2092610, 22, -222000],
    [-2090000, 32, -222680],
    [-2090000, 33, -222680],
    [-2089600, 64, -226200],
    [-2089600, 66, -226200],
    [-2089400, -3, -221400],
    [-2089400, -2, -221400],
    [-2089400, 10, -221400],
    [-2089200, 6, -217600],
    [-2089200, 7, -217600],
    [-2089200, 764, -217600],
    [-2088000, -1239, -221600],
    [-2088000, -1238, -221600],
    [-2085000, -1025, -222000],
    [-2084200, -2, -221040],
    [-2083600, 118, -226800],
    [-2083400, 156, -217200],
    [-2080600, -46, -217600],
    [-2077600, -56, -217800],
]
ARCH = [
    {
        10: [1, 3, 14],
        32: [9, 18, 20],
        33: [18, 22, 20],
        36: [22, 16, 21],
        37: [10, 21, 16],
        177: [17, 7, 12],
    },
    {
        2: [21, 11, 13],
        22: [23, 20, 22],
        1525: [0, 2, 4],
        1526: [15, 5, 2],
        1527: [4, 2, 5],
        1528: [5, 15, 12],
        1542: [22, 19, 17, 8, 6, 17, 19, 8, 17],
    },
]
ARCH_FIELD = (
    -1048,
    -114,
    [
        [3, 4, 5, 7, 9, 11],
        [2, 2, 3, 4, 6, 8],
        [1, 1, -3, -5, 4, 1],
        [1, 0, 6, 12, -11, 9],
        [0, -2, 4, 11, -4, -30],
        [-1, -4, 0, 6, -10, -33],
    ],
)

WENS_PTS = [
    [-1752000, 10738, -734000],
    [-1750000, 10740, -736000],
    [-1750000, 10740, -735610],
    [-1750000, 10744, -734410],
    [-1750000, 10746, -736480],
    [-1750000, 10746, -736430],
    [-1750000, 10746, -734000],
    [-1747200, 10100, -737200],
    [-1743800, 10752, -735600],
    [-1743800, 11162, -735600],
    [-1741000, 9480, -739000],
    [-1740800, 10762, -737200],
    [-1738000, 10800, -740600],
    [-1738000, 10812, -740600],
    [-1735200, 10882, -744000],
    [-1734800, 8908, -740600],
    [-1734400, 10788, -737200],
    [-1730200, 9512, -742400],
    [-1730200, 9514, -742400],
    [-1730000, 10864, -744800],
    [-1728800, 10436, -744000],
    [-1728800, 10438, -744000],
    [-1728600, 9548, -742400],
    [-1728400, 10546, -740600],
    [-1728400, 10548, -740600],
    [-1726200, 10882, -744400],
    [-1725000, 10882, -739000],
    [-1725000, 10884, -739000],
    [-1722400, 10900, -744000],
    [-1722400, 10902, -744000],
]
WENS = [
    {
        16: [16, 23, 15],
        17: [22, 15, 23],
        18: [15, 10, 16],
        19: [7, 11, 10],
        20: [11, 16, 10],
        25: [11, 7, 8],
        26: [23, 16, 26],
        63: [28, 25, 20, 19, 14, 20, 25, 19, 20],
        164: [12, 18, 14],
        165: [21, 14, 18],
        1107: [1, 0, 6],
        1114: [4, 2, 7],
        1121: [3, 9, 7],
        1122: [7, 2, 3],
        1132: [5, 29, 13],
    },
    {0: [28, 22, 24], 1: [28, 24, 27], 45: [28, 20, 17]},
]
WENS_FIELD = (
    -876,
    -374,
    [
        [557, 555, 553, 552, 552, 538, 543, 553, 548],
        [551, 550, 547, 545, 545, 544, 544, 545, 547],
        [544, 541, 540, 540, 540, 541, 543, 545, 548],
        [537, 538, 538, 538, 539, 541, 543, 545, 548],
        [538, 538, 538, 538, 539, 541, 543, 545, 548],
    ],
)


def bed(source):
    x, z, data = source
    return lambda p: (
        field(np.array(data), p[..., 0], p[..., 2], {"x": x, "z": z, "cell": 2}) / 100
    )


def parts(points, parents, q):
    vertices = np.array(points)
    result = []
    for records, step in zip(parents, q, strict=True):
        old = {i: vertices[keys].reshape(-1, 3, 3) for i, keys in records.items()}
        result.append(
            SimpleNamespace(
                old=old, panels=deepcopy(old), step=step, edges=[None] * 7 + [[]]
            )
        )
    return result


class TestGradeLawns(unittest.TestCase):
    def test_architecture_both_sides_of_split(self):
        a, b = parts(ARCH_PTS, ARCH, [1, 2])
        grade = bed(ARCH_FIELD)
        initial = b.old[1542]
        self.assertEqual(len(initial), 3)
        self.assertLess(measure(b.old, grade)[1].min(), -0.612)
        self.assertGreater(measure(b.old, grade)[1].max(), 0.44)
        architecture(a.panels, b.panels, grade)
        a.edges[7] = [33, 0, 5, 64, -2, 0]
        receipt = audit([a, b], grade, [], 0.220, 0.048)
        self.assertEqual(receipt["topM2"], 32.35725)
        self.assertEqual(receipt["returns"], 2)
        self.assertLess(abs(measure({1542: b.panels[1542]}, grade)[1]).max(), 0.013)
        # Retain the old XZ, including the cut at (-1042.10,-110.52).
        for pt in initial.reshape(-1, 3):
            self.assertTrue((b.panels[1542][:, :, ::2] == pt[::2]).all(2).any())
        a.edges[7] = a.edges[7][:3]
        with self.assertRaisesRegex(ValueError, "open turf return"):
            audit([a, b], grade, [], 0.220, 0.048)

    def test_wens_wrapped_chord(self):
        a, b = parts(WENS_PTS, WENS, [2, 4])
        grade = bed(WENS_FIELD)
        self.assertLess(measure(a.old, grade)[1].min(), -0.95)
        wens(a.panels, b.panels, grade)
        a.edges[7] = [81, 1, 0, 412, 6, 0, 2871, 11, 4]
        existing = sh.Polygon(
            [[-1738000, -740600], [-1750000, -737000], [-1750000, -736430]]
        )
        receipt = audit([a, b], grade, [existing], 0.195, 0.016)
        self.assertEqual(receipt["topM2"], 30.14725)
        self.assertLess(receipt["maxErrorM"], 0.015)
        self.assertEqual(len(a.panels[63]), 3)
        copies = np.vstack([a.panels[63], a.panels[165], b.panels[45]])
        y = copies[(copies[:, :, ::2] == [-1728800, -744000]).all(2), 1]
        self.assertEqual(len(y), 5)
        self.assertEqual(len(set(y)), 1)
        with self.assertRaisesRegex(ValueError, "footprint"):
            audit([a, b], grade, [], 0.195, 0.016)
        a.panels[63][2, 2, 1] += 1
        with self.assertRaisesRegex(ValueError, "open turf return"):
            audit([a, b], grade, [existing], 0.195, 0.016)
