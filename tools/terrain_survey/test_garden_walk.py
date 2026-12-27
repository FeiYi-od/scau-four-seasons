# SPDX-License-Identifier: GPL-3.0-only
"""Garden paving clearance measured on the actual intersection edges."""

import unittest

import numpy as np
from garden_walk import X, Z, children, clear_course, masks, toes
from street_clearance import constraints


def patch(x0, x1, y):
    a, b, c, d = [x0, y, 0], [x0, y, 1], [x1, y, 1], [x1, y, 0]
    return np.array([[a, b, c], [a, c, d]], float)


class GardenWalk(unittest.TestCase):
    def test_owns_only_outer_and_cross_courses(self):
        mesh = np.array(
            [
                [[X + u, 1, Z + v] for v in (a, b, b)]
                for u, a, b in [
                    (43, 33, 93),
                    (-43, 33, 93),
                    (18, 33, 93),
                    (37, 73.07, 74.93),
                    (-10, 73, 75),
                    (43, 32.97, 93),
                ]
            ]
        )
        outer, across = masks(mesh)
        self.assertEqual(outer.tolist(), [True, True, False, False, False, False])
        self.assertEqual(across.tolist(), [False, False, False, True, False, False])

    def test_intersection_inside_course_misses_all_four_source_corners(self):
        bed = patch(0.48, 0.52, 0.031)
        deck = patch(0, 1, 0.013)
        station = deck[:, :, 0].astype(int)
        shift = clear_course(deck, bed, np.ones_like(station, dtype=bool), station)
        deck[:, :, 1] += shift[station]
        self.assertAlmostEqual(constraints(bed, deck)[1].min(), 0.012)
        with self.assertRaisesRegex(ValueError, "surveyed ground"):
            clear_course(deck, patch(0.48, 0.52, 0.12), np.ones_like(station, dtype=bool), station)

    def test_toe_requires_measured_air_and_a_real_substrate(self):
        edge = np.array([[[0, 0.041, 0.5], [1, 0.043, 0.5]]])
        self.assertAlmostEqual(toes(edge, patch(0, 1, 0))[0], 0.046)
        self.assertEqual(toes(edge, patch(0, 1, 0.06))[0], 0)
        self.assertEqual(toes(edge, patch(2, 3, 0))[0], 0)
        with self.assertRaisesRegex(ValueError, "embankment"):
            toes(edge, patch(0, 1, -0.4))

    def test_children_keep_signed_vertices_and_sample_the_survey_grid(self):
        tri = patch(0, 1, 0.05)[0]
        q = np.asarray(children(tri, 1, lambda p: p[:, 0] * 0.07, [0, 0, 0], 0.001))
        self.assertEqual(q.shape, (5, 3, 3))
        self.assertTrue(np.allclose(q[[0, 3, 4], 0], tri))
        self.assertTrue(np.allclose(q[0, 1], [0, -0.004, 0.334]))
        self.assertTrue(np.allclose(q[0, 2], [0.334, 0.018, 0.666]))
