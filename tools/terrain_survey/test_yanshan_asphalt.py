# SPDX-License-Identifier: GPL-3.0-only
"""Opposing pavement edges on way 188244789.0 at two WSP precisions."""
import unittest

import numpy as np
import shapely as sh

from yanshan_asphalt import align_joint, close_lane


class Asphalt(unittest.TestCase):
    def setUp(self):
        self.ring = np.array([[80000, 946, -588400], [85800, 796, -588900],
                              [91500, 688, -589300], [85750, 796, -588850]])
        self.gap = sh.Polygon(self.ring[:, ::2])
        self.road = sh.box(77000, -592000, 92000, -584000) - self.gap

    def test_only_close_the_open_lane(self):
        patch = []
        close_lane(self.ring, patch, self.road)
        surfaces = sh.polygons(np.asarray(patch)[:, :, ::2])
        self.assertEqual(len(patch), 2)
        self.assertTrue(sh.union_all(surfaces).equals(self.gap))
        self.assertEqual(sh.area(surfaces).sum(), 265000)
        self.assertEqual(sh.area(sh.intersection(surfaces, self.road)).sum(), 0)
        for panel in patch:
            self.assertTrue(all((v == self.ring).all(1).any() for v in panel))

    def test_do_not_join_through_a_kerb_or_replace_a_live_lane(self):
        with self.assertRaisesRegex(ValueError, "occupied"):
            close_lane(self.ring, [], self.road | self.gap)
        with self.assertRaisesRegex(ValueError, "unbounded"):
            close_lane(self.ring, [], self.road - sh.box(82000, -592000, 83000, -584000))
        high = self.ring.copy()
        high[3, 1] += 20
        with self.assertRaisesRegex(ValueError, "contour"):
            close_lane(high, [], self.road)

    def test_one_coarse_fine_join_is_bounded_to_one_tick(self):
        fine = np.array([[95150, 639, -589075]])
        coarse = np.array([[95150, 640, -589074]])
        np.testing.assert_array_equal(align_joint(fine, coarse), coarse)
        with self.assertRaisesRegex(ValueError, "joint"):
            align_joint(fine + [0, 0, -1], coarse)
        with self.assertRaisesRegex(ValueError, "joint"):
            align_joint(fine + [1, 0, 0], coarse)


if __name__ == "__main__":
    unittest.main()
