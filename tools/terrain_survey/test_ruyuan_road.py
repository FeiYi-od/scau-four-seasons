# SPDX-License-Identifier: GPL-3.0-only
"""Retained district source, local walkable profile and stair-side closure."""

import unittest
from types import SimpleNamespace

import numpy as np
import ruyuan_road as west
from street_grade import patch
from survey import ROOT, read


class WestTerrace(unittest.TestCase):
    def setUp(self):
        atlas = read(ROOT / "engine/content/campus/atlas.json")
        frame = {"x": -1600, "z": -1152, "cell": 2, "cols": 1601, "rows": 993}
        meta = {key: atlas[key]["sha256"] for key in ("geometry", "contact")}
        self.frame = frame
        self.site = SimpleNamespace(
            meta={**meta, "frame": frame, "layers": atlas["layers"]},
            grid=np.zeros(frame["rows"] * frame["cols"], dtype=np.int16),
        )
        self.source = west.ledger(self.site)
        for index, _, cut in self.source["grid"]:
            self.site.grid[index] = cut

    def test_replay_only_the_road_intrusion(self):
        rows = west.ground_nodes(self.site, self.source)
        self.assertEqual(len(rows), 41)
        self.assertIn([1198146, -915, -844], rows)
        self.assertIn([1198145, -879, -843], rows)
        self.assertEqual(max(y - b for _, b, y in rows), 71)
        k = np.array([r[0] for r in rows])
        x, z = k % 1601 * 2 - 1600, k // 1601 * 2 - 1152
        self.assertEqual((x.min(), x.max(), z.min(), z.max()), (-408, -400, 318, 348))
        self.site.grid[1198146] += 1
        with self.assertRaisesRegex(ValueError, "unbound"):
            west.ground_nodes(self.site, self.source)
        self.site.meta["contact"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "survey"):
            west.ledger(self.site)

    def test_no_extra_cut_on_the_boardwalk_or_the_east_bank(self):
        x, z = np.meshgrid(np.arange(-410, -370, 0.25), np.arange(300, 440, 0.25))
        y = -7 + np.cos(x * 0.1) + np.sin(z * 0.2)
        old = west.grade_terrace(x, z, y, legacy=True)
        new = west.grade_terrace(x, z, y)
        self.assertTrue(np.all((old <= new) & (new <= y)))
        kept = (z >= 349) | (x >= -399.25) | (z <= 303)
        np.testing.assert_array_equal(new[kept], old[kept])
        self.assertEqual(west.grade_terrace(-404, 344, -8.44), -8.44)
        self.assertAlmostEqual(
            west.grade_terrace(-404, 344, -8.44, legacy=True), -9.15, delta=0.005
        )

    def test_both_owners_and_exact_unmount(self):
        nodes = west.ground_nodes(self.site, self.source)
        rows = west.half_metres(self.source, nodes)
        self.assertEqual(len(rows), 36)
        forward = [[i, 0, y] for i, y in rows]
        cells = patch([], self.frame, forward)
        self.assertEqual([r[0] for r in cells], [1194944, 1196545, 1198146, 1199747])
        for a, b, profile in zip(
            cells[:-1], cells[1:], ([14, 9, 5], [7, 4, 2], [4, 3, 1]), strict=True
        ):
            self.assertEqual(a[-5:], b[1:6])
            self.assertEqual(a[-5:], [0, *profile, 0])
        self.assertEqual(patch(cells, self.frame, [[i, y, 0] for i, y in rows]), [])
        with self.assertRaisesRegex(ValueError, "changed parent"):
            patch(cells, self.frame, forward)
        with self.assertRaisesRegex(ValueError, "unsigned"):
            west.half_metres(self.source, [r for r in nodes if r[0] != 1198147])

    def test_the_two_parent_chords_meet_under_the_sixth_tread(self):
        slot = (west.PAGE, 9)
        self.site.index = {slot: 0}
        self.site.frames = [[680, -408, -9, 360, 0.001, 686, False]]
        self.site.blocks = [[*slot, 0, 5330, 680, 686]]
        a = [7300, 78, -19500]
        b = [4500, 555, -16000]
        faces = {296: ([8600, -181, -16400], a, b), 298: ([5200, 630, -19300], b, a)}
        groups = {
            (*slot, 5330, i): (np.ravel(v).tolist(), np.ravel(v).tolist())
            for i, v in faces.items()
        }

        def grade(p):
            return np.interp(p[:, 2], [342, 342.5], [-8.985, -8.873])

        fans = []
        west.step_corner(self.site, groups, grade, fans)
        self.assertEqual(groups, {})
        self.assertEqual(fans[0][5], 4)
        north, south = [np.reshape(part[2], (3, 3, 3)) for part in fans[0][7]]
        np.testing.assert_array_equal(north[:, 1:], south[::-1, 2:0:-1])
        np.testing.assert_array_equal(
            north[:2, 2], [[6100, 9, -18000], [5700, 121, -17500]]
        )
        with self.assertRaisesRegex(ValueError, "already"):
            west.step_corner(self.site, {}, grade, fans)


if __name__ == "__main__":
    unittest.main()
