# SPDX-License-Identifier: GPL-3.0-only
"""Projection tests on the assembled Yuezhou Road courses, in half-mm."""

import unittest
from itertools import pairwise

import numpy as np
import shapely as sh
from rim_geometry import Unbound
from roadside_returns import grass, recover

CHORD = np.array([[-288200, -2616, 452000], [-286600, 2878, 544000]])
# z, top Y, nearest Y from the neighbouring turf. The middle point at
# 249 m is represented on both a one-mm and a half-mm frame.
COURSES = (
    (2, [(452000, -2616, -2616), (475000, -1004, -1242)]),
    (2, [(475000, -1004, -1242), (498000, 552, 132)]),
    (1, [(498000, 551, 131), (521000, 1994, 1504)]),
    (2, [(521000, 1994, 1504), (523300, 2110, 1642)]),
    (
        1,
        [
            (523300, 2110, 1642),
            (525600, 2225, 1779),
            (527900, 2341, 1917),
            (530200, 2434, 2054),
            (532500, 2523, 2191),
            (534800, 2604, 2329),
            (537100, 2679, 2466),
            (539400, 2752, 2603),
            (541700, 2825, 2741),
            (544000, 2884, 2878),
        ],
    ),
)
# Source 20/283 child 620, in the 1 mm frame of neighbours 22/82 and 84.
FAN = np.array(
    [[-144700, -298, 241100], [-145000, 48, 246200], [-144200, -328, 240400]]
)
WEST = np.array(
    [[-145300, -273, 241800], [-145000, 47, 246200], [-144700, -298, 241100]]
)
EAST = np.array(
    [[-144200, -83, 244000], [-144200, -327, 240400], [-145000, 47, 246200]]
)


def course(left, right):
    def pair(point):
        z, top, foot = point
        x = (z * 2 - 34047000) // 115
        return [x, top, z], [x, foot, z]

    a, lo = pair(left)
    b, hi = pair(right)
    # Third point belongs to the adjacent paving, not the wall.
    tip = {
        452000: [-288000, -1774, 463400],
        475000: [-287600, -234, 486400],
        498000: [-287200, 1298, 509400],
    }.get(left[0], [-286800, 2526, 532400])
    panels = [[tip, a, b]]
    if a == lo:
        panels.append([b, hi, a])
    else:
        panels.extend([[b, lo, hi], [a, lo, b]])
    return np.array(panels)


class RoadsideReturns(unittest.TestCase):
    def test_whole_46m_profile_has_no_exposed_ray_or_doubled_triangle(self):
        cells, expected = [], []
        spans = []
        for step, points in COURSES:
            for left, right in pairwise(points):
                before = course(left, right)
                after = recover(before, CHORD, step)
                np.testing.assert_array_equal(before[0], after[0])
                np.testing.assert_array_equal(before[:, :, ::2], after[:, :, ::2])
                self.assertTrue(
                    np.all((0 <= before - after) & (before - after <= step))
                )
                start, end = left[0], right[0]
                spans.append((start, end))
                a, b = np.interp([start, end], CHORD[:, 2], CHORD[:, 1])
                strips = [sh.Polygon(row[:, [2, 1]]) for row in after[1:]]
                exact = sh.Polygon(
                    [(start, left[1]), (end, right[1]), (end, b), (start, a)]
                )
                patch = sh.union_all(strips)
                self.assertAlmostEqual(exact.difference(patch).area, 0)
                self.assertLess(patch.area - exact.area, step * (end - start))
                cells.extend(strips)
                expected.append(exact)
        self.assertEqual(len(spans), 13)
        self.assertEqual(sum(b - a for a, b in spans), 92000)
        self.assertAlmostEqual(sh.union_all(cells).area, sum(t.area for t in cells))
        self.assertAlmostEqual(
            sh.union_all(expected).difference(sh.union_all(cells)).area, 0
        )

    def test_two_unit_frame_and_endpoint_ground_rise(self):
        step, points = COURSES[1]
        fitted = recover(course(*points), CHORD, step)
        self.assertEqual(fitted[1, :, 1].tolist(), [552, -1244, 130])
        self.assertEqual(fitted[2, :, 1].tolist(), [-1004, -1244, 552])
        stale = course(*points)
        stale[1, 2, 1] += 2
        with self.assertRaisesRegex(Unbound, "chord"):
            recover(stale, CHORD, step)

    def test_fan_sides_meet_at_the_original_end_and_the_exact_crossing(self):
        west = grass(WEST, FAN[[1, 0]])
        east = grass(EAST, FAN[[2, 1]])
        self.assertEqual((len(west), len(east)), (1, 2))
        np.testing.assert_array_equal(west[0], [WEST[1], FAN[1], WEST[2]])
        middle = np.array([-144600, -140, 243300])
        np.testing.assert_array_equal(east[:, 2], [middle, middle])
        np.testing.assert_array_equal(2 * middle, FAN[1] + FAN[2])
        np.testing.assert_array_equal(2 * middle, EAST[1] + EAST[2])
        sides = np.vstack((west, east))
        n = np.cross(sides[:, 1] - sides[:, 0], sides[:, 2] - sides[:, 0])
        self.assertTrue(np.all(n[:, 1] == 0) and np.all(n[:, 0] != 0))
        self.assertEqual(sh.intersection(*sh.polygons(east[:, :, [2, 1]])).area, 0)

    def test_refuse_reassigned_fan_and_unrepresentable_crossing(self):
        shifted = FAN[[2, 1]]
        shifted[0, 0] += 1
        with self.assertRaisesRegex(Unbound, "shifted"):
            grass(EAST, shifted)
        shifted = FAN[[2, 1]]
        shifted[0, 1] -= 2
        with self.assertRaisesRegex(Unbound, "lip"):
            grass(EAST, shifted)
        shifted = EAST.copy()
        shifted[1, 1] -= 1
        opposite = FAN[[2, 1]]
        opposite[0, 1] -= 1
        with self.assertRaisesRegex(Unbound, "off-grid"):
            grass(shifted, opposite)


if __name__ == "__main__":
    unittest.main()
