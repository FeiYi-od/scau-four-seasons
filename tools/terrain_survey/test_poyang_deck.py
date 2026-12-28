# SPDX-License-Identifier: GPL-3.0-only
"""Geometry and provenance rules for the live 962341680 road crossing."""

import unittest
from types import SimpleNamespace

import numpy as np
from poyang_deck import (
    CONCRETE,
    SOURCE,
    corners,
    parts,
    pressure,
    rounded,
    validate,
    validate_column,
)
from street_clearance import constraints


def strip(lo, hi, y):
    a, b, c, d = [lo, y, 0], [lo, y, 1], [hi, y, 1], [hi, y, 0]
    return np.array([[a, b, c], [a, c, d]], float)


class PoyangDeck(unittest.TestCase):
    def test_centre_of_channel_cannot_break_the_bridge_underside(self):
        water = strip(0.48, 0.52, 0.025)
        underside = strip(0, 1, -0.14)
        underside[:, :, 1] += pressure(underside, water, 0.09)
        self.assertGreaterEqual(constraints(water, underside)[1].min(), 0.08999)
        self.assertAlmostEqual(underside[0, 0, 1], underside[1, 0, 1])
        with self.assertRaisesRegex(ValueError, "abutment"):
            pressure(underside, strip(3, 4, -1), 0.09)

    def test_signed_winding_preserves_collapsed_top_and_foot(self):
        cap = strip(0, 1, 0.0)
        overlapping = np.concatenate((cap, cap[:, ::-1]))
        high, span = corners(overlapping)
        self.assertTrue(high[:2].all())
        self.assertFalse(high[2:].any())
        self.assertFalse(span.any())

    def test_banks_and_abutment_paving_excluded(self):
        approach = np.array([[-367.8, -6.76, 302.4], [-368.1, -6.75, 300.2], [-368.7, -6.72, 302.2]])
        plate = np.array([[-368.7, -6.821, 306.8], [-368.7, -6.495, 302.2], [-371.1, -6.572, 302.2]])
        rows = np.stack((approach, plate, plate + [64, 0, 0]))
        masks = parts(rows, np.array([CONCRETE, [119, 124, 124, 0], [119, 124, 124, 0]]))
        self.assertEqual(np.logical_or.reduce(list(masks.values())).tolist(), [False, True, False])

    def test_no_unsigned_face_column_or_source_override(self):
        address = ["bbabc238a88025e1", 5, 2333, 297]
        before = [0, 0, 0, 100, 0, 0, 0, 0, 100]
        after = before.copy()
        after[1] = 1123
        q = np.array([[1, 2, 3], [2, 2, 3], [2, 1, 3], [1, 1, 3]])
        site = SimpleNamespace(
            frames=[[0, 0, 0, 0, 0.001]],
            blocks=[["block", 0, 1]],
            poyang_changes={(0, tuple(CONCRETE), tuple(before), tuple(after)): (tuple(address), 14)},
            poyang_panels={(0, 14, rounded(q), tuple(CONCRETE))},
            sample=lambda i, k: (before, CONCRETE),
        )
        part = {"source": SOURCE, "terrain": [[*address, before, after]]}
        shift = np.array([1.123, 0.0, 0.0])
        validate(site, 0, part, CONCRETE, after, shift)
        validate_column(site, 0, 14, q, CONCRETE)
        with self.assertRaisesRegex(ValueError, "unsigned"):
            validate(site, 0, {**part, "source": "wrong"}, CONCRETE, after, shift)
        with self.assertRaisesRegex(ValueError, "unsigned"):
            validate(site, 0, part, CONCRETE, after, shift + 0.001)
        with self.assertRaisesRegex(ValueError, "unsigned"):
            validate_column(site, 0, 14, q + [0.01, 0, 0], CONCRETE)
        with self.assertRaisesRegex(ValueError, "unsigned"):
            validate_column(site, 0, 15, q, CONCRETE)
