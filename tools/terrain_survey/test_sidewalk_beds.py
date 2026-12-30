# SPDX-License-Identifier: GPL-3.0-only
"""Recheck the registered half-millimetre / two-millimetre boundary."""

import unittest
from types import SimpleNamespace

import numpy as np
from sidewalk_beds import SITES, parents, seat, split_corner
from street_clearance import constraints


class SidewalkBeds(unittest.TestCase):
    def setUp(self):
        # 6ba5be77c2a2c5c2, east edge of chunk 2 face 84 meets chunk 9
        # face 489. Both corners of the original edge differ by 0.5 mm.
        self.soil = np.array([
            [[-624, -.6065, -297], [-624, -.5675, -297.5], [-624.25, -.522, -297.25]],
            [[-624, -.568, -297.5], [-624, -.606, -297], [-623.75, -.6, -297.25]],
        ])
        self.road = np.array([
            [[-624.225, -.5505, -296.75], [-623.6, -.5855, -298], [-628.2, -.3935, -296.8]],
            [[-623.2, -.652, -296.75], [-623.6, -.586, -298], [-624.224, -.55, -296.75]],
        ])

    def test_cross_page_verge_preserves_both_yards(self):
        before = self.soil.copy()
        deck = self.road.copy()
        self.assertGreater(constraints(deck, before)[1].max(), .031)
        solved = seat(deck, self.soil, 2, 40)
        np.testing.assert_array_equal(self.soil, before)
        np.testing.assert_array_equal(self.road, deck)
        np.testing.assert_array_equal(solved[:, :, ::2], before[:, :, ::2])
        np.testing.assert_array_equal(solved[0, :2], solved[1, 1::-1])
        self.assertTrue(np.all(solved[:, :, 1] <= before[:, :, 1]))
        self.assertLessEqual(constraints(deck, solved)[1].max(), -.003999)

    def test_do_not_reunite_separate_levels_or_expand_the_cut(self):
        with self.assertRaises(ValueError):
            seat(self.road, self.soil, 2, 20)
        shifted = self.soil.copy()
        shifted[1, 0, 1] += .01
        with self.assertRaisesRegex(ValueError, "different sidewalk levels"):
            seat(self.road, shifted, 2, 40)
        with self.assertRaisesRegex(ValueError, "lattice or depth"):
            seat(self.road, self.soil, 2, 401)

    def test_rice_tiles_keep_half_millimetres_while_turf_uses_millimetres(self):
        # WSP c36154ba7264d7cc/6/217, 38233c8c657b9fad/17/399.
        tile = np.array([[[1207.03, -16.385, -634], [1208.421, -16.343, -634.701],
                          [1207.03, -16.3965, -634.701]]])
        turf = np.array([[[1207, -16.375, -635], [1207, -16.325, -633], [1209, -16.31, -635]]])
        solved = seat(tile, turf, 1, 44)
        self.assertLessEqual(constraints(tile, solved)[1].max(), -.003999)
        self.assertLessEqual(np.max(turf - solved), .044001)
        np.testing.assert_array_equal(solved, np.round(solved, 3))

    def test_dingying_split_preserves_the_original_straight_edge(self):
        row = next(v for v in SITES if v["site"] == "dingying-door")
        original = np.array([
            [[-194.25, -1.589, 386.25], [-194, -1.683, 386.25], [-194.125, -1.634, 386.125]],
            [[-194, -1.683, 386.25], [-194, -1.679, 386], [-194.125, -1.634, 386.125]],
        ])
        after = original.copy()
        after[0, 0, 1] = -1.621
        split_corner(original, after, [626, 630], row["split"])
        np.testing.assert_array_equal(after[:, :, ::2], original[:, :, ::2])
        np.testing.assert_allclose(after[:, 2, 1], [-1.65, -1.65], atol=1.e-9, rtol=0)
        np.testing.assert_array_equal(after[0, 1], after[1, 0])
        for i, j in [(0, 0), (0, 1), (1, 2)]:
            changed = original.copy()
            changed[i, j, 1] += .001
            with self.assertRaisesRegex(ValueError, "split"):
                split_corner(changed, changed.copy(), [626, 630], row["split"])
        with self.assertRaisesRegex(ValueError, "split"):
            split_corner(original, after, [626, 630], row["split"])

    def test_taishan_west_keeps_the_existing_stone_and_shared_lattice(self):
        stone = np.array([[[1140.4, -8.88, 464.5], [1138, -8.96, 468.6], [1142.8, -8.88, 466.7]]])
        grass = np.array([
            [[1139, -8.938, 468], [1139, -8.964, 468.5], [1139.25, -8.954, 468.25]],
            [[1139.5, -8.942, 468], [1139, -8.938, 468], [1139.25, -8.954, 468.25]],
        ])
        limit = next(v["limitMM"] for v in SITES if v["site"] == "taishan20-west")
        after = seat(stone, grass, 2, limit)
        self.assertGreater(constraints(stone, grass)[1].max(), .0027)
        self.assertLess(constraints(stone, after)[1].max(), -.005)
        expected = grass.copy()
        expected[0, 0, 1] = expected[1, 1, 1] = -8.946
        np.testing.assert_array_equal(after, expected)

    def test_changed_stone_or_mask_stops_the_build(self):
        row = next(v for v in SITES if v["site"] == "wood")
        page, chunk, band, fragment, size, *_ = row["fragments"][0]
        site = SimpleNamespace(index={(page, chunk): 0},
                               blocks=[[page, chunk, band, fragment, size, size]],
                               frames=[[size, 0, 0, 0, .002, size, True]])
        with self.assertRaisesRegex(ValueError, "frame"):
            parents(site, row)
        site.frames[0][-1] = False
        site.rows = lambda _: slice(0, 1)
        site.faces = np.zeros(1, dtype=[("ink", "u1", 4)])
        site.ids = np.array([1185])
        with self.assertRaisesRegex(ValueError, "surface"):
            parents(site, row)


if __name__ == "__main__":
    unittest.main()
