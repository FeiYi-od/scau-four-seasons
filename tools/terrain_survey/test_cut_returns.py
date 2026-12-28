# SPDX-License-Identifier: GPL-3.0-only
"""Cut profiles at Huashan 5, Huashan 19 and Wenshi, in half-mm world units."""

import unittest

import numpy as np

from cut_returns import lips, mate, upright
from rim_geometry import Unbound


class CutReturns(unittest.TestCase):
    def test_both_orders_same_footprint(self):
        for lip, source, unit, expected in (
            (
                [[-2551000, 2810, -468000], [-2553110, 2449, -470813]],
                [[-2554600, 2161, -472800], [-2551000, 2591, -468000]],
                1,
                [2591, 2338],
            ),
            (
                [[-2559875, 1590, -480058], [-2563200, 1340, -485600]],
                [[-2563200, 1340, -485600], [-2558400, 1747, -477600]],
                1,
                [1622, 1340],
            ),
            (
                [[-2639028, -11648, -704560], [-2645600, -11704, -704932]],
                [[-2646800, -11892, -705000], [-2636200, -11804, -704400]],
                4,
                [-11828, -11884],
            ),
            (
                [[-1760958, 10808, -733756], [-1761462, 10810, -733600]],
                [[-1763400, 11328, -733000], [-1760170, 10788, -734000]],
                2,
                [10920, 11004],
            ),
        ):
            edge = np.array(lip)
            levels = mate(edge, np.array(source), unit)
            self.assertEqual(levels.tolist(), expected)
            patch = upright(edge, levels)
            np.testing.assert_array_equal(edge, lip)
            self.assertFalse(np.any(patch % unit))
            self.assertEqual(len(patch), np.count_nonzero(levels != edge[:, 1]))
            for p in patch.reshape(-1, 3):
                self.assertIn(tuple(p[::2]), set(map(tuple, edge[:, ::2])))
            normal = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
            self.assertFalse(normal[:, 1].any())
            area = np.linalg.norm(normal, axis=1).sum()
            self.assertAlmostEqual(
                area, abs(levels - edge[:, 1]).sum() * np.linalg.norm((edge[1] - edge[0])[::2])
            )

    def test_exact_reverse_transverse_wrong_side_and_longer_span_are_excluded(self):
        line = np.array([[0, 80, 0], [400, 84, 0]])
        for plan in (
            [[400, 0], [0, 0]],
            [[0, 1], [400, 1]],
            [[90, 1], [70, 0]],
            [[400, -1], [0, 0]],
            [[402, 1], [0, 0]],
            [[400, 3], [0, 1]],
        ):
            edge = np.column_stack((np.array(plan)[:, 0], [24, 30], np.array(plan)[:, 1]))
            self.assertIsNone(mate(edge, line, 2))
        with self.assertRaises(Unbound):
            mate(np.array([[400, 75, 1], [0, 90, 1]]), line, 1)
        with self.assertRaises(Unbound):
            mate(np.array([[400, 700, 1], [0, 700, 1]]), line, 1)

    def test_internal_diagonal_never_receives_a_skirt(self):
        a, b, c, d = np.array([[0, 0, 0], [0, 0, 10], [10, 0, 10], [10, 0, 0]])
        edges = lips(np.array([[a, b, c], [c, d, a]]))
        np.testing.assert_array_equal(edges, [[a, b], [b, c], [c, d], [d, a]])
