# SPDX-License-Identifier: GPL-3.0-only
"""Shared topological boundary of one Runhua walking slab and the Qilin road."""

import unittest
from itertools import pairwise

import numpy as np
import shapely as sh
from rim_geometry import Unbound
from runhua_walk import split_course

STONE = np.array([[1547800, -26527, -936200], [1555600, -27082, -936000], [1547800, -26584, -936600]])
ROAD = np.array([[1547800, -26514, -936200], [1551468, -26788, -936104], [1555600, -27096, -936000]])


class SharedCourse(unittest.TestCase):
    def test_two_paints_share_one_continuous_3d_boundary(self):
        edges = list(pairwise(ROAD))
        pieces = split_course(STONE, edges)
        self.assertEqual(len(pieces), 4)
        a, b, c = STONE
        d, q, f = ROAD
        np.testing.assert_array_equal(pieces, [[a, q, c], [q, b, c], [a, d, q], [b, f, q]])
        top = [sh.Polygon(tri[:, ::2]) for tri in pieces]
        paving = sh.Polygon(STONE[:, ::2])
        # Exactly the visible opening and the single existing slab.
        # The two other triangles taper to the road corner in elevation.
        self.assertEqual(top[2].area + top[3].area, 0)
        cover = sh.union_all(top[:2])
        self.assertEqual(cover.area, top[0].area + top[1].area)
        self.assertTrue(cover.covers(paving))
        self.assertEqual(cover.area - paving.area, 7600)
        self.assertEqual(cover.difference(paving).area, sh.Polygon(ROAD[:, ::2]).area)

    def test_cannot_bridge_a_missing_span_or_corner(self):
        pairs = np.array(list(pairwise(ROAD)))
        for edges in (pairs[:1], pairs[::-1], pairs[:, ::-1]):
            with self.assertRaises(Unbound):
                split_course(STONE, edges)
        pairs[0, 1, 1] += 1
        with self.assertRaisesRegex(Unbound, "broken"):
            split_course(STONE, pairs)
        pairs[0, 1, 1] -= 1
        pairs[0, 0, 0] -= 1
        with self.assertRaisesRegex(Unbound, "end"):
            split_course(STONE, pairs)

    def test_inverted_overlap_or_new_grade_requires_resurvey(self):
        for dx, dy, dz in ((-3668, 0, 0), (0, 0, -2), (0, 0, 1), (0, -35, 0)):
            road = ROAD.copy()
            road[1] += [dx, dy, dz]
            with self.assertRaises(Unbound):
                split_course(STONE, list(pairwise(road)))
        flipped = STONE.copy()
        flipped[2, 2] += 800
        with self.assertRaisesRegex(Unbound, "folded"):
            split_course(flipped, list(pairwise(ROAD)))


if __name__ == "__main__":
    unittest.main()
