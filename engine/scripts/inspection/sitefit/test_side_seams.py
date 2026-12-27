# SPDX-License-Identifier: MIT
"""A player looking uphill can see a wall through a fully covered footprint."""

import unittest
from copy import deepcopy

import numpy as np
from section import VISIBLE
from side_seams import compare, gaps, inspect, loose

# Songshan 1 stair, d7e487be30af80ea / 10 / 2750 and neighbouring 2752.
# In the XZ projection M is the exact midpoint of AC. It is 264 mm too high.
A = (-202.9, 3.118, 96.4)
B = (-205.45, 2.534, 97)
C = (-205, 2.534, 97)
D = (-204.5, 2.756, 97)
M = (-203.95, 3.09, 96.7)
H = (-203.95, 2.826, 96.7)
N = (-205.225, 2.534, 97)
STAIR = [(A, B, C), (A, M, D), (M, C, D)]


class Capture:
    def __init__(self, terrain, returns=()):
        self.ends = np.array([len(terrain) + len(returns)])
        self.bands = np.array([0])
        self.v = np.zeros(self.ends[0], dtype=VISIBLE)
        self.v["p"] = [*terrain, *returns]
        self.terrain = terrain

    def surfaces(self):
        return np.arange(len(self.terrain))

    def source(self, k):
        return {"page": "d7e487be30af80ea", "chunk": 10, "face": 2750 if k == 0 else 2752}


def report(terrain=STAIR, returns=()):
    counts, sites = inspect(Capture(terrain, returns), 0.00005)
    return {
        "schema": 1,
        "world": "test",
        "geometry": "wsp",
        "source": "origin",
        "rect": [-220, 76, -178, 112],
        "minimum": 0.00005,
        "summary": counts,
        "sites": sites,
    }


class SideTest(unittest.TestCase):
    def test_unchanged_coverage_has_two_open_sides(self):
        rows = report()["sites"]
        self.assertEqual(len(rows), 2)
        self.assertAlmostEqual(sum(r["area"] for r in rows), np.hypot(2.1, 0.6) * 0.264 * 0.5, 7)
        for row in rows:
            self.assertEqual({r["face"] for r in row["origins"]}, {2750, 2752})
            self.assertAlmostEqual(row["meanHeight"], 0.132)
            x, y, z = row["point"]
            self.assertAlmostEqual((x - A[0]) * 0.6 + (z - A[2]) * 2.1, 0, 6)
            self.assertLess(y, 3.118)

    def test_shared_profile_and_collinear_t_are_closed(self):
        wet = report([(A, B, M), (B, N, M), (N, C, M), *STAIR[1:]])
        self.assertEqual(wet["sites"], [])
        straight = report([STAIR[0], (A, H, D), (H, C, D)])
        self.assertEqual(straight["sites"], [])

    def test_real_vertical_sides_close_only_their_own_span(self):
        self.assertEqual(report(returns=[(A, C, M)])["sites"], [])
        one = report(returns=[(A, H, M)])["sites"]
        self.assertEqual(len(one), 1)
        self.assertLess(one[0]["point"][0], M[0])
        offset = (np.array([A, C, M]) + [0, 0, 0.01]).tolist()
        self.assertEqual(len(report(returns=[offset])["sites"]), 2)
        # A face whose first edge is plumb still has a valid XZ line.
        self.assertEqual(report(returns=[(H, M, C), (M, H, A)])["sites"], [])

    def test_crossing_heights_do_not_cancel(self):
        edges = np.array([[[0, 500, 0], [0, 0, 2000]], [[0, 500, 2000], [0, 0, 0]]])
        cuts = list(gaps(edges, 0.00005))
        self.assertEqual(len(cuts), 2)
        self.assertAlmostEqual(sum(g.area * s / 2000**2 for _, _, _, g, s in cuts), 0.125)
        self.assertFalse(list(gaps(edges[[0, 0]], 0.00005)))
        self.assertFalse(list(gaps(edges, 0.064)))
        self.assertEqual(len(loose(np.empty((0, 3, 3), dtype=int))), 0)

    def test_moving_cover_keeps_count_but_exposes_new_side(self):
        old = report(returns=[(M, A, H)])
        new = report(returns=[(H, C, M)])
        compare(new, old)
        self.assertEqual(old["summary"]["sites"], new["summary"]["sites"])
        self.assertEqual(new["summary"]["added"], 1)
        self.assertGreater(new["sites"][0]["addedPoint"][0], M[0])
        scan = report()
        compare(scan, deepcopy(scan))
        self.assertEqual(scan["summary"]["added"], 0)
        with self.assertRaisesRegex(ValueError, "rect"):
            compare(new, {**old, "rect": []})


if __name__ == "__main__":
    unittest.main()
