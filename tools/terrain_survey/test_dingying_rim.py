# SPDX-License-Identifier: GPL-3.0-only
import unittest

import numpy as np
import shapely as sh
from dingying_rim import EDGES, stitch


def source():
    points = [
        [1500, 1814, -22000, 1600, 1449, -16500, 2200, 1451, -16500],
        [1600, 1449, -16500, 1600, 1081, -10900, 2200, 1451, -16500],
        [1600, 1081, -10900, 1600, 713, -5400, 2200, 717, -5400],
        [1600, 713, -5400, 1600, 341, 200, 2200, 717, -5400],
        [1500, 660, -4500, 1600, 349, 200, 1500, 1822, -22000],
    ]
    inks = [[121, 123, 119, 5]] * 4 + [[181, 173, 153, 0]]
    return [[*key, *(ink * 3), *p] for key, ink, p in zip(EDGES, inks, points)]


class DingyingRim(unittest.TestCase):
    def test_only_the_opening_and_the_original_eight_mm_ends(self):
        rows = source()
        opening, children = stitch(rows)
        old = np.asarray(rows)[:, -9:].reshape(-1, 3, 3)
        self.assertEqual(opening.area, 835000)
        self.assertFalse(sh.area(sh.intersection(sh.polygons(old[:, :, ::2]), opening)).any())
        self.assertEqual(children.shape, (6, 3, 3))
        self.assertEqual(np.count_nonzero(sh.area(sh.polygons(children[:, :, ::2]))), 2)
        added = set(map(tuple, children.reshape(-1, 3))) - set(map(tuple, old.reshape(-1, 3)))
        self.assertEqual(added, {(1500, 1818, -22000)})
        for x, z in [(-494.431306, 96.3), (-494.406306, 107.4)]:
            self.assertTrue(opening.contains(sh.Point((x + 496) * 1000, (z - 110) * 1000)))

    def test_no_changed_asphalt_or_stone(self):
        for i in range(5):
            for k in (0, 2, 6, -2):
                rows = source()
                rows[i][k] += 1
                with self.assertRaisesRegex(ValueError, "changed Dingying"):
                    stitch(rows)
