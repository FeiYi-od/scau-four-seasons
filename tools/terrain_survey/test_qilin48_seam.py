# SPDX-License-Identifier: GPL-3.0-only
"""Qilin North 48, east of the entrance. Two changes of height order."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import numpy as np
import shapely as sh
from game_relief import FACES
from paving_ends import LAWNS, QILIN48, lawn_panel
from rim_geometry import Unbound


class Qilin48(unittest.TestCase):
    def setUp(self):
        # The seven native grass triangles, in millimetres after the fans.
        faces = np.array([
            [[1141000, -16239, -470000], [1141000, -15925, -471000], [1140500, -16135, -470500]],
            [[1141000, -16303, -469500], [1141000, -16239, -470000], [1140750, -16267, -469750]],
            [[1141000, -16335, -469250], [1141000, -16303, -469500], [1140875, -16317, -469375]],
            [[1141000, -16335, -469250], [1140875, -16343, -469125], [1141000, -16356, -469125]],
            [[1141000, -16356, -469125], [1140875, -16357, -469000], [1141000, -16368, -469000]],
            [[1141000, -15925, -471000], [1141000, -16265, -469805], [1143600, -16124, -470500]],
            [[1141000, -16368, -469000], [1141500, -16342, -469000], [1141000, -16265, -469805]],
        ])
        src = [2025, 2054, 2110, 2111, 2143, 2430, 2437]
        folder = Path(self.enterContext(TemporaryDirectory()))
        raw = np.zeros(len(src), dtype=FACES)
        raw["p"] = faces / 1000
        raw.tofile(folder / "visible.bin")
        self.nodes = np.array([-31980, -31800, -32440, -32540, -32880, -32700])

        def grade(p):
            if not p[:, 1].any():
                np.testing.assert_array_equal(p[:, 0], [2280000, 2284000] * 3)
                np.testing.assert_array_equal(p[:, 2], np.repeat([-944000, -940000, -936000], 2))
                return self.nodes
            return np.interp(p[:, 2], [-942000, -940000, -938000], [-32120, -32490, -32710])

        p = faces * 2
        self.tape = SimpleNamespace(
            folder=folder, p=p, check=grade, chunk=np.zeros(len(src), dtype=int),
            normal=np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
            rows=[[QILIN48[0], 13, 0, 5822, 2979, len(src)]],
            frames=[[2979, 1130, -9, -452, .001, 3023, False]],
            parent=src, order=src, colour=[0x99B76104] * len(src),
            paint=np.tile([153, 183, 97, 4], (len(src), 3)),
            patches={}, reserved=set(), zones=sh.STRtree([]),
        )

    def test_both_crossings_are_sealed_without_a_second_surface(self):
        self.assertIn(QILIN48, LAWNS)
        t = self.tape
        original = t.p.copy()
        page, block, donor, patch = lawn_panel(t, *QILIN48)
        self.assertEqual((page, block, donor), ("f2ae2015d07781e6", 13, 2430))
        np.testing.assert_array_equal(t.p, original)
        xyz = patch + np.array(t.frames[0][1:4]) * 1000
        self.assertTrue(np.all(xyz[:, :, 0] == 1141000))
        triangles = sh.polygons(xyz[:, :, [2, 1]])
        wall = sh.union_all(triangles)
        self.assertEqual(wall.area, sh.area(triangles).sum())
        # Intersect each directed course with the same deep horizontal datum.
        # Their symmetric difference is exactly the open section, including
        # the sliver between the two non-integral crossing stations.
        floor = [(-469000, -17000), (-471000, -17000)]
        west = sh.Polygon([(-471000, -15925), (-470000, -16239), (-469500, -16303),
                           (-469250, -16335), (-469125, -16356), (-469000, -16368), *floor])
        east = sh.Polygon([(-471000, -15925), (-469805, -16265), (-469000, -16368), *floor])
        opening = west ^ east
        self.assertAlmostEqual(opening.area, 18551.598, places=3)
        self.assertLess((opening - wall).area, 1e-6)
        self.assertTrue(opening.buffer(1).covers(wall))
        normals = np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0])[:, 0]
        for facing, section in ((normals < 0, east - west), (normals > 0, west - east)):
            self.assertLess((section - sh.union_all(triangles[facing])).area, .01)
        t.patches = {0: {321: patch.ravel()}}
        with self.assertRaisesRegex(Unbound, "existing upright"):
            lawn_panel(t, *QILIN48)

    def test_changed_support_or_neighbour_requires_resurvey(self):
        for i in range(6):
            self.nodes[i] += 20
            with self.assertRaisesRegex(Unbound, "slope under Qilin"):
                lawn_panel(self.tape, *QILIN48)
            self.nodes[i] -= 20
        for i in range(7):
            self.tape.p[i, 0, 1] += 2
            with self.assertRaisesRegex(Unbound, "resurvey"):
                lawn_panel(self.tape, *QILIN48)
            self.tape.p[i, 0, 1] -= 2
