# SPDX-License-Identifier: GPL-3.0-only
"""Check both directions of the pavement/planting T-junction."""

import unittest
from fractions import Fraction
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import numpy as np
import shapely as sh
from game_relief import FACES
from paving_ends import (
    BEDS,
    LAWNS,
    SLOPE,
    YANSHAN,
    corner_panels,
    join,
    lawn_panel,
    lawn_profile,
    return_strip,
    section,
    shallows,
)
from rim_geometry import SCALE, Unbound


class PavingEnds(unittest.TestCase):
    def test_join_uses_the_whole_clipped_span_only(self):
        # Taishan 20. Corner (1139,468.58) is less than a millimetre off
        # the diagonal. Even a single snapped end used to leave daylight.
        stone = np.array([[2276000, -17920, 937200], [2285600, -17996, 937000], [2285600, -17760, 933400]])
        bed = np.array([[2278000, -17936, 937160], [2276000, -17916, 937200], [2278000, -17980, 938000]])
        result = join(stone, bed, 4)
        a, b, c = stone
        t, u = bed[:2]
        np.testing.assert_array_equal(result, [[a, t, c], [t, b, c], [a, u, t]])
        shape = sh.Polygon(stone[:, ::2])
        polys = sh.polygons(result[:, :, ::2])
        self.assertTrue(sh.union_all(polys).covers(shape))
        self.assertEqual(sum(p.area for p in polys), shape.area + 8000)
        self.assertEqual(polys[-1].area, 0)

    def test_paver_meets_the_far_end_without_lowering_the_pavement(self):
        stone = np.array([[-388400, -3252, 772800], [-384800, -3266, 767600], [-392000, -2640, 765400]])
        turf = np.array([[-384800, -3354, 767600], [-386460, -3370, 770000], [-386000, -3434, 770000]])
        cut = join(stone, turf, 2)
        a, b, c = stone
        end, start = turf[:2]
        knot = [-386460, -3260, 770000]
        np.testing.assert_array_equal(cut, [[a, knot, c], [knot, b, c], [knot, start, b], [b, start, end]])
        self.assertTrue((cut % 2 == 0).all())

    def test_reject_a_break_fold_crossing_or_unrelated_level(self):
        stone = np.array([[0, 12, 0], [400, 12, 0], [0, 12, -200]])
        grass = np.array([[100, 4, 4], [0, 4, 0], [0, 4, 200]])
        self.assertEqual(len(join(stone, grass, 4)), 4)
        for at, axis, v in (
            (0, 0, 0),
            (0, 0, 400),
            (0, 2, -4),
            (0, 2, 8),
            (1, 2, -4),
            (0, 1, -144),
            (0, 1, 20),
        ):
            changed = grass.copy()
            changed[at, axis] = v
            with self.assertRaises(Unbound):
                join(stone, changed, 4)
        stone[2, 2] = 200
        with self.assertRaisesRegex(Unbound, "invalid"):
            join(stone, grass, 4)



class ExposedEnd(unittest.TestCase):
    def setUp(self):
        # Real 4d7c/0/252 return, including the 0.535 station that a
        # coarse centre/end-only fit would miss.
        p = np.array([
            [[-194000, 5408, 84000], [-194000, 5384, 84248], [-193752, 5396, 84000]],
            [[-193752, 5396, 84000], [-194000, 5384, 84248], [-193752, 5372, 84248]],
            [[-193752, 5396, 84000], [-193752, 5372, 84248], [-193500, 5384, 84000]],
            [[-193500, 5384, 84000], [-193752, 5372, 84248], [-193500, 5364, 84248]],
            [[-193500, 5384, 84000], [-193500, 5364, 84248], [-193252, 5352, 84248]],
            [[-193000, 5364, 84000], [-193500, 5384, 84000], [-193252, 5352, 84248]],
        ])
        self.tape = SimpleNamespace(
            p=p, normal=np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
            parent=[1734, 1737, 1736, 1740, 1739, 1744], order=[1734, 1737, 1736, 1740, 1739, 1744],
            colour=[0x99B76104] * 6, paint=np.tile([153, 183, 97, 4], (6, 3)),
            patches={}, zones=sh.STRtree([]), chunk=[0] * 7,
        )
        self.a = np.array([-194000, 5472, 84152])
        self.b = np.array([-193200, 5464, 84000])
        self.receipt = BEDS["4d7c450bc290119b", 0]

    def read(self, ids=range(6)):
        return section(self.tape, ids, 6, self.a, self.b, self.receipt)

    def test_match_all_six_intersections_without_moving_the_top(self):
        heights = self.read(reversed(range(6)))
        self.assertEqual(len(heights), 7)
        self.assertEqual(heights[3], (Fraction(2678, 5003), Fraction(26919052, 5003)))
        peak, n, solution = shallows(heights, 2, 4, 4)
        self.assertLess(peak, Fraction(141, 100))
        self.assertEqual((n, solution), (3, [(0, 5392), (1, 5380), (2, 5372)]))
        patch = return_strip(self.a, self.b, heights, 4, 4)
        self.assertFalse((patch % 4).any())
        self.assertTrue(np.all((patch[:, :, 0] + 194000) * 152 + (patch[:, :, 2] - 84152) * 800 == 0))
        cells = sh.polygons(patch[:, :, :2])
        combined = sh.union_all(cells)
        self.assertEqual(combined.area, sh.area(cells).sum())
        self.assertTrue(combined.covers(sh.LineString([self.a[:2], self.b[:2]])))
        self.assertTrue(combined.covers(sh.LineString([(-194000 + 800 * x, z) for x, z in heights])))
        with self.assertRaisesRegex(Unbound, "budget"):
            shallows(heights, 2, 4, 1)

    def test_unpaired_intervals_changed_ownership_or_unknown_ink_are_refused(self):
        for indices in (range(5), range(1, 6), [0, 1, 3, 4, 5], [0, 1, 2, 2, 4, 5]):
            with self.assertRaises(Unbound):
                self.read(indices)
        self.tape.patches = {0: {5: []}}
        with self.assertRaises(Unbound):
            self.read()
        self.tape.patches = {}
        self.tape.paint[5, 8] += 1
        with self.assertRaisesRegex(Unbound, "resurvey"):
            self.read()

    def test_steep_turns_need_intermediate_stations(self):
        points = [(Fraction(i, 4), Fraction(y)) for i, y in enumerate([96, 92, 80, 92, 96])]
        with self.assertRaisesRegex(Unbound, "budget"):
            shallows(points, 1, 4, 8)
        peak, _, course = shallows(points, 4, 4, 4)
        self.assertEqual(peak, 0)
        self.assertIn((2, 80), course)


class LawnReturns(unittest.TestCase):
    def setUp(self):
        # The far side seen behind the stone at Dingying. In the middle,
        # the two grass chains change source chunks at different stations.
        self.spec = LAWNS[2]
        p = np.array([
            [[-384880, -4892, 782000], [-386000, -4696, 782000], [-386000, -5220, 784800]],
            [[-382000, -5292, 782000], [-384880, -4892, 782000], [-386000, -5220, 784800]],
            [[-386000, -4696, 782000], [-385000, -4872, 782000], [-385500, -4694, 781500]],
            [[-384000, -4866, 781000], [-385000, -4872, 782000], [-384000, -5046, 782000]],
            [[-384000, -5046, 782000], [-382000, -5292, 782000], [-383000, -4990, 781000]],
        ])
        parents = [1822, 1821, 1699, 1696, 429]
        folder = Path(self.enterContext(TemporaryDirectory()))
        self.t = SimpleNamespace(
            p=p, normal=np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
            parent=parents, order=parents, folder=folder,
            colour=[0x99B76104] * 5, paint=np.tile([153, 183, 97, 4], (5, 3)),
            patches={}, zones=sh.STRtree([]), reserved=set(), chunk=np.array([0, 0, 0, 0, 1]),
            rows=[
                [self.spec[0], 7, 0, 4271, 2093, 4],
                [self.spec[0], 13, 0, 9802, 442, 1],
            ],
            frames=[
                [2093, -219, -1, 403, 0.001, 2237, False],
                [442, -168, -3, 407, 0.001, 500, False],
            ],
            check=lambda points: points[:, 1],
        )
        raw = np.zeros(5, dtype=FACES)
        raw["p"] = p / SCALE
        raw.tofile(folder / "visible.bin")

    def test_exact_both_chains_and_no_duplicate_wall(self):
        t = self.t
        original = t.p.copy()
        page, k, donor, patch = lawn_panel(t, *self.spec)
        self.assertEqual((page, k, donor), self.spec[:3])
        world = patch * 2 + np.array(t.frames[0][1:4]) * SCALE
        self.assertTrue(np.all(world[:, :, 2] == 782000))
        n = np.cross(world[:, 1] - world[:, 0], world[:, 2] - world[:, 0])
        self.assertTrue(np.all(n[:, 2] < 0))
        expected = sh.Polygon([(-386000, -4696), (-385000, -4872), (-384000, -5046),
                               (-382000, -5292), (-384880, -4892)])
        triangles = sh.polygons(world[:, :, :2])
        self.assertTrue(sh.union_all(triangles).equals(expected))
        self.assertEqual(expected.area, sh.area(triangles).sum())
        np.testing.assert_array_equal(t.p, original)
        t.patches = {0: {123: patch.flatten()}}
        with self.assertRaisesRegex(Unbound, "existing upright"):
            lawn_panel(t, *self.spec)

    def test_yanshan_two_lobes_close_the_measured_intersection(self):
        t = self.t
        t.rows = [[YANSHAN[0], 3, 0, 1582, 1855, 2]]
        t.frames = [[1855, -95, 16, -552, 0.002, 1901, False]]
        t.chunk = np.zeros(2, dtype=int)
        t.parent = t.order = [346, 1305]
        t.p = np.array([
            [[-236000, 13984, -1122000], [-237000, 13880, -1122000], [-236500, 13948, -1121500]],
            [[-236980, 13876, -1122000], [-236220, 13984, -1122000], [-236200, 14000, -1123000]],
        ])
        t.normal = np.cross(t.p[:, 1] - t.p[:, 0], t.p[:, 2] - t.p[:, 0])
        raw = np.zeros(2, dtype=FACES)
        raw["p"] = t.p / SCALE
        raw.tofile(t.folder / "visible.bin")
        before = t.p.copy()
        page, chunk, source, patch = lawn_panel(t, *YANSHAN)
        self.assertEqual((page, chunk, source), YANSHAN[:3])
        world = patch * 4 + np.asarray(t.frames[0][1:4]) * SCALE
        np.testing.assert_array_equal(t.p, before)
        self.assertTrue((world[:, :, 2] == -1122000).all())
        n = np.cross(world[:, 1] - world[:, 0], world[:, 2] - world[:, 0])
        np.testing.assert_array_equal(np.sign(n[:, 2]), [-1, -1, 1, 1])
        panels = sh.polygons(world[:, :, :2])
        joined = sh.union_all(panels)
        self.assertEqual(joined.area, sh.area(panels).sum())
        for tri in before:
            edge = sh.LineString(tri[:2, :2]).intersection(sh.box(-236980, 0, -236220, 15000))
            self.assertTrue(joined.covers(edge))
        t.p[0, 0, 1] += 36  # The old 7.010 m course has a different opening.
        with self.assertRaisesRegex(Unbound, "resurvey"):
            lawn_panel(t, *YANSHAN)

    def test_teaching_slope_binds_both_chains_and_all_six_supports(self):
        t = self.t
        t.p = np.array([
            [[-391000, -4836, 786400], [-389750, -4880, 786000], [-390000, -4848, 786000]],
            [[-390200, -6248, 794800], [-386500, -5130, 786000], [-389750, -4880, 786000]],
            [[-386500, -5130, 786000], [-390200, -6248, 794800], [-386000, -5192, 786000]],
            [[-390000, -4848, 786000], [-388000, -5106, 786000], [-389000, -4778, 785000]],
            [[-388000, -5106, 786000], [-386000, -5192, 786000], [-387000, -5084, 785000]],
        ])
        t.parent = t.order = [1818, 1820, 1814, 1806, 1808]
        t.normal = np.cross(t.p[:, 1] - t.p[:, 0], t.p[:, 2] - t.p[:, 0])
        t.rows = [[SLOPE[0], 7, 0, 4271, 2093, 5]]
        t.chunk = np.zeros(5, dtype=int)
        raw = np.zeros(5, dtype=FACES)
        raw["p"] = t.p / SCALE
        raw.tofile(t.folder / "visible.bin")
        nodes = np.array([-4180, -4700, -5440, -5020, -5540, -5800])

        def check(points):
            if not points[:, 1].any():
                np.testing.assert_array_equal(points[:, 0], [-392000, -388000, -384000] * 2)
                np.testing.assert_array_equal(points[:, 2], [784000] * 3 + [788000] * 3)
                return nodes
            return np.interp(points[:, 0], [-390000, -388000, -386000], [-4860, -5120, -5490])

        t.check = check
        _, _, _, patch = lawn_panel(t, *SLOPE)
        self.assertEqual(len(patch), 3)
        world = patch * 2 + np.array(t.frames[0][1:4]) * SCALE
        self.assertTrue(np.all(world[:, :, 2] == 786000))
        self.assertEqual(set(map(tuple, world.reshape(-1, 3))), {
            tuple(v) for v in t.p.reshape(-1, 3) if v[2] == 786000
        })
        for i in range(6):
            nodes[i] += 20
            with self.assertRaisesRegex(Unbound, "slope"):
                lawn_panel(t, *SLOPE)
            nodes[i] -= 20
        with self.assertRaisesRegex(Unbound, "elevations"):
            list(lawn_profile([[(0, 6, 0, 0)], [(0, 6, 0, 40)]], 0, 6, 2))

    def test_changed_turf_or_conflicting_ownership_fails_closed(self):
        t = self.t
        t.patches = {1: {4: []}}
        with self.assertRaisesRegex(Unbound, "authority"):
            lawn_panel(t, *self.spec)
        t.patches = {}
        t.check = lambda p: p[:, 1] + 61
        with self.assertRaisesRegex(Unbound, "support"):
            lawn_panel(t, *self.spec)
        t.p[4, 1, 1] += 2
        with self.assertRaisesRegex(Unbound, "resurvey"):
            lawn_panel(t, *self.spec)

    def test_veterinary_lawn_shares_knots_on_both_sides_of_the_turn(self):
        t = self.t
        page = "3b1e156dbffcd536"
        t.parent = t.order = [459, 494, 534, 625, 627, 629, 1964, 1966, 1970]
        t.p = np.array([
            [[-2394000, 5560, -1178000], [-2394000, 5536, -1177000], [-2393500, 5612, -1177500]],
            [[-2394000, 5536, -1177000], [-2394000, 5508, -1176000], [-2393500, 5588, -1176500]],
            [[-2394000, 5508, -1176000], [-2394000, 5400, -1174000], [-2393000, 5584, -1175000]],
            [[-2396000, 5140, -1174000], [-2398000, 4828, -1174000], [-2397000, 4928, -1173000]],
            [[-2395000, 5268, -1174000], [-2396000, 5140, -1174000], [-2395500, 5176, -1173500]],
            [[-2394000, 5400, -1174000], [-2395000, 5268, -1174000], [-2394500, 5308, -1173500]],
            [[-2398000, 4912, -1175400], [-2394000, 5452, -1174940], [-2394000, 5560, -1178000]],
            [[-2398000, 4828, -1174000], [-2397440, 4916, -1174000], [-2398000, 4912, -1175400]],
            [[-2394000, 5400, -1174000], [-2394000, 5452, -1174940], [-2397440, 4916, -1174000]],
        ])
        t.normal = np.cross(t.p[:, 1] - t.p[:, 0], t.p[:, 2] - t.p[:, 0])
        t.rows = [[page, 16, 0, 2079, 2382, 9]]
        t.frames = [[2382, -1168, 10, -595, 0.002, 2432, False]]
        t.chunk = np.zeros(9, dtype=int)
        t.colour = [0x99B76104] * 9
        t.paint = np.tile([153, 183, 97, 4], (9, 3))
        raw = np.zeros(9, dtype=FACES)
        raw["p"] = t.p / SCALE
        raw.tofile(t.folder / "visible.bin")
        cuts = {f: q * 4 + np.array(t.frames[0][1:4]) * SCALE for _, _, f, q in corner_panels(t)}
        self.assertEqual({f: len(q) for f, q in cuts.items()}, {534: 2, 625: 2, 1964: 3, 1970: 3})
        result = np.vstack([cuts.get(f, [p]) for f, p in zip(t.parent, t.p, strict=True)])
        self.assertEqual(set(map(tuple, result.reshape(-1, 3))), set(map(tuple, t.p.reshape(-1, 3))))
        for axis, level in ((0, -2394000), (2, -1174000)):
            edges = [(tuple(a), tuple(b)) for tri in result for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True)
                     if a[axis] == b[axis] == level]
            self.assertEqual(len(edges), 8)
            self.assertEqual(sorted(edges), sorted((b, a) for a, b in edges))
        t.p[1, 1, 1] += 4
        with self.assertRaisesRegex(Unbound, "resurvey"):
            list(corner_panels(t))

    def test_crossing_courses_change_direction_without_a_long_skirt(self):
        # Taishan, z=473. Each side has its own native interior knot.
        chains = [
            [(2282000, 2285600, -18692, -18824), (2285600, 2286000, -18824, -18836)],
            [(2282000, 2284000, -18692, -18772), (2284000, 2286000, -18772, -18836)],
        ]
        rings = list(lawn_profile(chains, 2282000, 2286000, 4))
        self.assertEqual([positive for positive, _ in rings], [False, True])
        pieces = [sh.Polygon(ring) for _, ring in rings]
        common = pieces[0].intersection(pieces[1])
        self.assertEqual((common.area, common.length), (0, 4))
        wall = sh.union_all(pieces)
        for chain in chains:
            for x, y, a, b in chain:
                self.assertTrue(wall.covers(sh.LineString([(x, a), (y, b)])))
        chains[0][-1] = (2285600, 2286000, -18820, -18836)
        with self.assertRaisesRegex(Unbound, "unpaired"):
            list(lawn_profile(chains, 2282000, 2286000, 4))


if __name__ == "__main__":
    unittest.main()
