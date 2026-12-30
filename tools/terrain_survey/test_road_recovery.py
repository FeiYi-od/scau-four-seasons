# SPDX-License-Identifier: GPL-3.0-only
import json
import unittest
from dataclasses import replace
from types import SimpleNamespace
from tempfile import TemporaryDirectory
from pathlib import Path

import numpy as np

from arena_road import ZONE
from road_recovery import ASPHALT, EDGE, STRIPE, TURF, Region, align_shared, client, records
from road_spline import RoadSpline


def example():
    # Two dry road nodes, one kerb node. The paint and grass have no
    # standing authority. One grass corner abuts the road at half a mm.
    faces = np.zeros(5, dtype=[("face", "u4"), ("ink", "u1", 4), ("p", "f8", (3, 3))])
    colors = (ASPHALT, STRIPE, EDGE, *TURF)
    for i, color in enumerate(colors):
        faces[i]["face"] = i
        faces[i]["ink"] = list(bytes.fromhex(color))
    faces["p"] = [
        [[0, -5, 0], [2, -5, 0], [1, -5, 1]],
        [[0, -5, 2], [1, -5, 2], [.5, -5, 2.1]],
        [[2, -5, 2], [3, -5, 2], [3, -5, 3]],
        [[0, -5.0005, 0], [0, -5, 1], [1, -5, .5]],
        [[0, -5.001, 0], [2, -5.1, 0], [1, -5, 1]],
    ]
    frame = {"x": -1600, "z": -1152, "cols": 1601, "rows": 993, "cell": 2}
    return SimpleNamespace(
        blocks=[("page", 2, 0, 32, 5, 5)], frames=[[5, 0, 0, 0, .0005, 5, False]],
        meta={"frame": frame, "rect": [-4, -4, 4, 4]}, index={("page", 2): 0},
        faces=faces, ids=np.arange(5), grid=np.full(1601*993, -500, dtype="<i2"),
        rows=lambda i: slice(0, 5), local=lambda i, ps: np.rint(ps*2000).astype(int),
    )


class RestoredRoad(unittest.TestCase):
    def setUp(self):
        self.site = example()
        self.zone = Region("tools/terrain_survey/test.py#fit", [(-1, -1), (3, -1), (3, 3), (-1, 3)])
        self.spline = RoadSpline(-6, -6, np.full((8, 8), 5130))

    def test_shared_half_millimetre_course_needs_an_identical_source_xyz(self):
        site = SimpleNamespace(index={("page", 5): 0, ("fine", 6): 1},
                               frames=[(5, 0, 0, 0, .001), (4, 0, 0, 0, .0005)])
        coarse = [0, -8619, 0, 1000, 0, 1000, 500, 0, 300]
        fine = [2*k for k in coarse]
        paint = list(bytes.fromhex(EDGE))
        rows = [["page", 5, 0, 2, coarse, list(coarse), paint],
                ["fine", 6, 2, 1, fine, list(fine), paint]]
        rows[0][5][1], rows[1][5][1] = -6853, -13705
        shared = [(0, -8.619, 0)]
        align_shared(site, rows, shared)
        self.assertEqual(rows[1][5][1], -13706)
        self.assertEqual(rows[1][5][2:], fine[2:])
        self.assertEqual(coarse[1], -8619)
        rows[1][5][1] = -13704
        with self.assertRaisesRegex(ValueError, "incompatible"):
            align_shared(site, rows, shared)
        rows[1][4][1] -= 1  # Same plan corner, different original elevation.
        with self.assertRaisesRegex(ValueError, "common road lattice"):
            align_shared(site, rows, shared)

    def test_arena_controls_and_datum(self):
        s = RoadSpline.restore(json.loads(ZONE.file.read_bytes()))
        heights, weights = s.sample([[-41, 601.2], [-40.488, 602.47], [60, 601]])
        np.testing.assert_allclose(heights[:2], [-1.37755156, -1.36939156], atol=1e-7)
        np.testing.assert_allclose(weights, [1, 1, 0])
        self.assertTrue(np.isnan(heights[2]))

    def test_real_mask_at_one_approved_outer_knot(self):
        point = (1.9, 1.7)
        self.spline.mask[2, 2] = 249
        self.spline.knots[2, 2] -= 20
        rect = (-1, -1, 3, 3)
        rough = RoadSpline.restore(self.spline.window(rect))
        self.assertLess(rough.sample(point)[1], 1-1e-9)
        data = self.spline.window(rect, [point])
        restored = RoadSpline.restore(data)
        np.testing.assert_allclose(restored.sample(point), self.spline.sample(point), atol=1e-14)
        self.assertLess(restored.sample(point)[1], 1)
        with self.assertRaisesRegex(ValueError, "coverage"):
            self.spline.window(rect, [(0, 0)])

    def test_paint_is_not_a_floor_and_only_original_turf_corners_follow(self):
        faces, rows = records(self.site, self.zone, self.spline)
        k = 576*1601 + 800
        self.assertEqual(rows, [[k, -500, -100], [k+1, -500, -100]])
        self.assertEqual(faces[1][5][1::3], [-1976]*3)
        joined = replace(self.zone, joins=TURF, supports=(ASPHALT, EDGE))
        edits, nodes = records(self.site, joined, self.spline)
        self.assertEqual(edits[3][5][1::3], [-2000, -10000, -10000])
        self.assertEqual(edits[4][5][1::3], [-10002, -10200, -2000])
        self.assertEqual(nodes, rows + [[k+1602, -500, -100]])
        self.assertEqual(client(joined, edits, nodes)[1], [[k, 2], [k+1602, 1]])
        with self.assertRaisesRegex(ValueError, "footprint"):
            records(self.site, replace(joined, supports=(STRIPE,)), self.spline)

    def test_uneven_turf_needs_both_original_levels_at_the_same_plan_point(self):
        joined = replace(self.zone, joins=TURF, links=((0, 0, -5.001, -5),))
        edits, nodes = records(self.site, joined, self.spline)
        self.assertEqual(nodes, records(self.site, self.zone, self.spline)[1])
        self.assertEqual(edits[-1][5][1], -2000)
        self.assertEqual(edits[-1][5][4], -10200)
        for link in [(0, 0, -5.001, -5.1), (0, 0, -5.002, -5), (0, .1, -5.001, -5)]:
            with self.assertRaisesRegex(ValueError, "link"):
                records(self.site, replace(joined, links=(link,)), self.spline)

    def test_seat_must_follow_a_new_dry_support_without_creating_one(self):
        with TemporaryDirectory() as directory:
            self.site.capture = Path(directory)
            (self.site.capture / "road-grade.json").write_text(json.dumps({
                "divisions": 4, "rows": 993, "cols": 1601, "patches": [],
            }))
            anchor = ((0, -5.001, 0), TURF)
            edits, nodes = records(self.site, replace(self.zone, seats=(anchor,)), self.spline)
            self.assertEqual(nodes, records(self.site, self.zone, self.spline)[1])
            self.assertEqual(edits[-1][3], 4)
            self.assertEqual(edits[-1][5][1], -2000)
            for point, paint, problem in [
                ((0, -5.001, 0), (STRIPE,), "invalid road seat"),
                ((0, -5.002, 0), TURF, "missing original road seat"),
                ((3, -5, 3), (EDGE,), "without recovered support"),
                ((0, -5, 0), (ASPHALT,), "incompatible road seat"),
            ]:
                with self.assertRaisesRegex(ValueError, problem):
                    records(self.site, replace(self.zone, seats=((point, paint),)), self.spline)

    def test_moved_kerb_is_bound_to_both_original_levels(self):
        site = self.site
        site.faces["p"][3] = [[2, -5.006, 2], [3, -5, 2], [3, -1, 1]]
        zone = replace(self.zone, joins=TURF, supports=(ASPHALT, EDGE),
                       links=((2, 2, -5.006, -5),))
        edits, _ = records(site, zone, self.spline)
        self.assertEqual(edits[3][5][1::3], [-2000]*3)
        with self.assertRaisesRegex(ValueError, "unbound turf"):
            records(site, replace(zone, links=((2, 2, -5.0055, -5),)), self.spline)

    def test_fixed_kerb_needs_the_shared_edge_and_its_own_raised_support(self):
        with TemporaryDirectory() as tmp:
            site = self.site
            site.capture = Path(tmp)
            (site.capture / "road-grade.json").write_text(json.dumps(dict(
                divisions=4, rows=993, cols=1601, patches=[])))
            site.faces["p"][2, :, 1] = -1  # existing stone, not itself depressed
            site.faces["p"][3] = [[2, -1.073, 2], [3, -1, 2], [3, -1, 1]]
            zone = replace(self.zone, joins=TURF, supports=(ASPHALT, EDGE),
                           links=((2, 2, -1.073, -1),))
            edits, nodes = records(site, zone, self.spline)
            self.assertEqual([e[3] for e in edits], [0, 1, 3, 4])
            self.assertEqual(edits[2][5][1::3], [-2000]*3)
            self.assertEqual(nodes[-1], [577*1601 + 801, -500, -100])
            # A point contact, a stale donor or support already at grade
            # must not pull grass across an unrelated parcel.
            site.faces["p"][3, 1, 0] += .0005
            with self.assertRaisesRegex(ValueError, "unbound turf"):
                records(site, zone, self.spline)
            site.faces["p"][3, 1, 0] = 3
            with self.assertRaisesRegex(ValueError, "unbound road"):
                records(site, replace(zone, links=((2, 2, -1.073, -1.0005),)), self.spline)
            site.ids[2] = 6
            with self.assertRaisesRegex(ValueError, "derived road edge"):
                records(site, zone, self.spline)
            site.ids[2] = 2
            site.grid[nodes[-1][0]] = -100
            with self.assertRaisesRegex(ValueError, "unrelated road support"):
                records(site, zone, self.spline)

    def test_no_unreviewed_source_or_derived_face(self):
        self.site.ids[0] = 7
        with self.assertRaisesRegex(ValueError, "original road face"):
            records(self.site, self.zone, self.spline)
        self.site.ids[0] = 0
        self.site.ids[3] = 6
        with self.assertRaisesRegex(ValueError, "road join"):
            records(self.site, replace(self.zone, joins=TURF), self.spline)
        with self.assertRaisesRegex(ValueError, "unbound pavement"):
            records(self.site, replace(self.zone, partial=((7, 7),)), self.spline)


if __name__ == "__main__":
    unittest.main()
