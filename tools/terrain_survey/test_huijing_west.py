# SPDX-License-Identifier: GPL-3.0-only
"""Small real WSP extracts from Huijing west, with the original frame units."""

import json
import unittest
from dataclasses import replace

import numpy as np

from entrance_bake import Passage
from game_relief import FACES
from huijing_west import ZONE, fit
from road_recovery import ASPHALT, EDGE, STRIPE, records
from road_spline import RoadSpline


def key(x, z):
    return (x + 1600) // 2 + (z + 1152) // 2 * 1601


class WestMouth:
    local = Passage.local

    def rows(self, i):
        return slice(i, i + 1)

    def __init__(self):
        self.meta = {
            "rect": [-295, 545, -185, 614],
            "frame": {"x": -1600, "z": -1152, "cell": 2, "cols": 1601, "rows": 993},
        }
        self.blocks = [
            ["954e7bfadafd651a", 7, 0, 3034, 1070, 1],
            ["954e7bfadafd651a", 8, 0, 4104, 1640, 1],
            ["a3cccb7cfc7749f3", 13, 1, 842, 14, 1],
            ["a3cccb7cfc7749f3", 0, 1, 0, 11, 1],
        ]
        self.frames = [
            [1070, -216, -7, 551, 0.001, 1080, False],
            [1640, -216, -5, 600, 0.001, 1644, False],
            [14, -233, -7, 582, 0.0005, 14, False],
            [11, -247, -7, 581, 0.0005, 11, False],
        ]
        self.ids = np.array([607, 423, 2, 10])
        self.faces = np.zeros(4, dtype=FACES)
        self.faces["face"] = self.ids
        self.faces["ink"] = [
            list(bytes.fromhex(c)) for c in (ASPHALT, ASPHALT, EDGE, STRIPE)
        ]
        words = [
            [4300, -3195, 24900, 3000, -3036, 21700, 800, -3109, 24000],
            [4300, -5195, -24100, 800, -5109, -25000, 2000, -5027, -21600],
            [600, -4590, -3800, 10000, -1941, -4600, 600, -4587, -4000],
            [-11014, -1542, 10248, -10984, -1542, 10546, -5016, -1958, 9942],
        ]
        for i, (_, x, y, z, q, *_) in enumerate(self.frames):
            self.faces["p"][i] = np.reshape(words[i], (3, 3)) * q + [x, y, z]
        self.grid = np.zeros(1601 * 993, dtype="<i2")
        self.grid[key(-212, 576)] = -1016
        self.grid[key(-232, 580)] = -933
        self.grid[key(-250, 586)] = -796


class HuijingWest(unittest.TestCase):
    def setUp(self):
        self.site = WestMouth()
        self.spline = RoadSpline.restore(json.loads(ZONE.file.read_bytes()))

    def test_same_corner_restored_in_both_frames(self):
        edits, nodes = records(self.site, ZONE, self.spline)
        self.assertEqual(
            nodes, [[key(-212, 576), -1016, -472], [key(-232, 580), -933, -467]]
        )
        self.assertEqual(len(edits), 4)
        for _, _, _, _, old, new, _ in edits:
            self.assertEqual(old[::3], new[::3])
            self.assertEqual(old[2::3], new[2::3])
        heights = {row[3]: row[5][1::3] for row in edits}
        self.assertEqual(heights[607], [2280, 2276, 2277])
        self.assertEqual(heights[423], [280, 277, 277])
        self.assertEqual(heights[2], [4677, 4621, 4677])
        self.assertEqual(heights[10], [5153, 5153, 5070])

    def test_only_the_signed_stone_can_carry_the_median(self):
        _, nodes = records(self.site, replace(ZONE, supports=(ASPHALT,)), self.spline)
        self.assertEqual(nodes, [[key(-212, 576), -1016, -472]])
        with self.assertRaisesRegex(ValueError, "footprint"):
            records(self.site, replace(ZONE, supports=(ASPHALT, STRIPE)), self.spline)

    def test_missing_or_replaced_course_stops_the_rebuild(self):
        with self.assertRaisesRegex(ValueError, "changed road"):
            fit(self.site)
        self.site.frames[0][-1] = True
        with self.assertRaisesRegex(ValueError, "original road"):
            records(self.site, ZONE, self.spline)


if __name__ == "__main__":
    unittest.main()
