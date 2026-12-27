# SPDX-License-Identifier: GPL-3.0-only
"""The two banks inherit opposite edges, grade breaks and WSP ownership."""

import unittest
from types import SimpleNamespace

import numpy as np
import shapely as sh

from grade_seams import ARCH, EAST, LAYOUT, contour, fit, follow_grade


def crest():
    # Local source ordinals and the settled corners of the east slope, mm.
    a = [26200, -4174, -280400]
    b = [23900, -3762, -283500]
    c = [22300, -3800, -280700]
    d = [25500, -4138, -286300]
    e = [29800, -4367, -283200]
    f = [30100, -4356, -280200]
    g = [23200, -3345, -276200]
    h = [26900, -4116, -279500]
    i = [23400, -3803, -279300]
    j = [11000, -2757, -280000]
    k = [16800, -3474, -280000]
    mesh = {
        166: [a, b, c], 167: [b, [21600, -3558, -286500], c],
        171: [a, f, e], 172: [f, [34000, -4329, -280000], e],
        173: [e, d, a], 176: [b, a, d],
        196: [g, [28600, -3865, -278100], h], 199: [h, i, g],
        200: [i, [19800, -3448, -279000], g],
        137: [j, k, [11900, -2880, -280300]], 221: [j, [15000, -3316, -279900], k],
    }
    return {(*EAST, n): np.array(tri) for n, tri in mesh.items()}


class SurveyedBanks(unittest.TestCase):
    def test_follow_only_the_reversed_chain_keep_the_two_existing_sides(self):
        a, b, c = [0, 0, 0], [0, 60, 4000], [4000, 120, 0]
        m, n = [0, 25, 2000], [2000, 720, -80]
        src = np.array([a, b, c])
        fan = np.array([[a, m, c], [m, b, c]])
        opposite = np.array([[c, [3000, 20, -500], n], [n, [1000, 20, -500], a]])
        result = contour(src, fan, opposite)
        self.assertEqual(result.tolist(), [a, m, b, c, n])
        old = sh.Polygon(src[:, ::2])
        after = sh.Polygon(result[:, ::2])
        self.assertTrue(after.covers(old))
        self.assertEqual(after.area - old.area, 160000)
        with self.assertRaisesRegex(ValueError, "opposite"):
            contour(src, fan, opposite[::-1])
        with self.assertRaisesRegex(ValueError, "already split"):
            contour(src, np.array([[a, b, n], [n, b, c]]), opposite)
        fan[1, 0, 1] += 2
        with self.assertRaisesRegex(ValueError, "stacked"):
            contour(src, fan, opposite)

    def test_grade_break_uses_the_identical_rounded_knot_in_both_faces(self):
        mesh = crest()
        top = lambda p: p[:, 0] * .01 - 4.15
        self.assertEqual(follow_grade(top, mesh), 8)
        original = crest()
        knots = []
        for key, ring in mesh.items():
            kept = [p.tolist() for p in ring if (original[key] == p).all(1).any()]
            self.assertEqual(kept, original[key].tolist())
            knots.extend(tuple(p) for p in ring if p.tolist() not in kept)
        self.assertEqual(len(set(knots)), 8)
        for x, y, z in knots:
            self.assertEqual(knots.count((x, y, z)), 2)
            self.assertTrue(x == 14000 or z in (-278000, -282000))
            self.assertLessEqual(abs(y - (x * .01 - 4155)), .501)
        mesh = crest()
        mesh[(*EAST, 167)][0, 0] += 1
        with self.assertRaisesRegex(ValueError, "share a chord"):
            follow_grade(top, mesh)

    def test_reserved_source_stops_before_writing(self):
        surface = SimpleNamespace(v=[], repairs={})
        with self.assertRaisesRegex(ValueError, "reserved"):
            fit(None, surface, [[*ARCH, *LAYOUT[ARCH], 0]], set(), {ARCH[0]})
        self.assertFalse(surface.repairs)


if __name__ == "__main__":
    unittest.main()
