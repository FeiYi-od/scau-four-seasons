# SPDX-License-Identifier: GPL-3.0-only
"""Paired longitudinal sections from the four Zijing junction corners."""

import unittest
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import shapely as sh
from game_relief import FACES
from profile_courses import ASPHALT, STONE
from rim_geometry import Unbound
from zijing_sides import BASE, COURSES, FINE, fit, panels, plan, sections, taper

# Native frame step, two stone heights, opposing heights in reverse order.
SECTIONS = (
    (4, -8280, -7768, -7776, -8276),
    (4, -7376, -7704, -7712, -7516, -7384),
    (2, -7160, -6928, -6926, -7102, -7168),
    (2, -6928, -6314, -6316, -6646, -6926),
    (2, -8234, -7716, -7734, -7966, -8254),
    (2, -7716, -7422, -7440, -7550, -7734),
    (2, -7308, -7138, -7150, -7254, -7316),
    (2, -7356, -7816, -7830, -7548, -7368),
    (1, -7037, -7374, -7384, -7280, -7048),
    (1, -6814, -7126, -7134, -6788),
    (1, -7788, -7308, -7316, -7514, -7792),
)


def entrance():
    p = np.array([
        [[1629200, -7376, 947000], [1629000, -7704, 938200], [1627200, -7404, 945000]],
        [[1629000, -7712, 938200], [1629100, -7516, 942600], [1629600, -7520, 942600]],
        [[1629100, -7516, 942600], [1629200, -7384, 947000], [1629600, -7520, 942600]],
    ])
    ink = np.array([STONE, ASPHALT, ASPHALT], ">u4")
    return SimpleNamespace(
        p=p, colour=ink, normal=np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
        rows=[[BASE, 2, 0, 4065, 1151, 3]], frames=[[1151, 783, -2, 439, .002, 1201, False]],
        chunk=np.zeros(3, dtype=int), parent=np.array([409, 545, 546]), order=np.array([409, 545, 546]),
        paint=np.tile(ink.view("u1").reshape(-1, 4), (1, 3)),
        reserved=set(), zones=sh.STRtree([]), patches={}, check=lambda points: points[:, 1],
    )


class ZijingSides(unittest.TestCase):
    def test_every_actual_lip_covered_once_and_facing_the_lower_surface(self):
        count = 0
        for source, (unit, a, b, *heights) in zip(COURSES, SECTIONS, strict=True):
            with self.subTest(source=source[:3]):
                x, z, u, v = source[3]
                stone = np.array([[x, a, z], [u, b, v]])
                reverse = np.linspace(stone[1], stone[0], len(heights), dtype="i8")
                reverse[:, 1] = heights
                patch = panels(stone, reverse, unit)
                count += len(patch)
                self.assertFalse(np.any(patch % unit))
                self.assertFalse(np.any((patch[:, :, 0] - x) * (v - z) - (patch[:, :, 2] - z) * (u - x)))
                axis = 2 * int(abs(v - z) > abs(u - x))
                pieces = sh.polygons(patch[:, :, [axis, 1]])
                end = sh.union_all(pieces)
                self.assertTrue(end.is_valid)
                self.assertAlmostEqual(end.area, sh.area(pieces).sum())
                for lip in (stone, reverse):
                    self.assertTrue(end.covers(sh.LineString(lip[:, [axis, 1]])))
                t = (patch[:, :, axis].mean(1) - stone[0, axis]) / (stone[1, axis] - stone[0, axis])
                other = np.interp(t, np.linspace(0, 1, len(heights)), heights[::-1])
                n = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
                self.assertTrue(np.all((n @ [z - v, 0, u - x]) * (a + (b - a) * t - other) > 0))
        self.assertEqual(count, 66)

    def test_keep_original_sources_and_require_unchanged_ground(self):
        src = COURSES[1]
        hits = [0, 1, 2]
        tape = entrance()
        _, parent, side, _ = plan(tape, hits, src)
        self.assertEqual((parent, len(side)), (0, 8))
        for change in ("level", "held", "colour", "grade", "reserved", "duplicate"):
            with self.subTest(change=change):
                tape = entrance()
                if change == "level":
                    tape.p[1, 0, 1] += 4
                elif change == "held":
                    tape.patches[0] = {1: []}
                elif change == "colour":
                    tape.paint[2, 11] = 0
                elif change == "grade":
                    tape.check = lambda p: p[:, 1] + 81
                elif change == "reserved":
                    tape.reserved.add(BASE)
                else:
                    tape.parent[2] = 545
                with self.assertRaises(Unbound):
                    plan(tape, hits, src)

    def test_only_real_collinear_crossings_are_eligible(self):
        with self.assertRaisesRegex(Unbound, "crossing"):
            list(sections(np.array([0, 0, 0]), np.array([2, 0, 1]), 1, -1, 1))
        tape = entrance()
        with self.assertRaisesRegex(Unbound, "stations"):
            panels(tape.p[0, :2], tape.p[1, :2], 4)

    def test_first_common_horizontal_station_beneath_the_yellow_line(self):
        upper = np.array([[1630400, -7232, 964200], [1630600, -7278, 953600], [1630200, -7230, 963600]])
        lower = np.array([[1630600, -7280, 953600], [1630300, -7232, 964300], [1630500, -7244, 959248]])
        a, tip, b = taper(upper, lower)
        np.testing.assert_array_equal(a, upper[1])
        np.testing.assert_array_equal(b, lower[0])
        np.testing.assert_array_equal(tip, [1630574, -7272, 954978])
        delta = tip - a
        self.assertFalse(np.any(delta % 2))
        self.assertEqual(53 * delta[0], -delta[2])
        for tri, sign in ((upper, 1), (lower, -1)):
            normal = np.cross(tri[1] - tri[0], tri[2] - tri[0])
            self.assertGreaterEqual(sign * ((tip - tri[0]) @ normal), 0)
        lower[0, 1] += 1
        with self.assertRaises(Unbound):
            taper(upper, lower)

    def test_retire_only_the_old_crossing_with_every_neighbour_signed(self):
        key = (FINE, 36)
        row = [
            *key, 14472, 21, 21, 2377734960,
            [3, -1, 3, -1, 2, -1, 1, -1, 1, -1, 2, -1, 8, 1, 2, 1, 3, -1, 2, -1, 5, -1, 2, -1, 2, -1],
            [1, -9, -8, 2, 0, -1, 1, -8, 0, 3, -1, 0, 2, 0, -1, 4, 33, 26, 2, 0, -1, 1, 26, -8],
        ]
        xyz = np.array([
            [16000, -5125, -1000, 16200, -4972, 5600, 16600, -4973, 5600],
            [16200, -4972, 5600, 16200, -4678, 12400, 16600, -4973, 5600],
            [18200, -4741, 11400, 17200, -4987, 5200, 16600, -4973, 5600],
            [17200, -4987, 5200, 16000, -5126, -1000, 16600, -4973, 5600],
            [-6000, -4143, -1000, 5000, -4814, -1000, 5000, -4824, -1400],
            [5000, -4814, -1000, 16000, -5126, -1000, 5000, -4824, -1400],
            [16000, -5126, -1000, 5800, -4873, -2000, 5200, -4838, -1600],
            [5800, -4873, -2000, -4400, -4314, -3000, 5200, -4838, -1600],
            [-6000, -4171, -1600, 5000, -4824, -1400, -5600, -4211, -2000],
            [5200, -4838, -1600, -5600, -4211, -2000, 5000, -4824, -1400],
            [-5600, -4211, -2000, -16200, -3500, -2600, -6000, -4171, -1600],
        ]).reshape(-1, 3, 3)
        faces = np.zeros(21, dtype=FACES)
        faces["p"][[*range(9), 10, 11]] = xyz / 2000 + [806, -1, 489]
        faces["ink"][:] = [181, 173, 153, 0]
        site = SimpleNamespace(
            index={key: 0}, blocks=[[*key, 1, 14472, 21, 21]],
            frames=[[21, 806, -1, 489, .0005, 21, False]], faces=faces,
            face=lambda address, **_: (0, address[-1]),
        )
        with patch("entrance_bake.Passage", return_value=site):
            draft = {"groundEdges": [deepcopy(row)]}
            self.assertEqual(fit(None, draft)["stamp"], 3838612433)
            (new,) = draft["groundEdges"]
            self.assertEqual(new, [*row[:5], 3838612433, row[6], row[7][:-3]])
            with self.assertRaises(Unbound):
                fit(None, draft)
            faces["p"][4, 0, 1] += .0005
            old = {"groundEdges": [deepcopy(row)]}
            with self.assertRaises(ValueError):
                fit(None, old)
            self.assertEqual(old["groundEdges"], [row])
