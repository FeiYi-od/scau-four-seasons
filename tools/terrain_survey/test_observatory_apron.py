# SPDX-License-Identifier: GPL-3.0-only
"""Source and contact guards for the stone apron at 360701428."""

from copy import deepcopy
from types import SimpleNamespace
import unittest

import numpy as np
import shapely as sh

from observatory_apron import SOURCE, bind_stone, east_return, lower_turf, placed_grade, stone_joint
from street_clearance import constraints


class ObservatoryApron(unittest.TestCase):
    def test_return_requires_an_open_joint_and_keeps_both_ends(self):
        old = np.zeros((1952, 3))
        stone = np.array([[0, 1, 2], [3, 156, 157]])
        side = np.array([[i - 6, i, i + 1] for i in range(1850, 1855)])
        old[stone.ravel(), 0] = np.arange(6) * 1.75 / 3
        old[155] = old[3]
        old[1850:1856, 0] = np.arange(6) * 2.71 / 5
        old[1844:1850] = old[1850:1856] - [0, 0, 0.25]
        pts = old.copy()
        with self.assertRaisesRegex(ValueError, "unverified"):
            east_return(old, pts, stone, side)
        pts[1855, 1] -= .023
        edits = east_return(old, pts, stone, side)
        self.assertEqual([e[0] for e in edits], list(range(1851, 1856)))
        np.testing.assert_allclose(pts[1850:1855], old[stone.ravel()[:5]], atol=1e-6)
        np.testing.assert_array_equal(pts[1855], old[1855])
        np.testing.assert_array_equal(pts[stone], old[stone])

    def test_buried_brick_corner_preserves_boundary_and_requires_both_original_covers(self):
        outer = np.array([[-1, 0, -1], [-1, 0, 3], [3, 0, 3], [3, 0, -1]], float)
        deck = outer[[[0, 1, 2], [2, 3, 0]]]
        before = deck + [0, 0.35, 0]
        pads = np.array([
            [[0, -0.1, 0], [1, 0.2, 1], [0, -0.1, 2]],
            [[1, 0.2, 1], [2, -0.1, 2], [0, -0.1, 2]],
        ])
        new = stone_joint(before, deck, pads)
        changed = np.argwhere(new != pads)
        np.testing.assert_array_equal(changed, [[0, 1, 1], [1, 0, 1]])
        np.testing.assert_array_equal(new[0, 1], new[1, 0])
        self.assertAlmostEqual(new[0, 1, 1], -0.012, delta=0.001)
        self.assertLessEqual(constraints(deck, new)[1].max(), -0.012)
        with self.assertRaisesRegex(ValueError, "original plinth"):
            stone_joint(deck, deck, pads)
        with self.assertRaisesRegex(ValueError, "visible"):
            stone_joint(before, deck + [2, 0, 0], pads)
        pads[1, 0, 1] += 0.001
        with self.assertRaisesRegex(ValueError, "broken"):
            stone_joint(before, deck, pads)

    def test_keep_disjoint_edits_and_reject_another_claim_before_modifying(self):
        unrelated = [3104, -761124, 10101, -299555, 10100]
        old = [{**SOURCE, "vertices": 6405, "rows": [unrelated]}]
        first = [24, -774002, 10444, -300128, 10212]
        bind_stone(old, 6405, [first])
        self.assertEqual(len(old), 1)
        self.assertEqual(old[0]["rows"], [first, unrelated])
        saved = deepcopy(old)
        with self.assertRaisesRegex(ValueError, "occupied"):
            bind_stone(old, 6405, [first])
        self.assertEqual(saved, old)

    def test_forecourt_uses_the_signed_stair_grade_without_mutating_a_grid(self):
        grid = np.full((14, 18), 1000, dtype=np.int16)
        source = SimpleNamespace(grid=grid, frame=dict(x=-800, z=-320, cell=2, cols=18))
        changes = [[18 * j + i, 1000, 961] for j in range(7, 12) for i in range(7, 14)]
        result = placed_grade(source, changes + [[1, 1000, 890]])
        self.assertEqual(np.sum(result.grid == 961), 35)
        self.assertEqual(result.grid.flat[1], 1000)
        self.assertTrue(np.all(source.grid == 1000))
        with self.assertRaisesRegex(ValueError, "extent"):
            placed_grade(source, changes[:-1])
        with self.assertRaisesRegex(ValueError, "stale"):
            placed_grade(result, changes)

    def test_one_vertical_shift_per_covered_corner_without_cutting_the_border(self):
        ring = np.array([[0, -0.05, 0], [0, -0.05, 2], [2, -0.05, 2], [2, -0.05, 0]], float)
        turf = np.asarray(
            [[a, b, [1, 0.06, 1]] for a, b in zip(ring, np.roll(ring, -1, axis=0), strict=True)]
        )
        top = np.array([[0.2, 0, 0.2], [0.2, 0, 1.8], [1.8, 0, 1.8], [1.8, 0, 0.2]])
        deck = top[[[0, 1, 2], [2, 3, 0]]]
        fitted = lower_turf(turf, deck, sh.Polygon(top[:, ::2]))
        np.testing.assert_array_equal(fitted[:, :2], turf[:, :2])
        np.testing.assert_array_equal(fitted[:, :, ::2], turf[:, :, ::2])
        self.assertEqual(len(np.unique(fitted[:, 2, 1])), 1)
        self.assertLessEqual(constraints(deck, fitted)[1].max(), -0.010)


if __name__ == "__main__":
    unittest.main()
