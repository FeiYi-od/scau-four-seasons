# SPDX-License-Identifier: GPL-3.0-only
import unittest

import numpy as np
from rim_geometry import Unbound
from songshan_apron import facing, grass_seat
from street_clearance import constraints


class Apron(unittest.TestCase):
    def setUp(self):
        self.edge = np.array([[0, 10, 0], [100, 10, 0], [200, 10, 0]])
        self.grass = np.array(
            [
                [[0, 0, 0], [100, 0, 200], [100, 0, 0]],
                [[100, 0, 0], [200, 10, 200], [200, 10, 0]],
            ]
        )

    def test_vertical_returns_end_at_the_shared_corner(self):
        tri = facing(self.edge, self.grass)
        self.assertEqual(tri.shape, (3, 3, 3))
        normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        np.testing.assert_array_equal(normal, [[0, 0, 1000]] * 3)
        for a, b in zip(self.edge[:-1], self.edge[1:], strict=True):
            self.assertTrue(any(np.array_equal(t[[0, 2]], [a, b]) for t in tri))
        self.assertEqual((tri == self.edge[-1]).all(2).sum(), 1)

    def test_stale_intervals_and_wrong_side_cannot_be_faced(self):
        for n, dx in [(0, 1), (1, -1)]:
            bad = self.grass.copy()
            bad[n, 0, 0] += dx
            with self.assertRaisesRegex(Unbound, "incomplete"):
                facing(self.edge, bad)
        bad = self.grass.copy()
        bad[1, 2, 1] -= 1
        with self.assertRaisesRegex(Unbound, "foot"):
            facing(self.edge, bad)
        bad[1, 2, 1] += 2
        with self.assertRaisesRegex(Unbound, "unsupported"):
            facing(self.edge, bad)

    def test_wall_peak_drops_only_at_free_vertices_and_keeps_both_copies(self):
        stone = np.array([[[0, 5, 0], [0, 5, 300], [300, 5, 0]]])
        grass = np.array(
            [
                [[0, 60, 0], [0, 0, 100], [100, 0, 100]],
                [[0, 60, 0], [100, 0, 100], [100, 0, 0]],
            ]
        )
        result = grass_seat(stone, grass, np.array([[0, 0]]), 70)
        np.testing.assert_array_equal(result[:, 0], np.zeros((2, 3)))
        np.testing.assert_array_equal(result[:, 1:], grass[:, 1:])
        self.assertAlmostEqual(constraints(stone, result)[1].max(), -5)
        with self.assertRaisesRegex(ValueError, "limit"):
            grass_seat(stone, grass, np.array([[0, 0]]), 59)
