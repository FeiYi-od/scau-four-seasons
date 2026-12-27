# SPDX-License-Identifier: GPL-3.0-only
"""R74.3 concrete/drive seam near campus.faculty, in half-millimetres."""

import unittest

import numpy as np

from faculty_edge import DRIVE, VERGE, anchors, split_sides


class SplitVerge(unittest.TestCase):
    def setUp(self):
        # Concrete 108, roads 429 and 428. A small input cut with the same
        # directed half-edges and the same tessellation as the source page.
        self.points = np.array([
            [[-124500, 878, 335200], [-119300, 977, 335200], [-123500, 898, 334200]],
            [[-121900, 906, 335200], [-124500, 875, 335200], [-124500, 874, 336100]],
            [[-119300, 974, 335200], [-121900, 906, 335200], [-121900, 899, 336100]],
        ]) * 2
        self.ink = np.array([VERGE, DRIVE, DRIVE])
        self.owners = np.array([4, 4, 4])
        self.freeze = np.zeros(3, bool)
        self.walls = set()

    def sides(self, shift=0.):
        points = self.points
        _, key = np.unique(points[:, :, ::2].reshape(-1, 2), axis=0, return_inverse=True)
        return split_sides([0], key.reshape(-1, 3), points, self.ink, self.owners,
                           np.full(len(points), 2), self.freeze, self.walls,
                           lambda p: p[:, 1] + shift, 2000)

    def test_crown_rounds_outward_without_moving_the_three_faces(self):
        prior = self.points.copy()
        self.assertEqual(self.sides().tolist(), [[3, 22, 3], [6, 3, 22]])
        np.testing.assert_array_equal(self.points, prior)
        self.points[1, 0, 1] = self.points[2, 1, 1] = 938 * 2
        self.assertEqual(self.sides().tolist(), [[3, -11, 3], [6, 3, -11]])

    def test_only_exact_halves_of_a_single_host(self):
        self.owners[1] = 3
        with self.assertRaisesRegex(ValueError, "unrelated"):
            self.sides()
        self.owners[1] = 4
        self.points[1, 0, 0] += 2
        with self.assertRaisesRegex(ValueError, "unique pair"):
            self.sides()
        self.points[1, 0, 0] -= 2
        self.points[1, 0, 1] += 2
        with self.assertRaisesRegex(ValueError, "discontinuous"):
            self.sides()

    def test_respect_existing_edges_locks_and_measured_support(self):
        self.freeze[2] = True
        with self.assertRaisesRegex(ValueError, "protected"):
            self.sides()
        self.freeze[2] = False
        with self.assertRaisesRegex(ValueError, "distant"):
            self.sides(.1)
        self.ink[1] = VERGE
        with self.assertRaisesRegex(ValueError, "unrelated"):
            self.sides()
        self.ink[1] = DRIVE
        self.points = np.vstack((self.points, self.points[1:2]))
        with self.assertRaisesRegex(ValueError, "stacked"):
            self.sides()

    def test_uses_original_face_ordinal_even_if_an_earlier_face_is_absent(self):
        blocks = [["source", 2, 0, 623, 588, 3]]
        ids = np.array([0, 1, 2])
        ordinal = np.array([108, 428, 429])
        slots = np.zeros(3, int)
        self.assertEqual(list(anchors(blocks, slots, ordinal, ids, [("source", 2, 623, 588, 108, 0)])), [0])
        with self.assertRaisesRegex(ValueError, "changed"):
            list(anchors(blocks, slots, ordinal, ids, [("source", 2, 621, 588, 108, 0)]))


if __name__ == "__main__":
    unittest.main()
