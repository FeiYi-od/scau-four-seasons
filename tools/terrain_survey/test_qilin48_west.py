# SPDX-License-Identifier: GPL-3.0-only
"""Qilin North 48 west shoulder, with the original five-face cap installed."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import numpy as np
import shapely as sh
from game_relief import FACES
from paving_ends import LAWNS, QILIN48_WEST, lawn_panel
from rim_geometry import Unbound


class QilinWest(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(TemporaryDirectory()))
        # Native frames and signatures from the seven contributing grass faces.
        src = [2447, 2429, 2427, 1075, 1118, 1165, 1209]
        p = np.array([
            [[1133000, -16570, -470130], [1133000, -16415, -470710], [1131800, -16713, -470400]],
            [[1132300, -16745, -469100], [1133000, -16649, -469260], [1133000, -16570, -470130]],
            [[1133000, -16776, -469090], [1133000, -16649, -469260], [1132300, -16745, -469100]],
            [[1133000, -16337, -471000], [1133000, -16604, -470000], [1133500, -16406, -470500]],
            [[1133000, -16604, -470000], [1133000, -16633, -469500], [1133250, -16586, -469750]],
            [[1133000, -16633, -469500], [1133000, -16640, -469375], [1133125, -16617, -469500]],
            [[1133000, -16640, -469375], [1133000, -16652, -469250], [1133125, -16616, -469375]],
        ]) * 2
        cap = [
            3000, -7637, -17090, 2985, -7639, -17088, 3000, -7637, -17088,
            3000, -7637, -17090, 2300, -7745, -17100, 2985, -7639, -17088,
            3000, -7637, -17090, 3000, -7747, -17088, 3000, -7745, -17090,
            3000, -7637, -17088, 3000, -7747, -17088, 3000, -7637, -17090,
            3000, -7637, -17090, 3000, -7776, -17090, 2300, -7745, -17100,
        ]
        raw = np.zeros(len(src), dtype=FACES)
        raw["p"] = p / 2000
        raw.tofile(folder / "visible.bin")
        self.tape = SimpleNamespace(
            folder=folder, p=p, chunk=np.zeros(len(src), dtype=int),
            normal=np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
            rows=[[QILIN48_WEST[0], 13, 0, 5822, 2979, len(src)]],
            frames=[[2979, 1130, -9, -452, .001, 3023, False]],
            parent=src, order=src, colour=[0x99B76104] * len(src),
            paint=np.tile([153, 183, 97, 4], (len(src), 3)),
            patches={0: {2: cap}}, reserved=set(), zones=sh.STRtree([]),
            check=lambda v: np.interp(v[:, 2], [-941000, -940000, -939000, -938000],
                                      [-32950, -33220, -33250, -33280]),
        )

    def test_only_the_visible_west_shoulder_interval_is_returned(self):
        self.assertIn(QILIN48_WEST, LAWNS)
        t = self.tape
        old, cap = t.p.copy(), t.patches[0][2].copy()
        page, block, owner, patch = lawn_panel(t, *QILIN48_WEST)
        self.assertEqual((page, block, owner), ("f2ae2015d07781e6", 13, 2447))
        np.testing.assert_array_equal(t.p, old)
        self.assertEqual(t.patches, {0: {2: cap}})
        xyz = patch + np.array([1130000, -9000, -452000])
        self.assertTrue(np.all(xyz[:, :, 0] == 1133000))
        self.assertTrue(np.all(np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0])[:, 0] > 0))
        faces = sh.polygons(xyz[:, :, [2, 1]])
        wall = sh.union_all(faces)
        self.assertEqual(wall.area, sh.area(faces).sum())
        floor = [(-469090, -17000), (-470710, -17000)]
        west = sh.Polygon([(-470710, -16415), (-470130, -16570), (-469260, -16649),
                           (-469090, -16776), *floor])
        east = sh.Polygon([(-471000, -16337), (-470000, -16604), (-469500, -16633),
                           (-469375, -16640), (-469250, -16652), (-469000, -16798),
                           (-469000, -17000), (-471000, -17000)])
        opening = west - east
        self.assertAlmostEqual(opening.area, 9050.776539, places=5)
        self.assertLess((opening - wall).area, 1e-6)
        self.assertTrue(opening.buffer(1).covers(wall))
        self.assertEqual(wall.bounds[::2], (-470126, -469256))
        t.patches[0][0] = patch.ravel().tolist()
        with self.assertRaisesRegex(Unbound, "authority"):
            lawn_panel(t, *QILIN48_WEST)

    def test_missing_or_altered_cap_and_changed_native_edge_are_refused(self):
        t = self.tape
        cap = t.patches[0].pop(2)
        with self.assertRaisesRegex(Unbound, "west cap"):
            lawn_panel(t, *QILIN48_WEST)
        t.patches[0][2] = [cap[0] + 1, *cap[1:]]
        with self.assertRaisesRegex(Unbound, "west cap"):
            lawn_panel(t, *QILIN48_WEST)
        t.patches[0][2] = cap
        t.p[4, 0, 1] -= 2
        with self.assertRaisesRegex(Unbound, "resurvey"):
            lawn_panel(t, *QILIN48_WEST)
