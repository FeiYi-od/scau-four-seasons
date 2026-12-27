# SPDX-License-Identifier: GPL-3.0-only
"""Horizontal paint and end-cap checks independent of the live campus."""

import unittest

import numpy as np
from qilin_stripes import drape, finish
from street_clearance import constraints


def strip(lo, hi, y0, y1):
    a, b, c, d = [lo, y0, 0], [lo, y0, 1], [hi, y1, 1], [hi, y1, 0]
    return np.array([[a, b, c], [a, c, d]], float)


class QilinStripes(unittest.TestCase):
    def test_grid_misses_a_narrow_crest(self):
        road = np.concatenate(
            (
                strip(0, 0.447, 0, 0),
                strip(0.447, 0.45, 0, 0.018),
                strip(0.45, 0.453, 0.018, 0),
                strip(0.453, 1, 0, 0),
            )
        )
        stripe = strip(0, 1, 0.22, 0.23)
        stripe[:, :, 1] = drape(road, stripe)
        _, gap, _ = constraints(road, stripe)
        self.assertGreaterEqual(gap.min(), 0.0057)
        self.assertLess(gap.max(), 0.025)
        self.assertEqual(stripe[0, 0, 1], stripe[1, 0, 1])
        self.assertEqual(stripe[0, 2, 1], stripe[1, 1, 1])

    def test_second_storey_below_road_does_not_pull_paint_down(self):
        paint = strip(0, 1, 0.20, 0.23)
        paint[1, 0, 1] -= 0.0005
        active = strip(0, 1, 0.0, 0.03)
        hidden = strip(0, 1, -0.16, -0.09)
        h = drape(np.concatenate((active, hidden)), paint)
        np.testing.assert_allclose(h - active[:, :, 1], 0.006, atol=0.00025)

    def test_unsupported_overpass_or_deck_change_fails_closed(self):
        paint = strip(0, 1, 0.22, 0.23)
        with self.assertRaisesRegex(ValueError, "unsupported"):
            drape(np.concatenate((strip(0, 0.499, 0, 0), strip(0.501, 1, 0, 0))), paint)
        for y in (-0.6, 0.55):
            with self.assertRaisesRegex(ValueError, "changed Qilin deck"):
                drape(strip(0, 1, y, y), paint)

    def test_cap_shares_top_and_preserves_extrusion(self):
        paint = strip(0, 1, 0.20, 0.23)
        edge = np.array(
            [[[1, 0.23, 0], [1, 0.23, 1], [1, 0.21, 1]], [[1, 0.23, 0], [1, 0.21, 1], [1, 0.21, 0]]]
        )
        fitted = finish(paint, paint[:, :, 1] - 0.19, edge)
        np.testing.assert_allclose(fitted, edge[:, :, 1] - 0.19)
        with self.assertRaisesRegex(ValueError, "detached"):
            finish(paint, paint[:, :, 1] - 0.19, edge + [0.01, 0, 0])
