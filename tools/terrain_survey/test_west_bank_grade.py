# SPDX-License-Identifier: GPL-3.0-only
"""Small checks for the west bank on the signed half-mm lattice."""

import unittest

import numpy as np

from west_bank_grade import _boundary, _cuts, _fan


def lip(z=-392.4):
    a, b = (-4000, 0, round(z * 2000)), (4000, 0, round(z * 2000))
    return np.array([[a, b, (0, 0, a[2] - 4000)], [b, a, (0, 0, a[2] + 4000)]])


def ground(p):
    return -0.15 * np.maximum(0.0, 1.0 - abs(p[..., 0]) / 2)


class Bank(unittest.TestCase):
    def test_north_lip_shares_every_new_knot_and_keeps_every_old_edge(self):
        soil = lip()
        cuts = _cuts(soil, ground)
        self.assertEqual(len(cuts), 2)
        fans = []
        for tri in soil:
            edge = tuple(tri[0]), tuple(tri[1])
            np.testing.assert_array_equal(cuts[edge], cuts[edge[::-1]][::-1])
            part = _fan(tri, cuts[edge], ground)
            self.assertEqual(len(part) % 2, 1)
            self.assertLess(part[:, :, 1].min(), -260)
            fans.extend(part)
        self.assertEqual(_boundary(soil), _boundary(np.asarray(fans)))

    def test_stay_off_open_edges_flat_recesses_and_other_banks(self):
        self.assertFalse(_cuts(lip()[:1], ground))
        self.assertFalse(_cuts(lip(-400), ground))
        self.assertFalse(_cuts(lip(), lambda p: -ground(p)))
        self.assertFalse(_cuts(lip(), lambda p: np.full(p.shape[:-1], -0.24)))
        other_floor = lip()
        other_floor[1, :, 1] += 2000
        self.assertFalse(_cuts(other_floor, ground))

    def test_refuse_duplicate_or_misdirected_owners(self):
        pair = lip()
        with self.assertRaisesRegex(ValueError, "overbooked"):
            _cuts(pair[[0, 1, 1]], ground)
        with self.assertRaisesRegex(ValueError, "unpaired"):
            _cuts(pair[[0, 0]], ground)
