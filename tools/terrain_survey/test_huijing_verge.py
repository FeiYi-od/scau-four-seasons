# SPDX-License-Identifier: GPL-3.0-only
"""Huijing west, north planting strip, in the original 1 mm page."""

import unittest
from types import SimpleNamespace

import numpy as np
import shapely as sh

from game_relief import FACES
from huijing_verge import check_opening, grade_targets, zipper


class HuijingVerge(unittest.TestCase):
    def setUp(self):
        # 954e7bfadafd651a/7:422 and its four bordering pavers, after support fit.
        a, f, g, h, i, j, e = [
            [-242000, -4604, 569400],
            [-238500, -4634, 569100],
            [-235100, -4665, 568900],
            [-231600, -4694, 568600],
            [-228200, -4714, 568400],
            [-223600, -4735, 567800],
            [-219000, -4734, 567300],
        ]
        self.split = np.array([[f, g, h], [h, i, j], [f, e, a], [f, h, j], [e, f, j]])
        self.border = np.array(
            [
                [-242000, -4596, 569400],
                [-236200, -4653, 568800],
                [-230500, -4697, 568300],
                [-224700, -4721, 567800],
                [-219000, -4731, 567300],
            ]
        )

    def test_exact_empty_strip_and_two_stepped_ends(self):
        patch = zipper(self.split, self.border)
        self.assertEqual(patch.shape, (11, 3, 3))
        before = sh.union_all(sh.polygons(self.split[:, :, ::2]))
        top = sh.polygons(patch[:8, :, ::2])
        after = sh.union_all(top)
        self.assertEqual((after - before).area, 810000)
        self.assertFalse((before - after).area)
        self.assertEqual(sh.area(top).sum(), after.area)
        self.assertEqual(sh.area(sh.polygons(patch[8:, :, ::2])).sum(), 0)
        self.assertTrue(after.contains(sh.Point(-232700, 568544)))
        self.border[-1, 1] -= 3
        with self.assertRaisesRegex(ValueError, "terminal"):
            zipper(self.split, self.border)

    def test_never_close_an_already_overlaid_course(self):
        site = SimpleNamespace(
            frames=[[1, -216, -7, 551, 0.001, 1, False]],
            rows=lambda _: slice(1),
            faces=np.zeros(1, dtype=FACES),
        )
        site.faces["p"][0] = self.split[2] * 0.001
        check_opening(site, self.border)
        site.faces["p"][0] = self.border[[0, 2, 1]] * 0.001
        with self.assertRaisesRegex(ValueError, "occupied"):
            check_opening(site, self.border)

    def test_north_tip_requires_the_original_half_mm_kerb_and_matching_support(self):
        pin = np.array([-228200, -4708, 569400])
        heights = np.array(
            [-4.6295, -4.66, -4.689, -4.709, -4.7195, -4.72, -4.73, -4.709, -4.709]
        )
        lift = grade_targets(lambda _: heights, pin)
        self.assertEqual(len(lift), 9)
        self.assertEqual(lift[-228200, -4777, 569400], -4708)
        with self.assertRaisesRegex(ValueError, "curb"):
            grade_targets(lambda _: heights, pin + [1, 0, 0])
        with self.assertRaisesRegex(ValueError, "grade"):
            grade_targets(lambda _: np.r_[-4.9, heights[1:]], pin)


if __name__ == "__main__":
    unittest.main()
