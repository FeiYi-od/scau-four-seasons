# SPDX-License-Identifier: GPL-3.0-only
"""Source and grade guards at the arched turf seam (-108, -142)."""

import unittest

import numpy as np

from game_relief import FACES
from ground_edges import SCALE, returns
from turf_chord import PAGE, TURF, close


class TurfChord(unittest.TestCase):
    def setUp(self):
        self.blocks = [[PAGE, 5, 0, 1114, 2344, 2], [PAGE, 7, 0, 3833, 1798, 4]]
        self.ordinal = np.array([217, 2350, 55, 72, 1331, 1333])
        self.raw = np.zeros(6, dtype=FACES)
        self.raw["face"] = [217, 217, 55, 72, 1331, 1333]
        self.raw["ink"] = [153, 183, 97, 4]
        self.raw["p"] = [
            [[-104, 4.671, -146.2], [-107, 4.875, -144.5], [-104.7, 4.501, -142.7]],
            [[-107, 4.875, -144.5], [-104, 4.093, -142], [-104.7, 4.501, -142.7]],
            [[-107, 4.631, -142.4], [-104, 4.093, -142], [-107, 4.875, -144.5]],
            [[-104, 4.093, -142], [-107, 4.530, -142], [-107, 4.305, -140]],
            [[-109, 4.911, -142.655], [-109, 4.838, -142], [-104, 4.098, -142]],
            [[-107, 4.545, -142], [-109, 4.838, -142], [-109, 4.766, -141.29]],
        ]
        self.ids = np.array([0, 2, 3, 4, 5])
        self.p = np.rint(self.raw["p"][self.ids].astype(float) * SCALE).astype("i8")
        self.p[[0, 1, 4], [1, 2, 0], 1] = [9756, 9756, 9060]
        _, index = np.unique(self.p[:, :, ::2].reshape(-1, 2), axis=0, return_inverse=True)
        self.vertex = index.reshape(-1, 3)
        self.locked = np.zeros(5, bool)
        self.walls = set()

    def sides(self, dz=0):
        return close(self.blocks, np.array([2, 6]), self.raw, self.ordinal, self.ids,
                     np.array([0, 1, 1, 1, 1]), self.vertex, self.p, np.full(5, TURF),
                     np.full(5, 2), self.locked, self.walls, lambda p: p[..., 1] + dz, SCALE, returns)

    def test_exact_pair_and_steep_sibling_only(self):
        old = self.p.copy()
        self.assertEqual(self.sides().tolist(), [[12, 12, 0], [6, 5, 12], [1, -3, 0], [4, 0, -3]])
        np.testing.assert_array_equal(self.p, old)

    def test_keep_welds_and_existing_sides(self):
        self.p[0, 1, 1] -= 6
        with self.assertRaisesRegex(ValueError, "changed turf bank"):
            self.sides()
        self.p[0, 1, 1] += 6
        a, b = sorted(self.vertex[0, 1:])
        self.walls.add(a << 32 | b)
        with self.assertRaisesRegex(ValueError, "closed turf bank"):
            self.sides()
        self.walls.clear()
        self.locked[3] = True
        with self.assertRaisesRegex(ValueError, "reserved"):
            self.sides()

    def test_source_child_support_and_joint_location(self):
        with self.assertRaisesRegex(ValueError, "distant"):
            self.sides(.04)
        self.raw["face"][1] = 216
        with self.assertRaisesRegex(ValueError, "cut"):
            self.sides()
        self.raw["face"][1] = 217
        self.p[4, 0, 0] += 2
        with self.assertRaisesRegex(ValueError, "unique pair"):
            self.sides()
        self.raw["p"][1, 0, 1] += .001
        with self.assertRaisesRegex(ValueError, "contour"):
            self.sides()


if __name__ == "__main__":
    unittest.main()
