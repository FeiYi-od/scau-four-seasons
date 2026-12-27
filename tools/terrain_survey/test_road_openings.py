# SPDX-License-Identifier: GPL-3.0-only
"""Yanshan 9: the two actual post-weld kerb chains, in half millimetres."""

import unittest

import numpy as np
import shapely as sh
from road_openings import chain, strip, verify


class StoneRibbon(unittest.TestCase):
    def setUp(self):
        # Left-to-right fine strip, after the upward half-mm weld at x=15.
        self.walk = np.array(
            [
                [-24000, 5276, -1256600],
                [-17200, 4837, -1256600],
                [-10400, 4423, -1256600],
                [-3600, 4055, -1256600],
                [3000, 3746, -1256600],
                [9800, 3473, -1256600],
                [16600, 3243, -1256600],
                [23400, 3054, -1256600],
                [30000, 2908, -1256400],
                [39000, 2751, -1256200],
                [48000, 2628, -1255800],
            ]
        )
        self.road = np.array(
            [
                [-24000, 5264, -1256600],
                [-15000, 4684, -1256600],
                [-6000, 4176, -1256400],
                [3000, 3732, -1256400],
                [12000, 3388, -1256200],
                [21000, 3104, -1256200],
                [30000, 2912, -1256000],
                [39000, 2748, -1256000],
                [48000, 2612, -1255800],
            ]
        )
        self.parent = self.walk[[10, 8, 0]] // 4
        self.panels = strip(self.walk // 4, self.road // 4)

    def test_follow_the_rims_and_keep_both_end_heights(self):
        p = self.panels
        normals = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        top = p[normals[:, 1] > 0]
        self.assertEqual((len(top), len(p)), (14, 19))
        self.assertTrue((normals[normals[:, 1] == 0, 2] > 0).all())
        # Every edge outside the end returns is an original course vertex.
        points = np.unique(p.reshape(-1, 3), axis=0)
        for point in np.vstack((self.walk, self.road)) // 4:
            self.assertTrue(np.any(np.all(points == point, axis=1)))
        area = sh.polygons(top[:, :, ::2])
        merged = sh.union_all(area)
        old = sh.Polygon(self.parent[:, ::2])
        self.assertEqual(merged.area, sh.area(area).sum())
        self.assertEqual(merged.area, 1027500)
        self.assertEqual((old - merged).area, 213750)
        self.assertEqual(sorted(sh.area(sh.get_parts(merged - old))), [56250, 285000])
        for x, z in [(8.94, -628.24), (21.375, -628)]:
            self.assertTrue(merged.contains(sh.Point(x * 500, z * 500)))

    def test_no_shifted_or_folded_replacements(self):
        north = self.walk // 4
        road = self.road // 4
        gap = np.stack([road[:-1], road[1:]], axis=1)
        np.testing.assert_array_equal(chain(gap), road)
        gap[1, 0, 1] += 1
        with self.assertRaisesRegex(ValueError, "disconnected"):
            chain(gap)
        road[-1, 0] += 1
        with self.assertRaisesRegex(ValueError, "unbounded"):
            strip(north, road)
        north[4, 1] += 80
        with self.assertRaisesRegex(ValueError, "folded"):
            strip(north, self.road // 4)

    def test_do_not_remove_uncovered_stone_or_overwrite_a_third_surface(self):
        for neighbours in [self.panels[3:4], self.panels[5:7], self.parent[None]]:
            with self.assertRaisesRegex(ValueError, "footprint"):
                verify(self.panels, self.parent, neighbours, None)


if __name__ == "__main__":
    unittest.main()
