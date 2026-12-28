# SPDX-License-Identifier: GPL-3.0-only
"""Raised soil is a distinct support, never a height edit to a walking lane."""

import unittest

import numpy as np
from entry_planting import seat


class PlanterTest(unittest.TestCase):
    def test_centre_and_trunk_must_be_inside(self):
        soil = np.array([[745788, -1766, 440696], [747150, -1766, 440696], [747150, -1766, 436652]])
        self.assertEqual(seat(soil, [74647, 44015], 275), -1766)
        for target in ([74590, 44050], [74647, 44069], [74720, 44050]):
            with self.subTest(target=target), self.assertRaisesRegex(ValueError, "edge"):
                seat(soil, target, 275)
        soil[0, 1] += 10
        with self.assertRaisesRegex(ValueError, "sloping"):
            seat(soil, [74647, 44015], 275)
