# SPDX-License-Identifier: GPL-3.0-only
"""Native 1 mm contacts around the original residential stair and apron."""

import unittest
from copy import deepcopy

import numpy as np
from huijing_bed import lower
from huijing_margin import front, zipper
from rim_geometry import Unbound

ANCHORS = {
    1986: [[-3000, -6775, 12000], [-3000, -6895, 10000], [-4000, -6834, 11000]],
    2013: [[-2700, -6888, 10200], [-3000, -6879, 10395], [-3000, -6775, 12000]],
    2011: [[-3000, -6887, 10200], [-3000, -6879, 10395], [-2700, -6888, 10200]],
    2005: [[-3000, -6895, 10000], [-3000, -6887, 10200], [-2700, -6888, 10200]],
}
LINE = (2, -3000, 10000, 12000)
PAVERS = {
    302: [[-14800, -7340, 5800], [-10500, -7192, 6800], [-10400, -7193, 6300]],
    303: [[-10500, -7192, 6800], [-6200, -7015, 7900], [-10400, -7193, 6300]],
    319: [[-6200, -7015, 7900], [-2300, -6950, 8200], [-6000, -7062, 6900]],
    1989: [[-11000, -7216, 6685]],
    1996: [[-3000, -6982, 8145]],
}


class HuijingMargin(unittest.TestCase):
    def test_use_exact_earth_and_grass_knots(self):
        panels = zipper(ANCHORS, *LINE)
        self.assertEqual(list(panels), [1986])
        children = panels[1986]
        for (a, b, c), (face, side) in zip(children, [(2013, 1), (2011, 0), (2005, 0)], strict=True):
            self.assertEqual([b, a], ANCHORS[face][side:side + 2])
            self.assertEqual(c, ANCHORS[1986][2])

    def test_no_unverified_span(self):
        missing = deepcopy(ANCHORS)
        del missing[2011]
        stacked = {**ANCHORS, 3000: ANCHORS[2013]}
        moved = deepcopy(ANCHORS)
        moved[2013][1][1] += 1
        for example in (missing, stacked, moved):
            with self.assertRaises(Unbound):
                zipper(example, *LINE)

    def test_pavement_and_two_real_cuts(self):
        rows = front(PAVERS)
        for stone, donor in ((302, 1989), (319, 1996)):
            self.assertEqual(rows[stone][0][1][::2], PAVERS[donor][0][::2])
            self.assertEqual(rows[stone][0][1], rows[stone][3][0])
        for patch in rows.values():
            for i in range(0, len(patch), 3):
                a, b, _ = patch[i]
                self.assertEqual(patch[i + 1][::2], [a, b])
                self.assertEqual(patch[i + 1][1], patch[i + 2][2])
        broken = deepcopy(PAVERS)
        broken[1989][0][2] += 1
        with self.assertRaises(Unbound):
            front(broken)

    def test_real_paving_bed_only_changes_interfering_corners(self):
        plate = np.asarray([PAVERS[319]], float) / 1000
        turf = np.array([[[-4875, -6997, 8000], [-5000, -6985, 8125], [-4875, -6987, 8125]]]) / 1000
        drops = lower(plate, turf)
        self.assertIn((-4875, -6997, 8000), drops)
        self.assertTrue(all(0 < mm <= 21 for mm in drops.values()))
        self.assertFalse(lower(plate, turf - [0, 0.05, 0]))
