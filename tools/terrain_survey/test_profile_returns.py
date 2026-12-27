# SPDX-License-Identifier: GPL-3.0-only
"""Check the full gap in side view against the measured profiles."""

import unittest

import numpy as np
import shapely as sh
from profile_returns import join_profiles
from rim_geometry import Unbound
from roadside_returns import clear_side

# WSP cc6dfd728da48cb8/23/4 and 3 opposite cbf5a1c7cd3205a9/24/162..165.
PAVING = np.array(
    [[-285000, 2005, 521000], [-284800, 2537, 532400], [-284600, 2893, 544000]]
)
LANE = np.array(
    [
        [-285000, 1998, 521000],
        [-284900, 2282, 526700],
        [-284800, 2522, 532400],
        [-284700, 2724, 538200],
        [-284600, 2888, 544000],
    ]
)


class ProfileReturns(unittest.TestCase):
    def test_four_changes_of_order_on_two_long_edges(self):
        for i in (0, 1):
            lip = PAVING[i : i + 2][::-1]
            lane = LANE[2 * i : 2 * i + 3]
            patch = join_profiles(lip, lane, 1)
            self.assertEqual(len(patch), 8)
            normal = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
            self.assertFalse(np.any(normal[:, 1]))
            self.assertTrue(np.all(normal[:, 0] * normal[0, 0] > 0))
            dx, _, dz = lip[1] - lip[0]
            x, _, z = (patch - lip[0]).transpose(2, 0, 1)
            np.testing.assert_array_equal(dx * z, dz * x)
            sheets = sh.polygons(patch[:, :, [2, 1]])
            whole = sh.union_all(sheets)
            self.assertAlmostEqual(sh.area(sheets).sum(), whole.area)
            # Independent intersection in the Z/Y plane. The signed
            # outline turns through both exchanges of grade.
            opening = sh.make_valid(sh.Polygon(np.vstack([lip, lane])[:, [2, 1]]))
            self.assertAlmostEqual(opening.difference(whole).area, 0)
            self.assertEqual(whole.bounds[::2], opening.bounds[::2])
            for z, y in np.unique(patch[:, :, [2, 1]].reshape(-1, 2), axis=0):
                a = np.interp(z, lip[::-1, 2], lip[::-1, 1])
                b = np.interp(z, lane[:, 2], lane[:, 1])
                self.assertLess(max(min(a, b) - y, y - max(a, b)), 1)
            back = join_profiles(lip[::-1], lane[::-1], 1)
            self.assertTrue(sh.union_all(sh.polygons(back[:, :, [2, 1]])).equals(whole))

    def test_collinear_grass_fan_keeps_its_true_midpoint(self):
        # 86a67714ebd0017a/27/0 against 20/283 and its last fan child.
        lip = [[-288200, -2616, 452000], [-288400, -654, 480800]]
        chain = [
            [-288400, -656, 480800],
            [-288300, -1636, 466400],
            [-288200, -2616, 452000],
        ]
        patch = join_profiles(lip, chain, 2)
        self.assertEqual(patch.tolist(), [[lip[1], lip[0], chain[0]]])
        # A real bend cannot be collapsed to bypass an off-grid station.
        chain[1][1] += 2
        with self.assertRaisesRegex(Unbound, "off-grid chord station"):
            join_profiles(lip, chain, 2)

    def test_exact_crossing_and_boundaries_which_already_meet(self):
        edge = [[0, 0, 0], [0, 0, 8]]
        other = [[0, 2, 8], [0, -2, 0]]
        patch = join_profiles(edge, other, 2)
        self.assertEqual(len(patch), 2)
        self.assertTrue(all([0, 0, 4] in p for p in patch.tolist()))
        self.assertEqual(len(join_profiles(edge, edge[::-1], 2)), 0)

    def test_jumps_nonlattice_points_and_irreversible_rounding_are_rejected(self):
        lip = [[0, 0, 0], [0, 0, 8]]
        for chain in (
            [[0, 0, 0], [0, 0, 8]],
            [[0, 0, 8], [2, 0, 4], [0, 0, 0]],
            [[0, 0, 8], [0, 0, 2], [0, 0, 6], [0, 0, 0]],
            [[0, 0, 6], [0, 0, 0]],
            [[0, 2, 8], [0, 1, 4], [0, 0, 0]],
            [[0, 4, 8], [0, -2, 0]],
        ):
            with self.subTest(chain=chain), self.assertRaises(Unbound):
                join_profiles(lip, chain, 2)
        # A diagonal with no lattice station must not get a folded quad.
        with self.assertRaisesRegex(Unbound, "unrepresentable"):
            join_profiles([[0, 0, 0], [1, 0, 10]], [[1, 1, 10], [0, -1, 0]], 1)

    def test_preserve_the_wall_turning_at_the_far_end(self):
        lip = PAVING[:2]
        clear_side(lip, np.array([[PAVING[0], LANE[0], [-285200, 1311, 509400]]]))
        clear_side(lip, np.array([[PAVING[1], LANE[2], 2 * PAVING[1] - PAVING[0]]]))
        with self.assertRaisesRegex(Unbound, "existing"):
            clear_side(lip, np.array([[PAVING[1], LANE[2], LANE[1]]]))


if __name__ == "__main__":
    unittest.main()
