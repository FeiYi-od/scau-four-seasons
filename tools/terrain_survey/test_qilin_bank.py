# SPDX-License-Identifier: GPL-3.0-only
"""Two blended end returns and the paired split beneath the Qilin steps."""

import unittest

import numpy as np
from qilin_bank import breaks, links, settle, weight


class QilinBank(unittest.TestCase):
    def test_blended_first_child_matches_client_on_either_lattice(self):
        records = [
            (
                [101, 102, 103],
                [21700, -5733, 100, 24500, -5895, -1000, 18800, -6440, -1000],
                [23914, -5878, -914],
                102,
            ),
            (
                [100, 102, 100],
                [-21050, -4150, 6900, -19850, -4409, 8000, -19850, -4265, 5850],
                [-20250, -4304, 6864],
                101,
            ),
        ]
        for shades, source, new, expected in records:
            ink = [t for alpha in shades for t in [174, 170, 153, alpha]]
            self.assertEqual(weight(ink, source, new), expected)
            self.assertNotEqual(expected, shades[0])
            ink[7] = 4
            with self.assertRaises(ValueError):
                weight(ink, source, new)

    def test_both_hanging_nodes_stay_on_their_existing_three_dimensional_chords(self):
        a = [1120800, -13298, -533600]
        b = [1124500, -13290, -533000]
        c = [1122000, -13528, -533000]
        old = {
            (18, 2983): np.array(
                [[[1119000, -13642, -533000], [1120800, -13608, -533000], a]]
            ),
            (18, 2990): np.array([[b, [1122650, -13294, -533300], a]]),
            (18, 2991): np.array([[a, [1121280, -13390, -533360], c]] * 3),
        }
        revised = settle(old, {tuple(a[::2])}, lambda p: np.full(p.shape[:-1], -13.460))
        new = revised[18, 2983][0, 2]
        self.assertEqual(new.tolist(), [1120800, -13458, -533600])
        self.assertTrue((revised[18, 2990][0, 1] * 2 == new + b).all())
        self.assertTrue(
            (revised[18, 2991][0, 1] * 5 == 3 * new + 2 * np.array(c)).all()
        )
        np.testing.assert_array_equal(old[18, 2983][0, 2], a)

    def test_only_a_two_sided_edge_gets_paired_refinement(self):
        a = [1126500, -12752, -535100]
        b = [1126500, -13166, -533000]
        west = np.array([[b, a, [1120800, -13458, -533600]]])
        east = np.array([[b, [1132300, -12636, -534500], a]])

        def height(p):
            return np.interp(
                p[:, 2], [-535100, -534000, -533000], [-12752, -13086, -13166]
            )

        cases = {(18, 2975): west, (18, 2974): east}
        result = breaks(links(cases), height)
        self.assertEqual(len(result), 1)
        points = next(iter(result.values()))
        self.assertTrue(len(points) > 0 and len(points) % 2 == 0)
        self.assertTrue(np.all(points[:, 0] == 1126500) and not np.any(points % 2))
        self.assertFalse(breaks(links({(18, 2975): west}), height))


if __name__ == "__main__":
    unittest.main()
