# SPDX-License-Identifier: GPL-3.0-only
"""The 5 m chord of f6df/7/1356 crosses four off-grid heights."""

import unittest

import numpy as np
import shapely as sh

from rim_geometry import Unbound, split
from turf_rims import bracket


class TurfRims(unittest.TestCase):
    def setUp(self):
        # Original assembled collar, its 1 mm lattice, and the measurements
        # on the donors incident to that collar. Scale to half-mm units.
        self.xz = 2 * np.array([
            [-107000, -139100], [-104000, -138100], [-105000, -138411],
            [-106000, -138722], [-107000, -139033], [-108000, -139344],
            [-109000, -139655], [-109000, -139680], [-108000, -139390],
        ])
        self.y = 2 * np.array([4260, 3897, 4023, 4154, 4284, 4415, 4546, 4550, 4405])
        self.a = 2 * np.array([4260, 3892, 4022.8, 4153.6, 4284.4, 4415.2, 4545.87, 4550, 4405])
        self.b = 2 * np.array([4260, 3897, 4022.8, 4153.6, 4284.4, 4415.2, 4546, 4549.72, 4405])

    def test_round_both_ways_preserving_the_same_topology(self):
        old = split(self.xz, self.y)
        path, sealed = bracket(self.xz, self.y, self.a, self.b, 2)
        np.testing.assert_array_equal(sealed[:len(old), :, ::2], old[:, :, ::2])
        np.testing.assert_array_equal(path[:, 1] - self.y, [0, 0, 0, 0, 2, 2, 0, 0, 0])
        self.assertTrue(np.all(sealed % 2 == 0))

        # Project only the returns belonging to the long original edge.
        wall = sealed[len(old):]
        lane = (wall[:, :, 2] * 1000 - wall[:, :, 0] * 311 == -211512000).all(1)
        faces = sh.polygons(wall[lane, :, :2])
        solid = sh.union_all(faces)
        # At x = -104 the other incident face is 5 mm higher. Close
        # against the outgoing donor height, not the new upper corner.
        expected = sh.Polygon([*path[1:7, :2], [path[1, 0], self.a[1]]])
        self.assertTrue(expected.is_valid)
        self.assertGreater(expected.area, 0)
        self.assertEqual(expected.difference(solid).area, 0)
        self.assertEqual(solid.area, sh.area(faces).sum())
        normal = np.cross(wall[:, 1] - wall[:, 0], wall[:, 2] - wall[:, 0])
        self.assertTrue(np.all(normal[:, 1] == 0))
        self.assertTrue(np.all(np.any(normal != 0, axis=1)))

    def test_changed_grade_or_a_masked_lip_cannot_use_the_joint(self):
        for change in (np.nan, 4200.):
            self.a[2] = change * 2
            with self.assertRaisesRegex(Unbound, "grade change"):
                bracket(self.xz, self.y, self.a, self.b, 2)


if __name__ == "__main__":
    unittest.main()
