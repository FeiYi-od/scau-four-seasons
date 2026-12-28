# SPDX-License-Identifier: GPL-3.0-only
"""Native track-side faces, reversed neighbours and active 2 m ground.
Addresses are fragments 1897 and 267 in 63a978b7546dacd5. XYZ in mm, bed in cm.
"""

import gzip
import json
import unittest

import numpy as np
from game_relief import ENGINE, field
from huashan_slope import (
    POOL,
    SOURCES,
    WEST,
    cells,
    inspect_edges,
    level,
    pool_cuts,
    rebuild,
    track_cuts,
    upward,
)
from street_clearance import constraints

A, B, C = (
    [-1361600, -6640, -203300],
    [-1358400, -6360, -206500],
    [-1363800, -6640, -208700],
)
D, E, F = (
    [-1350500, -6690, -223900],
    [-1347500, -4175, -225000],
    [-1352800, -6690, -227300],
)


class HuashanSlope(unittest.TestCase):
    def test_west_bank_requires_the_real_track_cut(self):
        packet = gzip.decompress((ENGINE / "public/campus/hsreal.bin.gz").read_bytes())
        sites = json.loads(packet[4 : 4 + int.from_bytes(packet[:4], "little")])[
            "placements"
        ]
        track_cuts(sites)
        (track,) = [p for p in sites if p["site"] == "huashan-track"]
        with self.assertRaisesRegex(ValueError, "track owner"):
            track_cuts([{**track, "sha256": "0" * 64}])
        (block,) = [
            r for r in track["render"] if r["page"] == WEST and r["chunk"] == 11
        ]
        # This is the high-residual source under the playable path at
        # (-1434,-241.5). A new lowering must invalidate the whole patch.
        vertex = next(v for v in block["lower"] if v[0] // 3 == 18)
        vertex[2] += 1
        with self.assertRaisesRegex(ValueError, "track lowering"):
            track_cuts(sites)
        vertex[2] -= 1
        (pool,) = [p for p in sites if p["site"] == "huashan-pool"]
        (turn,) = [r for r in pool["render"] if r["page"] == WEST and r["chunk"] == 12]
        # A pool-side corner is independently signed even though the
        # opposite track-side corner is still an exact match.
        vertex = next(v for v in turn["lower"] if v[0] // 3 == 348)
        vertex[2] -= 1
        with self.assertRaisesRegex(ValueError, "pool lowering"):
            track_cuts(sites)
        vertex[2] += 1
        turn["drop"].append([350, 1])
        with self.assertRaisesRegex(ValueError, "pool lowering"):
            track_cuts(sites)

    def bend(self, face, source, x, z, ground):
        source = {i: np.array(tri) for i, tri in source.items()}
        grid = np.array(ground)
        frame = {"x": x, "z": z, "rows": len(grid), "cols": len(grid[0]), "cell": 2}

        def grade(p):
            return field(grid, p[..., 0], p[..., 2], frame) * 0.01

        # Only this face is active in the fixture. In the full fan these
        # three corners are internal and the adjacent faces continue out.
        anchors = {tuple(p[::2]): p[1] for p in level(source[face][:, ::2], grade)}
        out = rebuild(source, grade, anchors, set(), (face,), (face,))
        inspect_edges(source, out, anchors)
        for i, p in out.items():
            self.assertGreater(len(p), 1)
            self.assertEqual(len(p) % 2, 1)
            self.assertEqual(upward(p)[:, 1].sum(), upward(source[i][None])[0, 1])
        old = source[face][None] / 1000
        bed = cells(grade, old)
        before = constraints(bed, old)[1]
        after = constraints(bed, out[face] / 1000)[1]
        self.assertLess(abs(after).max(), 0.025)
        out[face][0, 0, 1] += 1
        with self.assertRaises(ValueError):
            inspect_edges(source, out, anchors)
        return before

    def test_pool_lowering_across_two_fragments(self):
        # f267/36 against f1897/66: the footprint matches, but the old
        # pool cut dropped their shared ends by 50 and 414 mm on one side
        # and left the opposing edge a further three millimetres lower.
        a = [-1394800, -6748, -202400]
        b = [-1392000, -7045, -199500]
        c = [-1392000, -6690, -205300]
        diff = self.bend(
            (1, 36),
            {
                (1, 36): [a, b, c],
                (1, 35): [[-1397700, -6690, -205300], a, c],
                (1, 41): [
                    [-1392000, -7057, -199500],
                    [-1394800, -6761, -202400],
                    [-1397700, -7021, -199500],
                ],
                66: [
                    [-1392000, -6693, -205300],
                    [-1392000, -7048, -199500],
                    [-1391500, -6976, -200700],
                ],
            },
            -1396,
            -206,
            [
                [-638, -638, -638, -638],
                [-638, -638, -638, -638],
                [-652, -633, -639, -639],
                [-664, -664, -664, -664],
                [-658, -658, -658, -658],
            ],
        )
        self.assertLess(diff.min(), -0.50)

    def test_pool_owner_and_historical_cuts_are_required(self):
        blocks = [
            {"page": page, "chunk": c, "fragment": f, "lower": []}
            for c, (page, f, _) in SOURCES.items()
        ]
        pool = {
            "site": "huashan-pool",
            "asset": "hspool",
            "sha256": POOL,
            "render": blocks,
        }
        with self.assertRaisesRegex(ValueError, "pool owner"):
            pool_cuts([{**pool, "sha256": "0" * 64}])
        with self.assertRaisesRegex(ValueError, "pool lowering"):
            pool_cuts([pool])

    def test_pool_turn_above_old_turf(self):
        diff = self.bend(
            190,
            {
                190: [A, B, C],
                34: [B, A, [-1356700, -3354, -202000]],
                192: [[-1359500, -6640, -209200], C, B],
                207: [[-1366900, -4884, -205600], A, C],
            },
            -1364,
            -210,
            [
                [-638, -639, -614, -486],
                [-651, -649, -561, -534],
                [-426, -384, -341, -299],
                [-426, -384, -341, -299],
                [-426, -384, -341, -299],
            ],
        )
        self.assertLess(diff.min(), -3.2)

    def test_track_toe_below_old_turf(self):
        diff = self.bend(
            567,
            {
                567: [D, E, F],
                566: [[-1353600, -6690, -222700], D, F],
                572: [E, D, [-1348200, -3241, -220500]],
                580: [E, [-1349800, -6690, -228400], F],
            },
            -1354,
            -228,
            [
                [-638, -638, -638, -638, -638],
                [-638, -638, -638, -638, -344],
                [-638, -638, -638, -343, -335],
                [-638, -638, -638, -330, -326],
            ],
        )
        self.assertGreater(diff.max(), 1.42)
