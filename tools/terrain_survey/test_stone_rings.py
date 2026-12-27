# SPDX-License-Identifier: GPL-3.0-only
import unittest

import numpy as np

from earth_returns import EARTH, STONE
from stone_rings import fit_ring


class StoneRing(unittest.TestCase):
    def setUp(self):
        # Relative coordinates in half millimetres.
        self.top = np.array([[100, -4, 0], [0, -4, -100], [-100, -8, 0], [0, -4, 100]])
        points = np.array([[0, y, 0] for y in (-4, -4, -8, -8)])
        self.fan = np.stack((points, self.top, np.roll(self.top, -1, axis=0)), axis=1)
        self.material = np.array([EARTH, EARTH, STONE, STONE])

    def test_grade_tie_picks_an_existing_corner(self):
        self.assertEqual(fit_ring(self.fan, self.material, 4, -6), 1)
        self.assertEqual(fit_ring(self.fan, self.material[::-1], 4, -6), -1)
        with self.assertRaisesRegex(ValueError, "surveyed"):
            fit_ring(self.fan, self.material, 4, -7)

    def test_reject_partial_fans_levels_and_inconsistent_grids(self):
        for i, j, value in [(0, 0, 2), (3, 1, 2), (0, 1, 93)]:
            damaged = self.fan.copy()
            damaged[i, j, 2] = value
            with self.assertRaises(ValueError):
                fit_ring(damaged, self.material, 4, -6)
        for inks, grid in (([EARTH] * 4, 4), ([EARTH, 0, STONE, STONE], 4), (self.material, 2)):
            with self.assertRaises(ValueError):
                fit_ring(self.fan, np.asarray(inks), grid, -6)


if __name__ == "__main__":
    unittest.main()
