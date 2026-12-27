# SPDX-License-Identifier: GPL-3.0-only
import unittest

import numpy as np
from mesh_contacts import half_edges


class SharedCourse(unittest.TestCase):
    def setUp(self):
        self.points = np.array([[0, 0], [2, 2], [4, 4], [1, 3], [3, 1]])
        self.faces = np.array([[0, 2, 3], [1, 0, 4], [2, 1, 4]])

    def test_one_long_edge_and_two_short_edges(self):
        np.testing.assert_array_equal(half_edges(self.points, self.faces), [[0, 1, 2]])
        np.testing.assert_array_equal(half_edges(-self.points, self.faces[:, ::-1]), [[2, 1, 0]])

    def test_missing_side_wrong_orientation_or_an_already_welded_edge(self):
        for tri in [
            self.faces[1:],
            self.faces[[0, 1]],
            self.faces[[0, 1, 2, 0]],
            np.vstack([self.faces[:2], self.faces[2, ::-1]]),
            np.vstack([self.faces, [2, 0, 4]]),
        ]:
            self.assertEqual(half_edges(self.points, tri).shape, (0, 3))

    def test_no_snapping_nearby_or_stacked_layers(self):
        points = self.points.copy()
        points[1, 0] += 1
        self.assertEqual(len(half_edges(points, self.faces)), 0)
        with self.assertRaisesRegex(ValueError, "more than one layer"):
            half_edges(np.vstack([points, [0, 0]]), self.faces)
        with self.assertRaisesRegex(ValueError, "source lattice"):
            half_edges(points.astype(float), self.faces)
