# SPDX-License-Identifier: GPL-3.0-only
"""Replay the 193 affected and neighbouring WSP faces on their public grid."""

import tempfile
import unittest
from pathlib import Path

import agronomy_bed
import numpy as np
import shapely as sh
from agronomy_walk import (
    BANKS,
    BOUNDS,
    CHUNK,
    FRAME,
    PAGE,
    PROFILES,
    STAR,
    panels,
    source,
)
from game_relief import FACES
from ground_rims import Tape, inspect_scene
from rim_geometry import Unbound
from survey import read, write


def capture(root):
    sample = read(Path(__file__).with_suffix(".json"))
    triangles = np.array(sample["faces"])
    values = np.zeros(len(triangles), dtype=FACES)
    values["face"] = triangles[:, 0]
    values["p"] = triangles[:, 1:].reshape(-1, 3, 3) * 0.001 + FRAME[1:4]
    material = {
        5: [102, 103, 100],
        293: [101, 102, 100],
        297: [100, 100, 101],
        298: [0, 0, 0],
        315: [100, 100, 101],
        307: [0, 0, 0],
        308: [100, 103, 102],
        3873: [0, 0, 0],
        3874: [100, 100, 102],
        3876: [100, 100, 102],
    }
    corners = np.tile([153, 183, 97, 4], (len(values), 3, 1)).astype("u1")
    for face, lanes in material.items():
        i = triangles[:, 0].searchsorted(face)
        corners[i, :, :3] = [174, 170, 153]
        corners[i, :, 3] = lanes
    stair = np.zeros(1, dtype=FACES)
    stair["face"] = 147
    stair["p"] = [
        [51.424, -1.152, -370.984],
        [51.4, -1.12, -372],
        [50.357, -0.804, -370.957],
    ]
    values = np.r_[values, stair]
    corners = np.append(
        corners, np.tile([174, 170, 153, 0], (1, 3, 1)).astype("u1"), axis=0
    )
    values["ink"] = corners[:, 0]
    values.tofile(root / "visible.bin")
    values["face"].tofile(root / "ordinals.u32")
    corners.tofile(root / "corners.bin")
    write(
        root / "visible.json",
        [
            [PAGE, CHUNK, 0, 2980, 3888, len(triangles)],
            ["3fad3aca5da294bd", 20, 1, 1014, 157, 1],
        ],
    )
    write(
        root / "fragment-frames.json",
        {"frames": [[*FRAME, 3994, False], [157, 57, -3, -376, 0.0005, 165, False]]},
    )
    write(
        root / "capture.json",
        {"frame": {"x": 46, "z": -382, "cell": 2, "cols": 8, "rows": 21}},
    )
    write(
        root / "road-grade.json",
        {"cols": 8, "rows": 21, "patches": sample["patches"], "divisions": 4},
    )
    np.array(sample["coarse"], dtype="<i2").tofile(root / "survey.i16")
    for name in ["water.u8", "gaps.u8"]:
        (root / name).write_bytes(bytes(21))
    return Tape(root, *inspect_scene(root, [sh.box(*(np.array(BOUNDS) * 2000))]))


class AgronomyWalk(unittest.TestCase):
    def test_source_hole_is_gone_and_step_foot_keeps_its_bed(self):
        t = capture(Path(self.enterContext(tempfile.TemporaryDirectory())))
        original = source(t)
        bed = t.grade.grid.copy()
        cuts = panels(t)
        for args in cuts:
            t.bind(*args)
        (row,) = t.commands()
        self.assertEqual(row[:6], [PAGE, CHUNK, 2980, 3888, 3994, 1000])
        self.assertEqual(
            [
                r[0]
                for r in row[6]
                if (307 <= r[0] < 3526 and r[0] not in agronomy_bed.TURF)
                or r[0] in (3541, 3873, 3874)
            ],
            sorted([307, 308, 1961, *STAR, 3541, 3873, 3874]),
        )
        np.testing.assert_array_equal(t.grade.grid, bed)
        point = sh.Point(52.328590927, -353.00106981)
        self.assertFalse(
            sh.contains(
                sh.polygons(np.array(list(original.values()))[:, :, ::2]), point
            ).any()
        )
        new = {k: xyz / 1000 + FRAME[1:4] for _, _, k, xyz in cuts}
        self.assertEqual(sh.contains(sh.polygons(new[3541][:, :, ::2]), point).sum(), 1)
        tip = new[1961][0, 1]
        np.testing.assert_allclose(tip, [52.33, -1.621, -352.992], atol=0.000001)
        for k in [308, 3541]:
            self.assertTrue((np.linalg.norm(new[k] - tip, axis=2) < 1.0e-7).any())
        self.assertGreater(original[3873][2, 1] - t.grade(original[3873])[2], 0.38)
        self.assertEqual((new[3873][:, :, 1].round(3) == -1.955).any(), True)
        with self.assertRaises(Unbound):
            t.bind(*cuts[0])

    def test_both_stair_banks_close_in_profile_without_moving_the_surface(self):
        t = capture(Path(self.enterContext(tempfile.TemporaryDirectory())))
        original = t.p.copy()
        cuts = panels(t)[:12]
        self.assertEqual([k for _, _, k, _ in cuts], [k for k, _ in BANKS])
        self.assertEqual(sum(len(v) for _, _, _, v in cuts), 18)
        area = 0
        for (low, high), (_, _, _, sides) in zip(BANKS, cuts, strict=True):
            a, b = [t.p[t.order == k][0] // 2 for k in (low, high)]
            i, j = np.nonzero(np.all(a[:, None, ::2] == b[None, :, ::2], axis=2))
            start, end = a[i]
            verts = sides + np.array(FRAME[1:4]) * 1000
            normal = np.cross(verts[:, 1] - verts[:, 0], verts[:, 2] - verts[:, 0])
            self.assertFalse(normal[:, 1].any())
            self.assertTrue((normal @ (a.mean(0) - start) > 0).all())
            self.assertEqual(
                set(map(tuple, verts.reshape(-1, 3))),
                set(map(tuple, np.vstack([a[i], b[j]]))),
            )
            # Project to the vertical section. The two halves must cover
            # the old aperture exactly once along its entire length.
            delta = end[::2] - start[::2]

            def profile(points, start=start, delta=delta):
                return np.stack(
                    [
                        (points[..., ::2] - start[::2]) @ delta / np.linalg.norm(delta),
                        points[..., 1],
                    ],
                    -1,
                )

            goal = sh.Polygon(profile(np.vstack([a[i], b[j[::-1]]])))
            pieces = sh.polygons(profile(verts))
            self.assertAlmostEqual(sh.area(pieces).sum(), goal.area)
            self.assertAlmostEqual(
                sh.union_all(pieces).symmetric_difference(goal).area, 0
            )
            area += goal.area / 1e6
        self.assertAlmostEqual(area, 11.55870005)
        np.testing.assert_array_equal(t.p, original)

    def test_grid_joins_cover_each_sloping_profile_once(self):
        t = capture(Path(self.enterContext(tempfile.TemporaryDirectory())))
        raw = dict(zip(t.order, t.p // 2, strict=True))
        sides = {k: v + np.array(FRAME[1:4]) * 1000 for _, _, k, v in panels(t)}
        for fixed, low, high in PROFILES:
            axis = 2 - fixed
            vertices = np.vstack([sides[k] for k in low if k in sides])
            seam = vertices[0, 0, fixed]
            self.assertTrue(np.all(vertices[:, :, fixed] == seam))
            a, b = [
                np.unique(
                    [p[[axis, 1]] for k in keys for p in raw[k] if p[fixed] == seam],
                    axis=0,
                )
                for keys in (low, high)
            ]
            knots = np.unique(np.r_[a[:, 0], b[:, 0]])
            knots = knots[(knots >= a[0, 0]) & (knots <= a[-1, 0])]
            lower, upper = [np.c_[knots, np.interp(knots, *v.T)] for v in (a, b)]
            aperture = sh.Polygon(np.vstack([lower, upper[::-1]]))
            strips = sh.polygons(vertices[:, :, [axis, 1]])
            surface = sh.union_all(strips)
            self.assertAlmostEqual(surface.area, sh.area(strips).sum())
            self.assertAlmostEqual(aperture.difference(surface).area, 0)
            # Rounding outwards at three hanging ends may extend a
            # section by less than a single native millimetre.
            self.assertTrue(aperture.buffer(1).covers(surface))
            self.assertEqual(surface.bounds[::2], aperture.bounds[::2])

    def test_north_ledge_keeps_its_old_chord_and_covers_the_high_lawn(self):
        t = capture(Path(self.enterContext(tempfile.TemporaryDirectory())))
        original = t.p[t.order == 297][0] / 2000
        cuts = {k: v for _, _, k, v in panels(t)}
        result = cuts[297] / 1000 + FRAME[1:4]
        corner = cuts[293][0] + np.array(FRAME[1:4]) * 1000
        np.testing.assert_array_equal(corner[:2], t.p[t.order == 293][0, :2] // 2)
        np.testing.assert_array_equal(corner[2], t.p[t.order == 234][0, 0] // 2)
        self.assertEqual(len(result), 41)
        top, side = result[:27], result[27:]
        self.assertAlmostEqual(
            sh.area(sh.polygons(top[:, :, ::2])).sum(),
            sh.Polygon(original[:, ::2]).area,
        )
        self.assertTrue(
            np.all(np.abs(44 * (side[:, :, 0] - 51.3) - (side[:, :, 2] + 376.4)) < 1e-8)
        )
        self.assertTrue(
            np.all(
                sh.distance(
                    sh.points(side[:, :, ::2]), sh.LineString(original[1:, ::2])
                )
                < 1e-8
            )
        )
        from street_clearance import constraints

        soil = t.p[t.order == 874] / 2000
        self.assertLess(constraints(soil, original[None])[1].min(), -0.09)
        self.assertGreater(constraints(soil, top)[1].min(), 0.015)

    def test_north_stair_recesses_only_grass_and_preserves_each_boundary(self):
        from street_clearance import constraints

        t = capture(Path(self.enterContext(tempfile.TemporaryDirectory())))
        before = t.p.copy()
        v = source(t, (298, 315, *agronomy_bed.TURF), agronomy_bed.SOURCE)
        plates = np.array([v[298], v[315], agronomy_bed.landing(t)])
        cuts = {k: w / 1000 + FRAME[1:4] for _, _, k, w in panels(t)}
        self.assertTrue({147, 298, 315}.isdisjoint(cuts))
        old = np.array([v[k] for k in agronomy_bed.TURF])
        new = np.vstack([cuts[k] for k in agronomy_bed.TURF])
        for k in agronomy_bed.TURF:
            face = sh.Polygon(v[k][:, ::2])
            current = sh.polygons(cuts[k][:, :, ::2])
            self.assertAlmostEqual(sh.area(current).sum(), face.area)
            self.assertAlmostEqual(
                sh.union_all(current).symmetric_difference(face).area, 0
            )
        for p in old.reshape(-1, 3):
            same = np.all(
                np.isclose(new[:, :, ::2], p[::2], rtol=0, atol=1e-8), axis=-1
            )
            ys = np.unique(new[same, 1])
            self.assertEqual(len(ys), 1)
            if p[0] >= 51.5 or p[0] < 50:
                self.assertAlmostEqual(ys[0], p[1])
        line = np.isclose(new[:, :, 0], 51.43, rtol=0, atol=1e-8)
        stations = np.unique(new[line, 2])
        self.assertEqual(len(stations), 9)
        for station in stations:
            knot = line & (new[:, :, 2] == station)
            self.assertGreater(knot.sum(), 1)
            self.assertEqual(len(np.unique(new[knot, 1])), 1)
        for k, plate in [(1038, 2), (1036, 2), (764, 0), (761, 0), (780, 1)]:
            self.assertGreater(
                constraints(plates[plate : plate + 1], v[k][None])[1].max(), 0.014
            )
        target = new[new[:, :, 0].min(1) >= 50]
        self.assertLessEqual(constraints(plates, target)[1].max(), -0.004 + 1e-8)
        np.testing.assert_array_equal(before, t.p)

    def test_do_not_fit_different_ground_cover_or_blend(self):
        for changed in [
            "frame",
            "source",
            "bed",
            "weight",
            "parent",
            "water",
            "reservation",
            "lip",
            "donor",
            "grid",
            "north",
            "landing",
            "landing ink",
            "grass height",
            "stair frame",
            "landing blend",
        ]:
            with self.subTest(changed=changed), tempfile.TemporaryDirectory() as tmp:
                t = capture(Path(tmp))
                i = int(np.flatnonzero(t.order == 308)[0])
                if changed == "frame":
                    t.frames[0][4] = 0.002
                elif changed == "source":
                    t.p[i, 1, 2] += 2
                elif changed == "bed":
                    t.grade.grid[:] += 15
                elif changed == "weight":
                    t.paint[i, 7] -= 1
                elif changed == "parent":
                    t.parent[i] += 1
                elif changed == "water":
                    t.wet[:] = True
                elif changed == "lip":
                    t.p[t.order == 3531, 0, 1] += 2
                elif changed == "donor":
                    t.paint[t.order == 38, 3] += 1
                elif changed == "grid":
                    t.p[t.order == 1818, 0, 1] += 2
                elif changed == "north":
                    t.paint[t.order == 297, 11] -= 1
                elif changed == "landing":
                    t.p[t.order == 147, 0, 1] -= 1
                elif changed == "landing ink":
                    t.paint[t.order == 147, 7] += 1
                elif changed == "grass height":
                    t.p[t.order == 1036, 0, 1] += 2
                elif changed == "stair frame":
                    t.frames[1][4] = 0.001
                elif changed == "landing blend":
                    t.paint[t.order == 315, 11] -= 1
                else:
                    t.reserved.add(PAGE)
                with self.assertRaises(Unbound):
                    panels(t)
                self.assertFalse(t.commands())
