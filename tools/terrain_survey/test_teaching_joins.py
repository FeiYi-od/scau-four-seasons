# SPDX-License-Identifier: GPL-3.0-only
import unittest

import numpy as np
import shapely as sh
from rim_geometry import Unbound
from teaching_joins import COURSES, WEST, course, knot

# The two original WSP faces on opposite sides of the west bank, in
# 0.5 mm ticks. They meet at a shallow angle, crossing before the end.
FINE = np.array([[-1477527, 7596, -136246], [-1472002, 7699, -133000], [-1476075, 7634, -136228]])
COARSE = np.array([[-1472000, 7700, -133000], [-1477528, 7596, -136244], [-1481800, 7440, -133000]])
RIM = next(r for p, c, _, rows in COURSES if (p, c) == (WEST, 26) for i, _, r in rows if i == 216)


class TeachingJoins(unittest.TestCase):
    def test_join_at_crossing_without_covering_the_neighbour(self):
        target = sh.Polygon(FINE[:, ::2])
        neighbour = sh.Polygon(COARSE[:, ::2])
        tris = course([FINE, COARSE], RIM)
        self.assertTrue(np.all(np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])[:, 1] > 0))
        patches = sh.polygons(tris[:, :, ::2])
        cut = sh.union_all(patches)
        self.assertAlmostEqual(cut.area, sh.area(patches).sum())
        self.assertLess(cut.difference(target).intersection(neighbour).area, 0.001)
        before = target.union(neighbour)
        after = cut.union(neighbour)
        self.assertLess(before.difference(after).area, 0.001)
        self.assertAlmostEqual(after.difference(before).area, 4917.087, places=3)

    def test_refuse_moved_banks_and_non_native_knots(self):
        points = np.concatenate([FINE, COARSE])
        for ref in ((0, 1, 1, 2), (2, 3, 1, 2), (3, 4, 0, 1)):
            with self.subTest(ref=ref), self.assertRaises(Unbound):
                knot(points, ref)
        moved = COARSE.copy()
        moved[1, 0] -= 100
        with self.assertRaises(Unbound):
            course([FINE, moved], RIM)
        with self.assertRaises(Unbound):
            course([FINE, COARSE], RIM[::-1])
