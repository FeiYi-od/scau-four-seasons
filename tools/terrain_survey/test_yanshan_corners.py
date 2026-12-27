# SPDX-License-Identifier: GPL-3.0-only
"""Regression checks for mixed-resolution lawn corners along Yanshan Road."""

import unittest

import numpy as np

from yanshan_corners import fill, join


class Corners(unittest.TestCase):
    def test_crossing_is_two_triangles_meeting_at_the_intersection(self):
        points = np.array([[2, 0, 0], [2, 0, 60], [2, 10, 0], [2, -20, 60]])
        faces = np.asarray(join(*points))
        np.testing.assert_array_equal(faces[0, 0], [2, 0, 20])
        np.testing.assert_array_equal(faces[1, 1], [2, 0, 20])
        n = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
        np.testing.assert_array_equal(n, [[200, 0, 0], [-800, 0, 0]])

    def test_unequal_divisions_end_at_the_wall_and_only_the_wall(self):
        front = np.array([[0, 10, 0], [200, 6, 0], [0, 11, 70]])
        inner = np.array([[0, -8, 0], [0, 6, 100]])
        outer = np.array([[0, 10, 0], [0, 11, 70], [0, 12, 150]])
        deck = np.array([[[0, 0, 0], [200, -1, 0], [200, -10, -80]]])
        wall = np.array([[100, -50, 80], [-100, -50, 82], [100, 50, 80]])
        panels = fill(front, inner, outer, wall, deck)
        self.assertEqual(len(panels), 6)
        self.assertEqual(panels[:, :, 2].max(), 81)
        n = np.cross(panels[:, 1] - panels[:, 0], panels[:, 2] - panels[:, 0])
        self.assertTrue((n[:2, 2] < 0).all())
        self.assertTrue((n[2:, 0] < 0).all())
        self.assertTrue((n[:, 1] == 0).all())
        with self.assertRaisesRegex(ValueError, "unterminated"):
            fill(front, inner, outer, None, deck)
        with self.assertRaisesRegex(ValueError, "detached"):
            fill(front, inner, outer, wall + [0, 0, 40], deck)


if __name__ == "__main__":
    unittest.main()
