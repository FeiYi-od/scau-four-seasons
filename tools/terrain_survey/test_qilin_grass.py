# SPDX-License-Identifier: GPL-3.0-only
"""The post-fan turf edges beside the signed Qilin stone return."""

import unittest
from types import SimpleNamespace

import numpy as np
import shapely as sh
from qilin_grass import CHUNK, FACES, PAGE, bind
from rim_geometry import Unbound


def source():
    points = np.array(
        [
            [
                [2238000, -27284, -1066000],
                [2241600, -27216, -1066000],
                [2241600, -26916, -1067200],
            ],
            [
                [2241600, -26916, -1067200],
                [2241600, -27216, -1066000],
                [2242000, -27192, -1066000],
            ],
            [
                [2238000, -27284, -1066000],
                [2238000, -27356, -1065000],
                [2239000, -27220, -1066000],
            ],
            [
                [2239000, -27220, -1066000],
                [2239000, -27276, -1065000],
                [2240000, -27156, -1066000],
            ],
            [
                [2240000, -27156, -1066000],
                [2240000, -27348, -1065000],
                [2241000, -27256, -1066000],
            ],
            [
                [2242000, -27192, -1066000],
                [2241000, -27256, -1066000],
                [2241500, -27228, -1065500],
            ],
        ]
    )
    return SimpleNamespace(
        p=points,
        chunk=np.zeros(6, dtype=int),
        parent=FACES,
        order=FACES,
        paint=np.tile([153, 183, 97, 4], (6, 3)),
        rows=[[PAGE, CHUNK, 0, 5942, 4876, 5070]],
        frames=[[4876, 1124, -5, -552, 0.002, 5074, False]],
        reserved=set(),
        zones=sh.STRtree([]),
        patches={},
        check=lambda p: p[:, 1],
    )


class QilinGrass(unittest.TestCase):
    def test_the_two_original_polylines_cross_inside_one_grid_step(self):
        tape = source()
        original = tape.p.copy()
        left, right = bind(tape, [3, 2, 0, 5, 1, 4])
        self.assertEqual([tape.parent[item[1]] for item in (left, right)], [2983, 2536])
        panels = []
        for _, i, patch, _ in (left, right):
            p = np.array(tape.frames[0][1:4]) * 2000 + patch * 4
            self.assertTrue(np.all(p[:, :, 2] == -1066000))
            self.assertGreaterEqual(p[:, :, 0].min(), original[i, :, 0].min())
            self.assertLessEqual(p[:, :, 0].max(), original[i, :, 0].max())
            panels.extend(p)
        np.testing.assert_array_equal(tape.p, original)
        parts = sh.polygons(np.array(panels)[:, :, :2])
        whole = sh.union_all(parts)
        front = np.vstack([original[0, :2], original[1, 2]])
        back = np.vstack([original[2:5, 0], original[5, 1], original[5, 0]])
        gap = sh.make_valid(sh.Polygon(np.vstack([front, back[-2:0:-1]])[:, :2]))
        self.assertEqual(len(sh.get_parts(gap)), 2)
        self.assertAlmostEqual(whole.area, sh.area(parts).sum())
        self.assertAlmostEqual(gap.difference(whole).area, 0)
        self.assertLess(whole.difference(gap).area / 4e6, 0.00014)
        # Sample every piecewise-linear breakpoint and the exact exchange.
        x0 = sh.LineString(front[:, :2]).intersection(sh.LineString(back[:, :2]))
        x = next(p.x for p in sh.get_parts(x0) if 2240000 < p.x < 2241000)
        self.assertAlmostEqual(x / 2000, 1120.3794392523)
        for u in np.unique(
            np.r_[np.asarray(panels)[:, :, 0].ravel(), front[:, 0], back[:, 0], x]
        ):
            low, high = sorted(np.interp(u, p[:, 0], p[:, 1]) for p in [front, back])
            cross = whole.intersection(sh.LineString([(u, -28000), (u, -27000)]))
            self.assertLess(max(low - cross.bounds[1], cross.bounds[3] - high), 4)

    def test_no_reuse_after_a_new_grade_mask_wall_or_ownership_change(self):
        for change in (
            "claimed",
            "reserved",
            "hidden",
            "higher",
            "drift",
            "parent",
            "zone",
        ):
            t = source()
            if change == "claimed":
                t.patches[0] = {1: [1]}
            elif change == "reserved":
                t.reserved.add(PAGE)
            elif change == "hidden":
                t.frames[0][-1] = True
            elif change == "higher":
                t.p[2, 0, 1] += 4
            elif change == "drift":
                t.check = lambda p: p[:, 1] + 171
            elif change == "zone":
                t.zones = sh.STRtree([sh.box(2238000, -1066100, 2242001, -1065999)])
            else:
                t.order = FACES[::-1]
            with self.subTest(change=change), self.assertRaises(Unbound):
                bind(t, range(6))
        with self.assertRaises(Unbound):
            bind(source(), range(5))


if __name__ == "__main__":
    unittest.main()
