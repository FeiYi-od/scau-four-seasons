# SPDX-License-Identifier: GPL-3.0-only
import unittest

import numpy as np
from admin_bed import panel
from inlay import area2, recess
from shapely import box


class Inlay(unittest.TestCase):
    def test_two_windings_and_unmoved_rim(self):
        # A 6 x 6 cm sample with a 1 cm rise per centimetre east.
        p = np.array([[0, 10, 0], [0, 10, 60], [60, 70, 60], [60, 70, 0]], dtype=np.int64)
        for reverse in (False, True):
            total = lower = 0
            for tri in [p[[0, 1, 2]], p[[2, 3, 0]]]:
                if reverse:
                    tri = tri[::-1]
                original = tri.copy()
                output = recess(tri, box(10, 10, 50, 40), 9)
                np.testing.assert_array_equal(tri, original)
                self.assertEqual(len(output) % 2, 1)
                for face in output:
                    delta = face[:, 1] - face[:, 0] - 10
                    self.assertTrue(np.isin(delta, [0, -9]).all())
                    if area2(face):
                        self.assertGreater(area2(tri) * area2(face), 0)
                        self.assertTrue((delta == delta[0]).all())
                        total += abs(area2(face))
                        if delta[0] < 0:
                            lower += abs(area2(face))
            self.assertEqual((total, lower), (7200, 2400))

    def test_weld(self):
        a, b, c, d = np.array([[-4, 6, 0], [8, 30, 18], [1, 8, 3], [9, 25, 4]], dtype=np.int64)
        left = recess([a, b, c], box(0, -10, 10, 30), 2)
        right = recess([b, a, d], box(0, -10, 10, 30), 2)
        for pieces in (left, right):
            corners = set(map(tuple, pieces.reshape(-1, 3)))
            self.assertIn((0, 14, 6), corners)
            self.assertIn((0, 12, 6), corners)
            flipped = recess([b, c, a], box(0, -10, 10, 30), 2)
            self.assertIn((0, 14, 6), set(map(tuple, flipped.reshape(-1, 3))))

    def test_contact_only(self):
        t = np.array([[0, 0, 0], [0, 0, 8], [8, 0, 0]])
        self.assertIsNone(recess(t, box(4, 4, 10, 10), 1))
        self.assertIsNone(recess(t, box(-8, 0, 0, 8), 1))
        for d in (0, -1, 32768):
            with self.assertRaises(ValueError):
                recess(t, box(0, 0, 10, 10), d)

    def test_all_three_paint_weights(self):
        paint = [174, 170, 153, 100] * 3
        a = [1, paint, list(range(9)), list(range(9, 18))]
        s = panel([a])[0]
        for n in (3, 7, 11):
            paint[n] += 1
            self.assertNotEqual(s, panel([a])[0])
            paint[n] -= 1
        a[3][2] += 1
        self.assertNotEqual(s, panel([a])[0])
