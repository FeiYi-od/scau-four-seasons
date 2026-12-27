# SPDX-License-Identifier: GPL-3.0-only
"""Local checks independent of any campus capture."""

import unittest

import numpy as np

from southwest import bank, level, lower
from street_clearance import constraints


class Forecourt(unittest.TestCase):
    def test_thin_oblique_plate_over_shared_nodes(self):
        # The crossing is wholly inside a 2 m survey cell. None of its four
        # sample points observes a plate and its diagonal must stay closed.
        cell = np.array([[[0., .37, 0], [0, .43, 2], [2, .36, 0]],
                         [[2., .4, 2], [2, .36, 0], [0, .43, 2]]])
        slab = np.array([[[.4, .1, .5], [1.7, .13, 1.9], [1.75, .13, 1.9]]])
        self.assertTrue(np.isneginf(level(slab, cell.reshape(-1, 3))).all())

        def capacity(v):
            # Fix the north-west corner. The remaining vertices must
            # satisfy all crossing constraints at centimetre precision.
            active = np.any(v[:, ::2] != 0, axis=1)
            return np.zeros(len(v)), .8 * active, np.ones(len(v))

        fitted = lower(slab, cell, .01, .8, .01, capacity)
        np.testing.assert_array_equal(cell[:, :, ::2], fitted[:, :, ::2])
        np.testing.assert_array_equal(cell[0, 0], fitted[0, 0])
        np.testing.assert_array_equal(fitted[0, 1:], fitted[1, 2:0:-1])
        self.assertLess(constraints(slab, fitted)[1].max(), -.009999)

    def test_impossible_cut_cannot_escape_depth_cap(self):
        soil = np.array([[[0., 0., 0.], [0., 0., 1.], [1., 0., 0.]]])
        bounds = (np.zeros(3), np.full(3, .8), np.ones(3))
        with self.assertRaisesRegex(ValueError, "excavation limit"):
            lower(soil - [0., .80, 0.], soil, .01, .8, .01, lambda _: bounds)

    def test_unknown_child_vertices_stop_before_editing_source(self):
        wrong = [107, [0] * 9, [0] * 63]
        row = ["fff2b64fe9898f5a", 7, 1340, 193, 193, 8, [], [wrong]]
        for fans in ([], [row], [row, row]):
            with self.subTest(blocks=len(fans)), self.assertRaisesRegex(ValueError, "forecourt seam"):
                bank(None, fans)
        self.assertEqual(wrong[2], [0] * 63)
