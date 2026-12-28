# SPDX-License-Identifier: GPL-3.0-only
"""Native vertical returns from the assembled Huashan 5 stair and 19 verge."""

import unittest
from itertools import pairwise

import numpy as np
import shapely as sh

from rim_geometry import Unbound
from stair_banks import at_lip, bed_chain, curtain, opposing, section_points, sections


class StairBanks(unittest.TestCase):
    def test_tread_intersections_inside_the_turf_not_an_endpoint_extrusion(self):
        # 63a9/23/23 above f3ac/2/372 and 9d42/4/2,3. World half-mm.
        edge = np.array([[-2568200, 324, -493400], [-2551000, 2774, -468000]])
        below = np.array(
            [
                [[-2555200, 2066, -474400], [-2559600, 1582, -480800], [-2558400, 1748, -477600]],
                [[-2558400, 1747, -477600], [-2554600, 2161, -472800], [-2555200, 2066, -474400]],
                [[-2554600, 2161, -472800], [-2551000, 2591, -468000], [-2555200, 2066, -474400]],
            ]
        )
        spans = sections(edge, below)
        original = edge.copy()
        panels = curtain(edge, spans, 1)
        np.testing.assert_array_equal(original, edge)
        normals = np.cross(panels[:, 1] - panels[:, 0], panels[:, 2] - panels[:, 0])
        self.assertFalse(normals[:, 1].any())
        self.assertTrue(np.all(normals @ normals[0] > 0))
        # Check the whole vertical profile in the exact directed plane.
        v = edge[1] - edge[0]
        x, y, z = (panels - edge[0]).transpose(2, 0, 1)
        self.assertTrue((x * v[2] == z * v[0]).all())
        pieces = sh.polygons(np.stack([x / v[0], y + edge[0, 1]], -1))
        surface = sh.union_all(pieces)
        self.assertAlmostEqual(surface.area, sh.area(pieces).sum())
        self.assertAlmostEqual(surface.bounds[0], 0.56)  # last whole 3D station before emergence
        self.assertAlmostEqual(surface.bounds[2], 1.0)
        knots = section_points(spans)
        for a, b in pairwise(knots):
            x0, x1 = a[0], b[0]
            for t in np.linspace(x0, x1, 25):
                soil = edge[0, 1] + t * v[1]
                stone = np.interp(t, [x0, x1], [a[1], b[1]])
                if soil > stone:
                    self.assertTrue(surface.buffer(1e-9).covers(sh.LineString([[t, stone], [t, soil]])))
        with self.assertRaises(Unbound):
            curtain(edge, [spans[0], spans[-1]], 1)

    def test_fractional_valley_inside_an_integer_station_is_never_missed(self):
        xs = np.array([0, 2.4, 2.93, 4, 5.8, 7])
        heights = np.array([10, 13, -32, 14, 15, 7])
        stations, levels = bed_chain(np.arange(8), xs, heights, 2, 80)
        t = np.r_[np.arange(8), xs]
        self.assertFalse(np.any(levels % 2))
        self.assertTrue(np.all(np.interp(t, stations, levels) <= np.interp(t, xs, heights) + 1e-7))
        with self.assertRaises(Unbound):
            bed_chain(np.arange(8), xs, heights, 2, 1)

    def test_one_owner_and_two_reversed_endpoints(self):
        slab = np.array([[-2640800, -11841, -706200], [-2646800, -11893, -705000], [-2635000, -11780, -706600]])
        bank = np.array([[-2646800, -12548, -705000], [-2640800, -12496, -706200], [-2639400, -11596, -711600]])
        edge, faces = opposing(np.roll(slab, 1, axis=0), bank)
        np.testing.assert_array_equal(edge, slab[:2])
        shapes = sh.polygons(faces[:, :, [0, 1]])
        self.assertEqual(sh.union_all(shapes).area, 6000 * 655)
        self.assertEqual((shapes[0] & shapes[1]).area, 0)
        for other in [bank[::-1], bank + [1, 0, 0], bank + [0, 700, 0]]:
            with self.assertRaises(Unbound):
                opposing(slab, other)

    def test_abutment_comes_from_both_edges(self):
        edge = np.array([[-2667600, -12496, -730600], [-2658800, -11408, -730400]])
        lip = np.array([[-2662000, -12216, -730468], [-2667600, -12480, -730600]])
        t = at_lip(edge, lip, 4)
        self.assertLess(abs(t[0] - 0.63636), 0.0001)
        self.assertEqual(t[1], 0)
        with self.assertRaises(Unbound):
            at_lip(edge, lip + [0, 0, 4], 4)
