# SPDX-License-Identifier: GPL-3.0-only
"""Exercise shared support interpolation with neither a WSP nor private survey data."""

import unittest

import numpy as np
import shapely as sh
from apron_grade import check, fit
from game_relief import field
from stair_paving import contact_cells
from street_clearance import constraints


def bank(points):
    # Only vertices are measured. Use exactly the fixed diagonal of the
    # contact cells between them, even on the far side of the crest.
    x, z = np.meshgrid(np.arange(5) * 0.5, np.arange(5) * 0.5)
    grid = 0.23 * np.maximum(0, 1 - np.abs(x - 1) - np.abs(z - 1))
    return field(grid, points[..., 0], points[..., 2], {"x": 0, "z": 0, "cell": 0.5})


def weight(points):
    return np.ones(len(points))


def patch():
    a, b, c, d = np.array([[0, 0, 0], [0, 0, 2], [2, 0, 2], [2, 0, 0]], float)
    return {2: np.array([a, b, c]), 8: np.array([c, d, a])}


def assemble(deck):
    return fit(deck, bank, {}, weight, sh.box(0, 0, 2, 2), offset=0)


class ApronTests(unittest.TestCase):
    def test_both_owners_cross_raised_support(self):
        before = patch()
        out = assemble(before)
        for k, t in out.items():
            self.assertEqual(len(t) % 2, 1)
            self.assertLessEqual(len(t), 127)
            self.assertEqual(float(t[:, :, 1].max()), 0.23)
            self.assertEqual(float(before[k][:, 1].max()), 0)
        deck = np.vstack(list(out.values()))
        xz, diff, _ = constraints(contact_cells(bank, deck), deck)
        # The crest and the join across the two owners must agree to
        # the nearest mm. The last decimetre tapers into straight,
        # unsplit edges. There the independent perimeter check applies
        # as well as a 15 mm cap, tighter than the 25 mm on site.
        core = (np.abs(xz - 1) <= 0.9).all(axis=1)
        self.assertTrue(core.any() and (~core).any())
        self.assertLess(max(abs(diff[core])), 0.00051)
        self.assertLess(max(abs(diff[~core])), 0.015)
        check(before, out)

    def test_order_keeps_identical_stations(self):
        a = patch()
        forward = assemble(a)
        backward = assemble(dict(reversed(a.items())))
        for k in a:
            np.testing.assert_array_equal(forward[k], backward[k])

    def test_reject_one_sided_height_change_even_if_the_outline_matches(self):
        a = patch()
        a[2][0, 1] += 0.005
        with self.assertRaisesRegex(ValueError, "unbound"):
            assemble(a)
        a = patch()
        out = assemble(a)
        out[2][0, 0, 1] += 0.001
        with self.assertRaisesRegex(ValueError, "opened seam"):
            check(a, out)

    def test_reject_overlap_missing_and_unpaired_faces(self):
        a = patch()
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            assemble({**a, 9: a[8]})
        out = assemble(a)
        out[2] = out[2][:-1]
        with self.assertRaisesRegex(ValueError, "unpaired"):
            check(a, out)
        out = assemble(a)
        out[2] = out[2][:-2]
        with self.assertRaisesRegex(ValueError, "gap"):
            check(a, out)
