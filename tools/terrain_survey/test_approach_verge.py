# SPDX-License-Identifier: GPL-3.0-only
"""The signed Songshan verges may add only the measured sides."""
import unittest

import numpy as np
from approach_verge import boundary, grass_faces, rim_faces


class ApproachVerge(unittest.TestCase):
    def test_merges_partial_outer_intervals_on_either_axis(self):
        a, b = np.array([0, 0, 0]), np.array([0, 8, 1000])
        neighbours = np.array([[[0, 2, 1100], [0, 5, 300], [80, 8, 400]],
                               [[0, 5, 300], [0, 7, -100], [80, 8, 100]]])
        for order in ([0, 1, 2], [2, 1, 0]):
            sides = np.array(grass_faces(a[order], b[order], neighbours[:, :, order]))
            self.assertEqual(sides.shape, (4, 3, 3))
            self.assertTrue((sides[:, :, order[0]] == 0).all())
            self.assertEqual(set(sides[:, :, order[2]].ravel()), {0, 300, 1000})
            self.assertEqual(sides[:, :, 1].min(), 0)
            self.assertEqual(sides[:, :, 1].max(), 8)
        for invalid in (neighbours[:1], neighbours[:, ::-1], neighbours[[0, 1, 1]]):
            with self.assertRaisesRegex(ValueError, "verge"):
                boundary(a, b, invalid)
        high = neighbours + [0, 21, 0]
        with self.assertRaisesRegex(ValueError, "elevations"):
            grass_faces(a, b, high)

    def test_west_rim_preserves_the_complete_1772_top_edge(self):
        a, b = np.array([-205000, 10473, -30400]), np.array([-206800, 10662, -30000])
        edge = np.array([[-204486, 10421, -30514], [-205129, 10497, -30371],
                         [-205771, 10574, -30229], [-206800, 10675, -30000]])
        road = np.array([[v, u, [u[0], u[1], -31000]] for u, v in zip(edge[:-1], edge[1:], strict=True)])
        sides = np.array(rim_faces(a, b, road))
        self.assertEqual(sides.shape, (4, 3, 3))
        np.testing.assert_array_equal(sides[0, 1:], [b, a])
        np.testing.assert_array_equal(sides[-1, 0], [-205000, 10482, -30400])
        with self.assertRaisesRegex(ValueError, "above turf"):
            rim_faces(a, b, road - [0, 30, 0])
