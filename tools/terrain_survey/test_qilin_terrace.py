# SPDX-License-Identifier: GPL-3.0-only
"""Retain the two stair treads, six grass tops, two turns and exact shared end."""

import unittest
from types import SimpleNamespace

import numpy as np
import shapely as sh
from qilin_grass import BANK, CHUNK, COURSES, PAGE, STAIRS, verify_bank
from rim_geometry import Unbound

# Native half-mm values. Each return traverses the same support twice.
GRADES = [
    [
        -26920,
        -26879,
        -26844,
        -26823,
        -26774,
        -26725,
        -26680,
        -26631,
        -26581,
        -26531,
        -26480,
        -26430,
        -26379,
        -26329,
        -26279,
        -26222,
        -26162,
        -26102,
        -26041,
        -25981,
        -25900,
        -25745,
        -25604,
        -25548,
        -25492,
    ],
    [
        -25492,
        -25491,
        -25490,
        -25479,
        -25464,
        -25450,
        -25435,
        -25426,
        -25419,
        -25412,
        -25403,
        -25391,
        -25378,
        -25365,
        -25353,
        -25345,
        -25342,
        -25339,
        -25329,
        -25315,
        -25301,
        -25288,
        -25274,
        -25264,
        -25262,
    ],
    [-25262, -25389, -25507, -25534, -25562, -25589, -25617, -25644, -25672],
]


def source():
    p = np.array(
        [
            [
                [2253000, -25736, -1070200],
                [2241600, -26612, -1069200],
                [2241600, -27020, -1067200],
            ],
            [
                [2253000, -26332, -1066000],
                [2253000, -24612, -1070200],
                [2241600, -26596, -1067200],
            ],
            [
                [2264600, -24700, -1071200],
                [2253000, -25736, -1070200],
                [2264600, -25292, -1069000],
            ],
            [
                [2253000, -26332, -1066000],
                [2264600, -24672, -1069000],
                [2253000, -24612, -1070200],
            ],
            [
                [2270400, -25320, -1066400],
                [2264600, -25292, -1069000],
                [2264600, -25692, -1065000],
            ],
            [
                [2264600, -24672, -1069000],
                [2254000, -26268, -1066000],
                [2264600, -25692, -1065000],
            ],
            [
                [2242986, -24210, -1067520],
                [2247786, -24210, -1068154],
                [2242986, -24210, -1068146],
            ],
            [
                [2242986, -23918, -1068140],
                [2247786, -23918, -1068148],
                [2247784, -23918, -1068774],
            ],
        ]
    )

    for (x, z), y in zip(BANK[:3], (-26916, -25504, -25272), strict=True):
        p[(p[:, :, 0] == x) & (p[:, :, 2] == z), 1] = y

    def check(points):
        idx = BANK.index(points[0, ::2].tolist())
        return np.array(GRADES[idx] + GRADES[idx][::-1])

    return SimpleNamespace(
        p=p,
        normal=np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
        paint=np.tile([153, 183, 97, 4], (8, 3)),
        colour=[0x99B76104] * 6 + [0xA19F9728] * 2,
        chunk=np.array([0] * 6 + [1, 2]),
        parent=(*COURSES, 134, 107),
        order=(*COURSES, 134, 107),
        rows=[[PAGE, CHUNK, 0, 5942, 4876, 5070], [STAIRS, 47], [STAIRS, 48]],
        frames=[[4876, 1124, -5, -552, 0.002, 5074, False]],
        zones=sh.STRtree([]),
        reserved=set(),
        patches={},
        check=check,
    )


class QilinTerrace(unittest.TestCase):
    def test_three_spans_meet_at_all_elevations(self):
        t = source()
        old = t.p.copy()
        verify_bank(t, range(8))
        np.testing.assert_array_equal(t.p, old)
        # Retain both sides of a grade knot in the first original edge.
        a, b = t.p[0, 2], t.p[0, 0]
        mid = (a + b) // 2
        mid[1] -= 94
        lower, upper = t.p[0, 1], t.p[1, 0]
        t.p = np.vstack((t.p, np.array([[mid, lower, a], [upper, mid, a]])))
        t.p[0, 2] = mid
        t.p[1, 2] = mid
        t.chunk = np.r_[t.chunk, 0, 0]
        t.parent += COURSES[:2]
        t.colour += [0x99B76104] * 2
        verify_bank(t, range(10))
        t.p[8, 0, 1] += 4
        with self.assertRaises(Unbound):
            verify_bank(t, range(10))

    def test_cannot_lower_a_step_move_soil_reuse_a_wall_or_change_the_grade(self):
        for change in ("step", "grade", "owner", "occupied", "missing"):
            t = source()
            if change == "step":
                t.p[6, :, 1] -= 1200
            elif change == "grade":
                t.check = lambda points: np.full(len(points), -26200)
            elif change == "owner":
                t.p[0, 2, 1] += 4
            elif change == "occupied":
                t.patches = {0: {3: [1]}}
            with self.subTest(change=change), self.assertRaises(Unbound):
                verify_bank(t, range(7 if change == "missing" else 8))


if __name__ == "__main__":
    unittest.main()
