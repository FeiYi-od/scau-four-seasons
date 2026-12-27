# SPDX-License-Identifier: GPL-3.0-only
"""Original fragments from the dry earth cut at -359.7,609.2."""

import unittest
from copy import deepcopy

from huijing_earth import EARTH, join

STONE, GRASS = [181, 173, 153, 0], [153, 183, 97, 4]
CELLS = {
    14: ([1500, -6858, 8600, 4600, -6786, 8700, 6300, -6745, 8200], EARTH),
    26: ([-2700, -6896, 10200, 3000, -6795, 10200, 1500, -6858, 8600], EARTH),
    39: ([4600, -6786, 8700, 1500, -6858, 8600, 3000, -6795, 10200], EARTH),
    88: ([-2700, -6527, 14000, 200, -6733, 12100, -2700, -6896, 10200], GRASS),
    89: ([200, -6733, 12100, 3000, -6795, 10200, -2700, -6896, 10200], GRASS),
    296: ([1500, -6854, 8600, 6300, -6744, 8200, 1600, -6857, 7600], STONE),
    320: ([1500, -6854, 8600, -2200, -6952, 7700, -2300, -6950, 8200], STONE),
    1994: ([-3000, -6973, 8940, 1500, -6861, 8600, -2300, -6955, 8200], EARTH),
    1998: ([-3000, -6973, 8940, -3000, -6947, 9320, 1500, -6861, 8600], EARTH),
    2004: ([1500, -6861, 8600, -3000, -6947, 9320, -2700, -6888, 10200], EARTH),
}
EDGE = [None] * 6 + [[267, 8, 3, 8], []]


class Earth(unittest.TestCase):
    def test_four_earth_corners_and_both_lips(self):
        result = join(CELLS, EDGE)
        self.assertEqual({divmod(k, 3) for k in result[6]}, {(26, 0), (1994, 1), (1998, 2), (2004, 0)})
        self.assertEqual(result[7], {888: (None, (-4, -1)), 962: (None, (-5, -4))})

    def test_reject_stale_donors_and_taken_endpoints(self):
        for face, word in [(26, 2), (2004, 7), (89, 5), (296, 4), (320, 0)]:
            cells = deepcopy(CELLS)
            cells[face][0][word] += 1
            with self.assertRaises(ValueError):
                join(cells, EDGE)
        for shifts, sides in (([], []), ([267, 8, 3, 8], [889, -4, -1])):
            with self.assertRaisesRegex(ValueError, "ownership"):
                join(CELLS, EDGE[:6] + [shifts, sides])
