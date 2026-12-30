# SPDX-License-Identifier: GPL-3.0-only
"""Numerical controls for mixed authoring precision and post-grade walks."""

import unittest

import numpy as np

from bind_grade import CLEAR, huashan_rows, lattice, signed_work, sweep
from street_clearance import constraints


class GradeJoins(unittest.TestCase):
    def test_huashan_control_preserves_only_unchanged_survey_contacts(self):
        def row(key, value):
            return dict(page=key, chunk=1, fragment=0, frame=[10, -1152, 4, -200, .001],
                        corners=[[value]], fans=[])

        def packet(*rows):
            return dict(geometry="mesh", sitefit="sites", relief="grade", rows=list(rows))

        signed = packet(row("a", 10), row("b", 20), row("remove", 1))
        # Both local bakes round a differently from the signed version.
        # A changed corner, new row and removed row must still pass through.
        before = packet(row("a", 11), row("b", 20), row("remove", 1))
        after = packet(row("new", 1), row("b", 26), row("a", 11))
        merged = huashan_rows(after, signed, before)
        self.assertEqual(merged["rows"], [row("a", 10), row("b", 26), row("new", 1)])
        with self.assertRaisesRegex(ValueError, "stale Huashan control"):
            huashan_rows(after, signed, dict(before, geometry="other"))
        with self.assertRaisesRegex(ValueError, "empty Huashan control"):
            huashan_rows(after, signed, packet())
        with self.assertRaisesRegex(ValueError, "duplicate grade block"):
            huashan_rows(after, signed, packet(row("a", 11), row("a", 11)))
        distant = dict(row("other", 8), frame=[10, 0, 0, 0, .001])
        with self.assertRaisesRegex(ValueError, "control outside Huashan"):
            huashan_rows(after, signed, packet(row("a", 11), distant))
        with self.assertRaisesRegex(ValueError, "outside Huashan"):
            huashan_rows(packet(row("b", 26), distant), signed, before)

    def test_choose_the_actual_coarse_height_and_do_not_join_different_floors(self):
        self.assertEqual(lattice([-6121, -6120], [1, 4]), -6120)
        self.assertEqual(lattice([81, 82, 80], [1, 2, 4]), 80)
        self.assertEqual(lattice([80, 82, 81], [4, 2, 1]), 80)
        self.assertIsNone(lattice([80, 83], [4, 1]))
        self.assertIsNone(lattice([80, 81, 82], [4, 1, 1]))
        self.assertIsNone(lattice([81, 82], [1, 1]))
        self.assertIsNone(lattice([80, 80], [4, 1]))

    def test_fit_only_the_shared_extent_and_preserve_the_terrain_lattice(self):
        # No vertex of the soil falls inside the narrow plate.
        deck = np.array([[[0.9, 0.0, -0.1], [1.0, 0.0, 2.1], [1.1, 0.0, -0.1]]])
        earth = np.array(
            [
                [[0.0, 0.04, 0.0], [0.0, 0.04, 1.0], [2.0, 0.04, 0.0]],
                [[2.0, 0.04, 0.0], [0.0, 0.04, 1.0], [2.0, 0.04, 1.0]],
                [[10.0, 0.02, 10.0], [10.0, 0.02, 11.0], [12.0, 0.02, 10.0]],
            ]
        )
        mesh, source = signed_work(earth, deck)
        self.assertIs(mesh, earth)
        np.testing.assert_array_equal(source, np.arange(3))
        fitted = sweep(deck, mesh, {})
        np.testing.assert_array_equal(fitted[:, :, ::2], earth[:, :, ::2])
        np.testing.assert_array_equal(fitted[0, 1:], fitted[1, [1, 0]])
        np.testing.assert_array_equal(fitted[-1], earth[-1])
        np.testing.assert_allclose(fitted * 500, np.rint(fitted * 500))
        self.assertLessEqual(max(constraints(deck, fitted)[1]), -CLEAR + 1e-8)
        np.testing.assert_array_equal(sweep(deck, fitted, {}), fitted)
        with self.assertRaisesRegex(ValueError, "refine"):
            sweep(deck, earth + [0.0, 1.0, 0.0], {})

    def test_refuse_an_unpaired_steep_boundary(self):
        deck = np.array([[[0.9, 0.0, -0.1], [1.0, 0.0, 2.1], [1.1, 0.0, -0.1]]])
        earth = np.array([[[0.0, 0.24, 0.0], [0.0, 0.24, 1.0], [2.0, 0.24, 0.0]]])
        with self.assertRaisesRegex(ValueError, "border"):
            signed_work(earth, deck)


if __name__ == "__main__":
    unittest.main()
