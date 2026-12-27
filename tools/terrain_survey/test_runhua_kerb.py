# SPDX-License-Identifier: GPL-3.0-only
import unittest

import numpy as np
import shapely as sh
from runhua_kerb import bed, clearance, weld


class RunhuaKerb(unittest.TestCase):
    def setUp(self):
        # South side of Runhua, WSP 6a014eaeda065c35/4, faces 437,617,480,634.
        self.deck = np.array([
            [[689.7, -12.927, -251.9], [686.2, -12.943, -252.0], [686.2, -12.985, -249.8]],
            [[689.7, -12.950, -249.7], [689.7, -12.927, -251.9], [686.2, -12.985, -249.8]],
            [[693.3, -12.860, -251.9], [689.7, -12.927, -251.9], [693.3, -12.882, -249.7]],
            [[689.7, -12.927, -251.9], [689.7, -12.950, -249.7], [693.3, -12.882, -249.7]],
        ])
        # 270 and 273, then a218cf2064908541/12:44 and /19:27,32.
        # Western corners already match the signed qilin_verge.TOE.
        self.strip = np.array([
            [[686.2, -12.998, -251.6], [689.7, -12.930, -251.4], [689.7, -12.922, -251.9]],
            [[693.3, -12.859, -251.8], [689.7, -12.922, -251.9], [689.7, -12.930, -251.4]],
            [[686.2, -13.000, -251.5], [689.7, -12.930, -251.4], [686.2, -12.998, -251.6]],
            [[689.7, -12.930, -251.4], [693.3, -12.866, -251.4], [693.3, -12.8645, -251.5]],
            [[689.7, -12.930, -251.4], [693.3, -12.8645, -251.5], [693.3, -12.8595, -251.8]],
        ])
        self.knots = [(6897, -2514), (6933, -2515), (6933, -2514)]
        self.rail = sh.Polygon([
            (675.5, -251.7), (689.7, -251.6), (704, -251.4),
            (704, -251.9), (689.7, -252.0), (675.5, -252.2),
        ])

    def test_shared_toe_and_intersection_clearance(self):
        old = self.strip.copy()
        new = bed(self.deck, self.strip, self.rail, self.knots)
        np.testing.assert_array_equal(old, self.strip)
        np.testing.assert_array_equal(new[:, :, ::2], old[:, :, ::2])
        np.testing.assert_array_equal(new[0, 0], old[0, 0])
        np.testing.assert_array_equal(new[2, ::2], old[2, ::2])
        # Qilin road rises to -12.932 m at this contact. All five copies
        # of the toe must share its original 116 - 67 mm separation.
        np.testing.assert_allclose(new[range(5), [1, 2, 1, 0, 0], 1], -12.981)
        self.assertGreater(clearance(self.deck, old, self.rail, 693.3), 0.001)
        self.assertLess(clearance(self.deck, new, self.rail, 693.3), -0.018)

    def test_missing_road_or_different_elevation(self):
        with self.assertRaisesRegex(ValueError, "beyond"):
            bed(self.deck[:-1], self.strip, self.rail, self.knots)
        self.strip[3, 0, 1] += 0.12
        with self.assertRaisesRegex(ValueError, "conflict"):
            bed(self.deck, self.strip, self.rail, self.knots)

    def test_close_both_copies_when_automatic_return_is_retired(self):
        old = self.strip.copy()
        weld(self.strip, self.rail, [(6933, -2518)])
        old[4, 2] = old[1, 0]
        np.testing.assert_array_equal(self.strip, old)
        with self.assertRaisesRegex(ValueError, "unpaired"):
            weld(self.strip, self.rail, [(6933, -2518)])

    def test_never_weld_a_step_or_a_different_wall(self):
        with self.assertRaisesRegex(ValueError, "unpaired"):
            weld(self.strip, sh.box(685, -250, 700, -249), [(6933, -2518)])
        self.strip[4, 2, 1] += 0.15
        with self.assertRaisesRegex(ValueError, "unpaired"):
            weld(self.strip, self.rail, [(6933, -2518)])
