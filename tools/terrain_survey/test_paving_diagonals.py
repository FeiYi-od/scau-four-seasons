# SPDX-License-Identifier: GPL-3.0-only
"""Qhull may return either diagonal, but feet and wheels need one surface."""

import unittest

import numpy as np
from paving_diagonals import ALTERNATE, stable_faces


def oriented(faces):
    return sorted(min((a, b, c), (b, c, a), (c, a, b)) for a, b, c in faces)


class PavingDiagonals(unittest.TestCase):
    square = np.array([[3000, -13000], [3000, -12500], [3500, -12500], [3500, -13000]])
    first = np.array([[0, 1, 2], [2, 3, 0]])
    second = np.array([[3, 0, 1], [1, 2, 3]])

    def test_both_splits_preserve_clockwise_boundary_and_selected_diagonal(self):
        key = tuple(v for p in sorted(self.square.tolist()) for v in p)
        for raw in (self.first, self.second):
            self.assertEqual(oriented(stable_faces(self.square, raw)), oriented(self.first))
            self.assertEqual(oriented(stable_faces(self.square, raw, {key})), oriented(self.second))

    def test_near_ties_are_not_snapped(self):
        grid = self.square.copy()
        grid[0, 0] += 1
        np.testing.assert_array_equal(stable_faces(grid, self.second), self.second)

    def test_cyclic_polygon_is_one_cell_even_with_relabelled_vertices(self):
        points = np.array([[-5, 0], [-3, 4], [3, 4], [5, 0], [0, -5]])
        expected = [(0, 1, 2), (0, 2, 3), (0, 3, 4)]
        raw = np.array([[3, 4, 0], [3, 0, 1], [3, 1, 2]])
        perm = np.array([3, 1, 2, 4, 0])
        result = stable_faces(points[perm], np.argsort(perm)[raw[::-1]])
        self.assertEqual(oriented(perm[result]), expected)

    def test_registered_alternates_are_unambiguous_empty_circles(self):
        for quads in ALTERNATE.values():
            for key in quads:
                grid = np.asarray(key).reshape(4, 2)
                self.assertEqual(sorted(grid.tolist()), grid.tolist())
                centre = grid.mean(axis=0)
                order = np.argsort(-np.arctan2(*(grid - centre).T[::-1]))
                order = np.roll(order, -int(np.argmin(order)))
                actual = stable_faces(grid, order[self.first], quads)
                self.assertEqual(oriented(actual), oriented(order[self.second]))
