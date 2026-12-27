# SPDX-License-Identifier: GPL-3.0-only
"""Measured Teach 2 lawn, translated to the joint at x=-1159, z=-127."""

import unittest
from collections import Counter

import numpy as np

from rim_geometry import Unbound
from stair_banks import curtain
from teach2_entrance import TIP, clearance, join


def lawn():
    # Millimetres in the original fragment. Retain the non-grid split at 1090.
    vertices = (
        np.array(
            [
                [-3000, 2231, 200],
                [0, 1857, 2000],
                [0, 2011, 1090],
                [0, 2030, 1000],
                [0, 2089, 125],
                [0, 2096, 0],
                [0, 2180, 500],
                [0, 2220, 250],
                [125, 2066, 375],
                [125, 2073, 250],
                [125, 2096, 125],
                [125, 2103, 0],
                [250, 2063, 750],
                [250, 2081, 500],
                [500, 1972, 1500],
                [800, 2232, -1300],
                [900, 2216, -100],
                [1000, 2055, 0],
                [1000, 2178, -500],
                [1125, 2051, 0],
                [1250, 2048, 0],
                [1250, 2262, -250],
                [1375, 2044, 0],
                [1500, 2040, 0],
                [1500, 2190, -250],
                [4800, 2173, -400],
            ]
        )
        * 2
    )
    ids = {
        432: [18, 17, 21],
        453: [17, 19, 21],
        454: [19, 20, 21],
        455: [20, 22, 21],
        456: [22, 23, 21],
        457: [23, 24, 21],
        711: [4, 7, 10],
        713: [10, 7, 9],
        743: [7, 6, 8],
        744: [9, 7, 8],
        767: [6, 3, 12],
        768: [6, 13, 8],
        769: [13, 6, 12],
        679: [5, 4, 11],
        807: [3, 1, 14],
        1716: [0, 2, 5],
        1728: [1, 2, 0],
        183: [16, 25, 15],
    }
    return {i: vertices[tri] for i, tri in ids.items()}


class SecondEntrance(unittest.TestCase):
    def test_actual_clip_vertex_and_all_six_shared_copies(self):
        p = lawn()
        out = join(p, 4186)
        self.assertEqual(len(out), 15)
        self.assertAlmostEqual(clearance(p[183], np.array([p[i] for i in TIP])) / 2, 48.340764, places=4)
        self.assertLess(clearance(p[183], np.vstack([out[i] for i in TIP])), -4)
        for i in TIP:
            np.testing.assert_array_equal(out[i][0, :2], p[i][:2])
            np.testing.assert_array_equal(out[i][0, 2], [2500, 4186, -500])
        p[453][2, 1] += 2
        with self.assertRaises(Unbound):
            join(p, 4186)

    def test_split_matches_every_station_in_reverse(self):
        p = lawn()
        out = join(p, 4186)
        self.assertEqual((len(out[1716]), len(out[807])), (5, 2))
        faces = np.vstack([out[1716], p[1728][None], p[679][None], out[711], out[743], out[767], out[807]])
        pairs = Counter(
            (tuple(a), tuple(b))
            for tri in faces
            for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True)
            if a[0] == b[0] == 0
        )
        self.assertEqual(len(pairs), 12)
        self.assertEqual(sorted({int(a[2]) // 2 for a, b in pairs}), [0, 125, 250, 500, 1000, 1090, 2000])
        for edge, n in pairs.items():
            self.assertEqual((n, pairs[edge[::-1]]), (1, 1))
        p[679][0, 2] += 2
        with self.assertRaises(Unbound):
            join(p, 4186)

    def test_exposed_tread_keeps_one_top_chord_and_no_horizontal_cover(self):
        edge = 2 * np.array([[-3000, 2231, 200], [900, 2216, -100]])
        parts = [[(0, 4462), (0.7, 4240)], [(0.7, 4240), (1, 4200)]]
        triangles = curtain(edge, parts, 2)
        self.assertEqual(
            sum(
                np.array_equal([a, b], edge) or np.array_equal([b, a], edge)
                for tri in triangles
                for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True)
            ),
            1,
        )
        normal = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
        self.assertFalse(normal[:, 1].any())
        self.assertTrue(np.all(normal @ normal[0] > 0))
        self.assertFalse(np.any(triangles % 2))
