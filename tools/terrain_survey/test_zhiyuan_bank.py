# SPDX-License-Identifier: GPL-3.0-only
"""Native chunk 7 triangle ordinals, terrain samples in cm and 65 previously
exposed half-metre stations east of Zhiyuan. No large data pack required.
"""

import unittest
from collections import Counter
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

import numpy as np
import shapely as sh

from entrance_bake import Passage
from game_relief import FACES
from grade_surface import Grade
from lawn_faces import SCALE, Lawn
from street_clearance import planes
from zhiyuan_bank import KEY, ROOTS, STAMP, TURF, build, edges, fit_zhiyuan, verify

POINTS = np.array(
    [
        [818900, -6676, 410000],
        [819100, -6634, 415700],
        [819300, -6586, 421500],
        [819500, -6458, 427200],
        [819600, -6224, 433000],
        [820000, -8182, 414300],
        [821100, -8714, 418700],
        [821300, -6894, 424400],
        [821500, -6672, 430200],
        [821900, -10210, 414300],
        [822200, -8286, 423000],
        [822600, -10390, 410000],
        [822800, -10390, 414300],
        [823000, -10390, 418700],
        [823000, -8430, 430900],
        [823200, -10390, 423000],
        [823300, -10390, 427400],
        [825800, -9202, 432200],
        [826200, -10390, 428700],
    ]
)
NATIVE = {
    255: [0, 5, 11],
    256: [6, 9, 5],
    257: [9, 11, 5],
    258: [6, 10, 13],
    259: [16, 15, 10],
    260: [15, 13, 10],
    261: [13, 12, 9],
    262: [12, 11, 9],
    263: [9, 6, 13],
    284: [2, 7, 10],
    285: [7, 16, 10],
    286: [10, 6, 2],
    287: [6, 5, 1],
    288: [5, 0, 1],
    289: [1, 2, 6],
    290: [16, 7, 3],
    291: [7, 2, 3],
    292: [4, 8, 3],
    293: [8, 16, 3],
    294: [16, 8, 14],
    295: [8, 4, 14],
    296: [16, 14, 17],
    298: [18, 16, 17],
}
GRID = np.array(
    [
        [-657, -775, -978, -1089, -1089, -1088],
        [-657, -810, -1026, -1089, -1089, -1085],
        [-657, -844, -1039, -1089, -1089, -1084],
        [-657, -668, -1039, -1089, -1089, -1084],
        [-656, -667, -1039, -1089, -1089, -1084],
        [-654, -665, -993, -1089, -1089, -1084],
        [-651, -661, -923, -1089, -1089, -1084],
        [-646, -672, -700, -1089, -1089, -1084],
        [-641, -665, -695, -1089, -1089, -1084],
        [-635, -660, -688, -1030, -1039, -1084],
        [-628, -647, -675, -941, -994, -1036],
        [-620, -634, -719, -825, -930, -990],
        [-610, -619, -652, -745, -860, -926],
    ]
)


def ribbon(panels):
    count = Counter(
        key for row in panels.values() for face in row for key in edges(face)
    )
    return {key for key, n in count.items() if n == 1}


def heights(panels, points):
    tri = np.vstack(list(panels.values())) / SCALE
    tree = sh.STRtree(sh.polygons(tri[:, :, ::2]))
    r, i = tree.query(sh.points(points[:, ::2]), predicate="intersects")
    values = np.full(len(points), -np.inf)
    np.maximum.at(
        values,
        r,
        (planes(tri)[i] * np.c_[points[r, 0], points[r, 2], np.ones(len(r))]).sum(1),
    )
    return values


class ZhiyuanBank(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        site = cls.site = Passage.__new__(Passage)
        site.index = {KEY: 0}
        site.ids = np.array(list(NATIVE))
        site.start = np.array([0, len(NATIVE)])
        site.blocks = [[*KEY, 0, 11740, 415, len(NATIVE)]]
        site.frames = [[415, 852, -9, 411, 0.002, 423, False]]
        site.faces = np.zeros(len(NATIVE), dtype=FACES)
        site.faces["p"] = POINTS[list(NATIVE.values())] / 1000
        site.faces["face"] = site.ids
        site.faces["ink"] = [153, 183, 97, 4]
        frame = {"x": 818, "z": 410, "cell": 2, "rows": 13, "cols": 6}
        site.meta = {"frame": frame}
        site.grid = GRID.ravel()
        site.forest = np.zeros((14960, 6), dtype="f4")
        for i, values in ROOTS.values():
            site.forest[i] = np.array(values) / 1000
        cls.spec = {
            "groundEdges": [[*KEY, 11740, 415, 423, 0, [], []]],
            "fans": [],
            "entries": {"blocks": []},
        }
        cls.bank = Lawn(site, cls.spec, KEY, (11740, TURF, [], STAMP))
        with patch(
            "grade_surface.read", return_value=dict(frame, divisions=4, patches=[])
        ):
            cls.grade = Grade(Path("."), frame, GRID)
        build(cls.bank, cls.grade)

    def test_ownership(self):
        result = verify(self.bank, self.grade)
        self.assertEqual(result["topM2"], 92.555)
        self.assertLessEqual(result["interiorErrorM"], 0.055)
        self.assertEqual(set(self.bank.panels), set(NATIVE))
        self.assertEqual(len(ribbon(self.bank.old)), 13)
        self.assertEqual(ribbon(self.bank.old), ribbon(self.bank.panels))
        self.assertTrue(
            all(
                len(deck) % 2 == 1 and len(deck) <= 127
                for deck in self.bank.panels.values()
            )
        )

    def test_contact_profile(self):
        # Includes the narrow elbow at the stone quay as well as 293.
        sections = {
            819.5: np.arange(416, 421.1, 0.5),
            820: [*np.arange(416, 422.1, 0.5), 427],
            820.5: np.arange(426.5, 428.1, 0.5),
            821: np.arange(425.5, 429.1, 0.5),
            821.5: [424, *np.arange(425.5, 429.6, 0.5)],
            822: [424, *np.arange(425.5, 430.1, 0.5)],
            822.5: np.arange(416, 417.6, 0.5),
            824.5: [429.5],
            825: [429],
            825.5: [428.5],
        }
        sample = np.array([[x, 0.0, z] for x, zz in sections.items() for z in zz])
        self.assertEqual(len(sample), 65)
        ground = self.grade(sample)
        self.assertLess((heights(self.bank.old, sample) - ground).min(), -2.03)
        self.assertLess(abs(heights(self.bank.panels, sample) - ground).max(), 0.011)

    def test_roots(self):
        samples = np.array([v[:3] for _, v in ROOTS.values()]) / 1000
        prior = samples[:, 1] - heights(self.bank.old, samples)
        self.assertGreater(prior[0], 0.656)
        self.assertGreater(prior[1], 0.068)
        np.testing.assert_allclose(
            heights(self.bank.panels, samples), samples[:, 1], atol=1e-8
        )

    def test_stale_source(self):
        site = deepcopy(self.site)
        site.faces["p"][site.face((*KEY, 11740, 293))[1], 0, 1] += 0.002
        with self.assertRaisesRegex(ValueError, "stale lawn source"):
            Lawn(site, self.spec, KEY, (11740, TURF, [], STAMP))

    def test_reserved_root(self):
        spec = deepcopy(self.spec)
        claim = {"pages": [], "bounds": [0, 0, 1, 1], "treeRows": [14952]}
        with (
            patch("zhiyuan_bank.reservations", return_value=[claim]),
            patch("zhiyuan_bank.Passage", return_value=self.site),
            patch("zhiyuan_bank.Grade", return_value=self.grade),
            self.assertRaisesRegex(ValueError, "reserved Zhiyuan bank"),
        ):
            fit_zhiyuan(Path("."), spec)
        self.assertEqual(spec, self.spec)


if __name__ == "__main__":
    unittest.main()
