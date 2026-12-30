# SPDX-License-Identifier: GPL-3.0-only
"""The original, masked fan at the Taishan 5 stair, on its 1 mm grid."""

import unittest

import numpy as np
import shapely as sh

from rim_geometry import Unbound
from taishan_return import connect


class StairJoint(unittest.TestCase):
    def setUp(self):
        q = np.array([
            [4470, -3411, -3100], [4475, -3409, -3226], [4475, -3409, -3235],
            [4449, -3382, -2170], [4421, -3343, -930], [4400, -3314, 0],
            [4475, -3440, -3685], [4480, -3461, -4065], [4480, -3481, -4265],
            [4479, -3447, -3876], [4478, -3434, -3694], [4476, -3412, -3316],
            [4481, -3476, -4255], [4481, -3478, -4288], [4475, -3409, -3236],
            [4481, -3478, -4293], [4480, -3483, -4293], [4481, -3478, -4289],
        ])
        self.grass = q[np.array([
            [0, 1, 2], [0, 3, 1], [1, 4, 5], [1, 3, 4], [6, 7, 8], [6, 9, 7], [6, 10, 9],
            [6, 11, 10], [6, 0, 11], [8, 12, 13], [8, 7, 12], [11, 0, 14], [15, 16, 17], [17, 16, 8],
        ])]
        self.stone = np.array([[4500, -3544, -4300], [4400, -3315, 0]])

    def test_sides_share_the_exact_chord_and_cover_the_station(self):
        old = self.grass.copy()
        top, sides = connect(self.grass, self.stone)
        np.testing.assert_array_equal(old, self.grass)
        self.assertEqual(top[0, 1].tolist(), [4475, -3409, -3225])
        self.assertEqual([len(top), len(sides)], [15, 2])
        before = sh.union_all(sh.polygons(old[:, :, ::2]))
        after = sh.union_all(sh.polygons(top[:, :, ::2]))
        self.assertTrue(after.covers(before))
        self.assertEqual(after.area - before.area, 45.5)
        self.assertTrue(np.all((sides[:, :, 0] - 4400) * 43 + sides[:, :, 2] == 0))
        self.assertTrue(np.all((top[:, :, 0] - 4400) * 43 + top[:, :, 2] <= 0))
        self.assertEqual(sides[:, :, 1].min(), -3487)
        strips = sh.polygons(sides[:, :, 1:])
        self.assertEqual(sh.union_all(strips).area, sh.area(strips).sum())
        self.assertTrue(sh.union_all(strips).contains(sh.Point(-3379, -1550)))

    def test_fail_on_unknown_station_or_broken_source(self):
        with self.assertRaisesRegex(Unbound, "stone lip"):
            connect(self.grass, self.stone + [0, -1, 0])
        self.grass[1, 2, 2] -= 1
        with self.assertRaisesRegex(Unbound, "fan"):
            connect(self.grass, self.stone)


if __name__ == "__main__":
    unittest.main()
