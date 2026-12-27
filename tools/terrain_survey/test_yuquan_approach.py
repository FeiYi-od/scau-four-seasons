# SPDX-License-Identifier: GPL-3.0-only
"""Yuquan abutment closure without a campus installation."""

import unittest

import numpy as np
from yuquan_approach import ROAD, join, strip


def sample(south):
    x, z = (-441.5, -196.6) if south else (-439.1, -236.8)
    centre = np.array([x, 0, z])
    end = np.array([[-4.6, 0, -0.30], [0, 0, 0], [4.6, 0, 0.30]])
    road = np.array([[-6, -0.018, -4], [-6, -0.018, 4], [6, -0.018, 4], [6, -0.018, -4]]) + centre
    return road[[[0, 1, 2], [0, 2, 3]]], (end + centre)[None]


class YuquanApproach(unittest.TestCase):
    def test_joins_both_exact_end_lines_then_meets_the_refined_bed(self):
        for south, count in [(True, 32), (False, 28)]:
            road, deck = sample(south)
            support = strip(south, road, lambda p: np.full(len(p), -0.02), deck)
            self.assertEqual(len(support), count)
            n = np.cross(support[:, 1] - support[:, 0], support[:, 2] - support[:, 0])
            self.assertTrue((n[:, 1] > 0).all())
            delta = support - deck[0, 1]
            station = (delta[:, :, 2] * 0.46 - delta[:, :, 0] * 0.03) / (0.46**2 + 0.03**2)
            station *= 1 if south else -1
            self.assertGreaterEqual(station.min(), -0.0001)
            self.assertAlmostEqual(station.max(), 5 if south else 3)
            np.testing.assert_allclose(support[np.isclose(station, 0), 1], 0)
            np.testing.assert_allclose(support[np.isclose(station, station.max()), 1], -0.02)

    def test_a_shortened_road_or_a_high_bank_cannot_take_the_grade(self):
        road, deck = sample(True)
        with self.assertRaisesRegex(ValueError, "outside asphalt"):
            strip(True, road[:1], lambda p: np.zeros(len(p)), deck)
        with self.assertRaisesRegex(ValueError, "Steep"):
            strip(True, road, lambda p: np.ones(len(p)), deck)
        deck[0, 0, 0] += 0.1
        with self.assertRaisesRegex(ValueError, "Missing"):
            strip(True, road, lambda p: np.zeros(len(p)), deck)

    def test_only_the_missing_return_on_an_opposing_edge(self):
        a = np.array([[0, 0, 0], [1000, 0, 0]])
        b = np.array([[1000, 0, 0], [0, 1, 0]])
        self.assertEqual(len(join(a, b, ROAD)), 1)
        b[0, 1] = 30
        self.assertEqual(len(join(a, b, ROAD)), 2)
        for other in [a, b + [0, 0, 1], b - [0, 10, 0], b + [0, 21, 0], a[::-1]]:
            with self.assertRaises(ValueError):
                join(a, other, ROAD)
