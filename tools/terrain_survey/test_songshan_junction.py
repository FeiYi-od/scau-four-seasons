# SPDX-License-Identifier: GPL-3.0-only
"""Market lane. Coordinates in millimetres from the two WSP resolutions."""

import unittest
from collections import Counter
from types import SimpleNamespace

import numpy as np
import shapely as sh

from game_relief import FACES
from songshan_junction import BASE, SLAB, STONE, open_area, sources, walk_rings
from songshan_lawn import cells, meet

# Quantised survey before ground-edge moves. Keep the doubled-back faces
# of the first paving segment and the fractional Y values of the fine band.
VERTICES = np.array(
    [
        [-29600, 1620, -165000],
        [-28500, 1671, -159300],
        [-29100, 1616, -165000],
        [-27500, 1736, -153500],
        [-26400, 1768, -147800],
        [-27200, 1735, -153500],
        [-30200, 1623, -165000],
        [-31100, 1520, -170800],
        [-31400, 1520, -170800],
        [-32000, 1277, -176500],
        [-32900, 914, -182300],
        [-32600, 1271, -176500],
        [-33900, 557, -188000],
        [-33200, 911, -182300],
        [-30800, 1520, -170800],
        [-28100, 1703, -156400],
        [-25400, 1749, -142000],
        [-27800, 1737, -153500],
        [-29900, 1622, -165000],
        [-29000, 1676, -159200],
        [-31400, 1422, -173600],
        [-33900, 556.5, -188000],
        [-32800, 915.5, -182300],
        [-32700, 916.5, -182300],
        [-31700, 1279, -176500],
        [-32300, 1105, -179400],
        [-33100, 819.5, -183700],
        [-32600, 1014, -180800],
        [-33200, 772, -184400],
        [-32000, 1237.5, -177200],
        [-31500, 1354.5, -175100],
        [-31400, 1422.5, -173600],
        [-30600, 1519, -170800],
        [-31500, 1280.5, -176500],
        [-30500, 1518.5, -170800],
        [-30600, 1556, -169300],
        [-28300, 1669, -159300],
        [-26300, 1767, -147800],
        [-26000, 1769.5, -145600],
        [-26700, 1763, -149200],
        [-26600, 1768.5, -147800],
        [-27400, 1742, -152800],
        [-27800, 1736.5, -153500],
    ]
)
INDICES = {
    (19, 526): [0, 1, 2],
    (19, 527): [3, 4, 5],
    (19, 576): [11, 8, 9],
    (19, 577): [6, 7, 8],
    (19, 578): [7, 9, 8],
    (19, 579): [9, 10, 11],
    (19, 580): [12, 13, 10],
    (19, 581): [13, 11, 10],
    (19, 607): [14, 15, 12],
    (19, 608): [15, 16, 12],
    (19, 609): [15, 14, 17],
    (19, 610): [14, 18, 17],
    (19, 611): [18, 19, 17],
    (19, 612): [19, 20, 6],
    (19, 613): [20, 12, 6],
    (19, 614): [20, 19, 18],
    (18, 0): [21, 22, 23],
    (18, 1): [22, 24, 23],
    (18, 7): [25, 26, 27],
    (18, 8): [21, 28, 26],
    (18, 9): [28, 27, 26],
    (18, 10): [27, 29, 25],
    (38, 9): [30, 25, 31],
    (38, 10): [29, 31, 25],
    (39, 9): [24, 32, 33],
    (39, 10): [0, 34, 32],
    (39, 23): [14, 30, 31],
    (39, 24): [31, 35, 14],
    (39, 25): [35, 18, 14],
    (40, 18): [3, 36, 1],
    (40, 19): [16, 37, 4],
    (40, 33): [42, 40, 39],
    (40, 34): [16, 38, 40],
    (40, 35): [38, 39, 40],
    (40, 36): [39, 41, 42],
    (40, 37): [41, 15, 42],
}


def paving_site():
    faces = np.zeros(len(INDICES), dtype=FACES)
    addresses = list(INDICES)
    for i, ((_, num), corners) in enumerate(INDICES.items()):
        faces[i]["ink"] = SLAB
        faces[i]["face"] = num
        faces[i]["p"] = VERTICES[corners] / 1000

    def face(address, *, derived):
        assert not derived
        return 0, addresses.index((address[1], address[-1]))

    return SimpleNamespace(frames=[[0] * 7], faces=faces, face=face)


class SongshanTest(unittest.TestCase):
    def test_stone_cells_cover_exactly_three_real_apertures(self):
        src = sources(paving_site(), STONE, SLAB)
        # This check concerns planimetric support. Lift every interior station
        # to 1.5 m to ensure it is shared across both sides.
        rings = walk_rings(src, lambda p: np.full(len(p), 1.5))
        self.assertEqual(set(rings), {607, 608, 609, 610, 612, 613, 614})
        before = sh.union_all(sh.polygons(np.array(list(src.values()))[:, :, ::2]))
        old = [tri for (c, i), tri in src.items() if c != 19 or i not in rings]
        kept = sh.union_all(sh.polygons(np.array(old)[:, :, ::2]))
        panels = np.vstack([cells(nodes) for nodes in rings.values()])
        self.assertEqual(len(panels), 57)
        area = sh.polygons(panels[:, :, ::2])
        fresh = sh.union_all(area)
        self.assertEqual(fresh.area, sh.area(area).sum())
        self.assertEqual(fresh.area, 10038962.5)
        self.assertLess((kept & fresh).area, 6)
        self.assertLess((before - (kept | fresh)).area, 0.0001)
        self.assertAlmostEqual((fresh - before).area, 2876927.114, delta=0.01)
        for point in [
            (-30142.935, -167900),
            (-32693.715, -181181.818),
            (-30262.5, -167150),
        ]:
            self.assertFalse(before.covers(sh.Point(point)))
            self.assertTrue(fresh.covers(sh.Point(point)))
        counts = Counter()
        for tri in panels:
            for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
                counts[tuple(a), tuple(b)] += 1
        for (a, b), n in counts.items():
            self.assertEqual(n, 1)
            if a[1] == 1500 or b[1] == 1500:
                self.assertEqual(counts[b, a], 1)

    def test_reject_upstream_paint_or_corner_change_even_on_a_back_face(self):
        site = paving_site()
        i = list(INDICES).index((18, 9))
        site.faces[i]["ink"][-1] = 4
        with self.assertRaisesRegex(ValueError, "source"):
            sources(site, STONE, SLAB)
        site.faces[i]["ink"] = SLAB
        site.faces[i]["p"][2, 1] += 0.0005
        with self.assertRaisesRegex(ValueError, "contour"):
            sources(site, STONE, SLAB)

    def test_distinct_precision_lattices_meet_at_unchanged_stations(self):
        cap = np.array([[-10400, 1505, -163500], [-5200, 1419, -164200]])
        rim = np.array(
            [
                [0, 1352, -164800],
                [5200, 1256, -165400],
                [10400, 1090, -166000],
                [15600, 898, -166600],
                [20800, 684, -167200],
                [25000, 464, -167684],
                [25000, 470, -167524],
            ]
        )
        foot = np.array(
            [
                [-4800, 1416, -164200],
                [700, 1346, -164800],
                [6300, 1240, -165400],
                [11800, 1050, -166000],
                [17400, 830, -166700],
                [22900, 588, -167300],
            ]
        )
        west, east = meet(cap, rim, foot)
        self.assertEqual((len(west), len(east)), (2, 11))
        self.assertFalse((east % 2).any())
        self.assertEqual(
            set(map(tuple, west.reshape(-1, 3))) & set(map(tuple, east.reshape(-1, 3))),
            {tuple(foot[0]), tuple(rim[0])},
        )
        tiles = np.vstack([west, east])
        self.assertTrue(
            (
                np.cross(tiles[:, 1] - tiles[:, 0], tiles[:, 2] - tiles[:, 0])[:, 1] > 0
            ).all()
        )
        top = sh.polygons(tiles[:, :, ::2])
        self.assertEqual(sh.area(top).sum(), 3631200)
        self.assertTrue(
            sh.union_all(top).equals(
                sh.Polygon(np.vstack([cap, rim, foot[::-1]])[:, ::2])
            )
        )

    def test_reject_cover_from_another_face(self):
        faces = np.zeros(2, dtype=FACES)
        faces["p"][0] = [[-30, 1.5, -168], [-30.5, 1.6, -167], [-29.8, 1.6, -167]]
        site = SimpleNamespace(
            faces=faces,
            ids=np.array([607, 606]),
            index={(BASE, 19): 0},
            rows=lambda i: slice(0, 2),
        )
        plan = {(19, 607): np.rint(faces["p"][:1] * 1000).astype(int)}
        open_area(site, STONE[:1], plan, 6)
        faces["p"][1] = faces["p"][0, ::-1]
        with self.assertRaisesRegex(ValueError, "occupied"):
            open_area(site, STONE[:1], plan, 6)


if __name__ == "__main__":
    unittest.main()
