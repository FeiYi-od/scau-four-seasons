# SPDX-License-Identifier: GPL-3.0-only
"""Survey-free paired-top cases. Both splits occur on the same west lane."""

import unittest

import numpy as np
from stone_course import axis, heights, splits, surface


class StoneCourse(unittest.TestCase):
    def setUp(self):
        self.xs = np.array([[0, 900], [918, 1800]])
        self.zs = np.array([[0, 1200]])
        a, b, c, d = [(0, 0), (0, 1200), (900, 1200), (900, 0)]
        e, f, g, h = [(918, 0), (918, 1200), (1800, 1200), (1800, 0)]
        self.tops = np.array([[a, b, c], [c, d, a], [e, f, h], [h, f, g]])

    def test_both_diagonals_survive_welding(self):
        split = splits(self.tops[::-1], self.xs, self.zs)
        np.testing.assert_array_equal(split, [[True], [False]])
        np.testing.assert_array_equal(axis(self.xs), [0, 909, 1800])
        grid = np.arange(6).reshape(2, 3, 1).transpose(1, 0, 2)
        np.testing.assert_array_equal(
            surface(grid, split)[:, :, 0], [[0, 3, 4], [4, 1, 0], [1, 4, 2], [2, 4, 5]]
        )

    def test_an_equal_face_count_does_not_make_a_square(self):
        for dropped in [self.tops[:-1], self.tops[[0, 0, 2, 3]]]:
            with self.assertRaises(ValueError):
                splits(dropped, self.xs, self.zs)
        crossed = self.tops.copy()
        crossed[0, 2, 1] = 0
        with self.assertRaises(ValueError):
            splits(crossed, self.xs, self.zs)
        spill = self.tops.copy()
        spill[0, 2, 0] = 918
        with self.assertRaises(ValueError):
            splits(spill, self.xs, self.zs)

    def test_fit_the_lip_over_a_whole_module_and_keep_the_road_clear(self):
        x, z = np.meshgrid([0, 0.85, 1.0], [0, 0.64], indexing="ij")
        grid = np.stack([x, x * 0, z], axis=2)
        soil = surface(grid)

        def flat(vertices):
            return np.zeros_like(vertices[..., 0])

        result = heights(grid, soil, flat, np.array([[True], [False]]), np.array([0.078, 0.095]))
        self.assertGreaterEqual(result[:, :, 1].min(), 0.013)
        np.testing.assert_allclose(grid[-1, :, 1], [0.08, 0.10])
        self.assertLessEqual(np.diff(grid[:, :, 1], axis=0)[-1].max(), 0.011)
        with self.assertRaisesRegex(ValueError, "approach grade"):
            heights(grid, soil, flat, np.array([[False], [False]]), np.ones(2))


if __name__ == "__main__":
    unittest.main()
