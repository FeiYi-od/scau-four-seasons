# SPDX-License-Identifier: GPL-3.0-only
import unittest
from copy import deepcopy

from rim_bounds import rim_bounds


class RimBounds(unittest.TestCase):
    def setUp(self):
        key = "6e41ed219c9175e2"
        self.capture = {
            "pages": [[1, -17, -3, 100, -1089, 0, -195, -1024, 16, -125, 10062, key]],
            "frames": [[2, -1061, 3, -190, .0005, 4, False], [1, -1030, 1, -150, .001, 1, False]],
        }
        self.visible = [[key, 7, 1, 11, 2, 4], [key, 8, 1, 13, 1, 1]]
        self.edits = [
            [key, 7, 11, 2, 4, 500, [[3, 1, 15, [-10601, -4689, -30600, -9600, -4446, 4000, -10000, -4500, -28001]]]],
            [key, 8, 13, 1, 1, 1000, [[0, 0, 61, [0, 0, 100, 0, 2, 0, 2, 1, 0]]]],
        ]

    def test_only_overflows_count_but_their_whole_page_contributes(self):
        self.assertEqual(rim_bounds(self.edits[1:], self.visible, self.capture), [])
        expected = [[self.edits[0][0], -1066301, 655, -205300, -1029998, 1002, -149900]]
        self.assertEqual(rim_bounds(self.edits[::-1], self.visible, self.capture), expected)
        self.edits[0][6][0][3][-2] = 30001
        self.assertEqual(rim_bounds(self.edits, self.visible, self.capture)[0][5], 18001)

    def test_untagged_or_mismatched_captures_are_rejected(self):
        for i, value in ((0, 1), (1, -1000), (4, .001), (5, 2), (6, True)):
            stale = deepcopy(self.capture)
            stale["frames"][0][i] = value
            with self.assertRaises(ValueError):
                rim_bounds(self.edits, self.visible, stale)
        with self.assertRaises(ValueError):
            rim_bounds(self.edits * 2, self.visible, self.capture)
        del self.capture["pages"]
        with self.assertRaisesRegex(ValueError, "seam-plan"):
            rim_bounds(self.edits, self.visible, self.capture)
