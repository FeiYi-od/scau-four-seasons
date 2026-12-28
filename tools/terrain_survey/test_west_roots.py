# SPDX-License-Identifier: GPL-3.0-only
"""Local contact proofs. No private survey or engine installation required."""

import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from west_roots import edges, rim, single_bed, solve


def strip(x, z, a, b):
    p = [[x, a, -1], [x, a, 1], [z, b, -1], [z, b, 1]]
    return np.array(p, float)[[[0, 1, 2], [2, 1, 3]]]


class Ring(unittest.TestCase):
    def setUp(self):
        ring = [[-0.5, -0.25, -0.5], [-0.5, -0.25, 0.5], [0.5, -0.25, 0.5], [0.5, -0.25, -0.5]]
        self.profile = {"base": 0, "loops": [ring, ring]}
        self.row = {
            "now": [0, 0.35, 0],
            "protected": False,
            "profiles": [self.profile],
            "oldBed": -0.4,
            "bed": 0.0,
        }
        self.base = strip(-1, 1, 0, 0)
        self.faces = [
            {"client": p.tolist(), "survey": (p - [0, 0.4, 0]).tolist(), "address": ["a", 1, 2, k], "ink": "soil"}
            for k, p in enumerate(self.base)
        ]

    def test_seat_is_first_byte_burying_both_complete_loops(self):
        result = solve(self.row, self.profile, self.base, self.base)
        self.assertEqual(result["code"], 32)
        self.assertLessEqual(result["after"], -0.04)
        self.assertGreater(edges(rim(self.row, self.profile, 31), self.base), -0.04)

    def test_heel_across_narrow_interior_drop(self):
        panels = np.concatenate(
            [
                strip(-1, 0.12, 0.2, 0.2),
                strip(0.12, 0.13, 0.2, 0),
                strip(0.13, 0.14, 0, 0.2),
                strip(0.14, 1, 0.2, 0.2),
            ]
        )
        self.assertAlmostEqual(edges(rim(self.row, self.profile, 0), panels), 0.1, places=6)
        self.assertGreater(solve(self.row, self.profile, panels, panels)["code"], 0)

    def test_occlusion_is_local_and_excludes_a_ceiling(self):
        for dy, code in ((0.15, 0), (2.0, 32)):
            visible = np.concatenate([self.base, self.base + [0, dy, 0]])
            self.assertEqual(solve(self.row, self.profile, visible, self.base)["code"], code)
        self.assertIn("review", solve(dict(self.row, protected=True), self.profile, self.base, self.base))
        self.assertIn("review", solve(self.row, self.profile, self.base, self.base[:1]))

    def test_inherited_adjoining_edge_is_not_a_second_floor(self):
        a, b = self.faces
        for key in ("client", "survey"):
            b[key] = (np.array(b[key]) + [0, 0.008, 0]).tolist()
        self.assertIsNone(single_bed(self.row, [a, b]))
        self.assertEqual(
            single_bed(self.row, [a, b, dict(b, client=(self.base[0] + [0, 0.01, 0]).tolist())]), "multiple levels"
        )
        self.assertEqual(single_bed(self.row, [a]), "open bed")
        self.assertEqual(single_bed(self.row, [dict(f, survey=f["client"]) for f in [a, b]]), "ungraded soil")


if __name__ == "__main__":
    unittest.main()
