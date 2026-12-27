# SPDX-License-Identifier: GPL-3.0-only
"""Actual 0.5 mm / 1 mm boundary on the east walk of Qilin North 48."""

import tempfile
import unittest
from pathlib import Path

import numpy as np
import paving_profiles as profiles
import shapely as sh
from game_relief import FACES
from rim_geometry import SCALE, Unbound
from survey import read, write


class PavingProfiles(unittest.TestCase):
    def setUp(self):
        data = read(Path(__file__).with_suffix(".json"))
        self.scene = folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.frame = f = data["frame"]
        grid = np.asarray(data["grid"], dtype="<i2")
        grid.tofile(folder / "survey.i16")
        for file in ("gaps.u8", "water.u8"):
            (folder / file).write_bytes(bytes(4))
        write(folder / "capture.json", {"frame": f})
        write(
            folder / "road-grade.json",
            {"cols": f["cols"], "rows": f["rows"], "divisions": 4, "patches": data["patches"]},
        )
        rows, frames, ids, mesh, paints = [], [], [], [], []
        self.site = {
            "site": "qilin-48",
            "box": [1138, -469.09, 1141, -467.6],
            "sha256": data["sha256"],
            "blocks": [],
        }
        for row, frame, triangles in data["blocks"]:
            rows.append([*row, len(triangles)])
            frames.append(frame)
            for parent, ink, xyz in triangles:
                colour = list(ink.to_bytes(4, "big"))
                ids.append(parent)
                paints.append(colour * 3)
                mesh.append((parent, colour, np.reshape(xyz, (3, 3)) / SCALE))
            self.site["blocks"].append([*row[:2], [v[0] for v in triangles]])
        self.site["blocks"].sort()
        self.catalogue = folder / "sites.json"
        write(self.catalogue, [self.site])
        np.array(mesh, dtype=FACES).tofile(folder / "visible.bin")
        np.array(ids, dtype="<u4").tofile(folder / "ordinals.u32")
        np.array(paints, dtype="u1").tofile(folder / "corners.bin")
        write(folder / "visible.json", rows)
        write(
            folder / "fragment-frames.json",
            {
                "frames": frames,
                "pages": [[r[2], 0, 0, r[4], 1130, -19, -472, 1145, -14, -464, 0, r[0]] for r in rows],
            },
        )
        self.keys = profiles.addresses(self.catalogue)

    def compile(self):
        commands, report = [], {}
        profiles.assemble(self.scene, commands, [], report, self.catalogue)
        self.assertEqual(report["profiles"]["parents"], 4)
        self.assertEqual(report["profiles"]["blocks"], 2)
        for r in commands:
            self.assertEqual(profiles.stamp(r[:7]), r[7][0])
        return commands

    def test_profile_keeps_the_two_lods_in_contact(self):
        commands = self.compile()
        self.assertEqual(commands, self.compile())
        tape = profiles.inventory(self.scene, self.keys)
        self.assertEqual([r[5] for r in commands], [500, 1000])
        # A continuous point on the native support. Not a paving vertex.
        p = np.array([1139.176725, -468.64655]) * SCALE
        grade = tape.bed(p[None])[0]

        def clearance(t):
            n = np.cross(t[1] - t[0], t[2] - t[0])
            return (grade - t[0, 1] + (p - t[0, ::2]) @ n[::2] / n[1]) / 2

        i = self.keys.index(("f2ae2015d07781e6", 13, 615))
        self.assertGreater(clearance(tape.p[i]), 55)
        matches = []
        links = {}
        for page, k, _, _, _, unit, patches, _ in commands:
            for face, parent, _, vertices in patches:
                self.assertEqual(face, parent)
                key = page, k, parent
                pos = self.keys.index(key)
                origin = np.array(tape.frames[tape.chunk[pos]][1:4]) * SCALE
                faces = np.reshape(vertices, (-1, 3, 3)) * (unit // 500) + origin
                tops = faces[profiles.normal(faces[:, :, ::2]) > 0]
                polys = sh.polygons(tops[:, :, ::2])
                full = sh.Polygon(tape.p[pos, :, ::2])
                self.assertTrue(full.equals(sh.union_all(polys)))
                self.assertEqual(full.area, sh.area(polys).sum())
                for hit in tops[sh.contains_xy(polys, *p)]:
                    matches.append(clearance(hit))
                # Same XZ line, original endpoints disagree in height.
                line = sh.LineString([(2276000, -936000), (2283000, -936800)])
                points = {tuple(x) for f in tops for x in f if line.covers(sh.Point(x[::2]))}
                if len(points) > 1:
                    links[key] = points
        self.assertEqual(len(matches), 1)
        self.assertLess(abs(matches[0]), 8)
        self.assertEqual(len(links), 2)
        left, right = links.values()
        self.assertEqual(left, right)
        self.assertGreater(len(left), 2)

    def test_protected_bed(self):
        for file in ("gaps.u8", "water.u8"):
            with self.subTest(file=file):
                (self.scene / file).write_bytes(b"\xff" * 4)
                with self.assertRaisesRegex(Unbound, "cutout or water"):
                    self.compile()
                (self.scene / file).write_bytes(bytes(4))

    def test_source_or_paint_substitution(self):
        for name in ("visible.bin", "corners.bin", "ordinals.u32"):
            with self.subTest(name=name):
                path = self.scene / name
                old = path.read_bytes()
                data = bytearray(old)
                data[12 if name == "visible.bin" else 0] ^= 16
                path.write_bytes(data)
                with self.assertRaises(Unbound):
                    self.compile()
                path.write_bytes(old)

    def test_cannot_take_existing_seam(self):
        cmds = self.compile()
        with self.assertRaises(Unbound):
            profiles.merge([cmds[0][:7]], [cmds[0][:7]])

    def test_reserved_wall_is_used_only_for_whole_intervals(self):
        pts = np.array([[0, 0, 0], [7, 12, 21], [15, 14, 45], [17, 10, 51]])
        prior = {(7, 21): (3, 13), (15, 45): (3, 16)}
        skirt = profiles.exposed(pts, (0, 0), prior)
        self.assertTrue(skirt)
        self.assertTrue(all(max(p[0] for p in t) <= 7 or min(p[0] for p in t) >= 15 for t in skirt))
        pts[2, 1] = 18
        with self.assertRaisesRegex(Unbound, "crosses"):
            profiles.exposed(pts, (0, 0), prior)

    def test_return_uses_one_straight_lower_edge(self):
        # An interpolated floor at x=3 is not representable. Rounding it
        # would create a line of overlap above/under an existing wall.
        points = np.array([[0, 9, 0], [3, 18, 15], [7, 19, 35], [11, 14, 55]])
        tris = np.asarray(profiles.skirt(points, (2, 12)))
        self.assertTrue(np.all(profiles.normal(tris[:, :, ::2]) == 0))
        shape = sh.Polygon([(0, 2), (0, 9), (3, 18), (7, 19), (11, 14), (11, 12)])
        strips = sh.polygons(tris[:, :, :2])
        self.assertTrue(sh.union_all(strips).equals(shape))
        self.assertEqual(sh.area(strips).sum(), shape.area)

    def test_contributor_can_review_without_changing_the_register(self):
        import inspect_paving as tool

        old = self.catalogue.read_bytes()
        candidates = tool.discover(self.scene, [1139, -468.9, 1139.35, -468.6])
        self.assertEqual(
            {r["source"] for r in candidates}, {"f2ae2015d07781e6/13/615", "f2ae2015d07781e6/13/617"}
        )
        sources = ["f2ae2015d07781e6/13/617,615", "8a9b57d24825d497/46/8,0"]
        result = tool.propose(self.scene, "qilin-48", self.site["box"], sources, [self.site])
        self.assertTrue(result["unchanged"])
        self.assertEqual(result["previous"], self.site)
        got = next(r for r in result["samples"] if r["source"].endswith("/615"))
        self.assertGreater(got["belowBeforeMM"], 55)
        self.assertLess(got["belowAfterMM"], 10)
        with self.assertRaisesRegex(Unbound, "already claimed"):
            tool.propose(self.scene, "walk-2", self.site["box"], sources, [self.site])
        with self.assertRaisesRegex(Unbound, "repeated"):
            tool.parse(sources * 2)
        self.assertEqual(old, self.catalogue.read_bytes())
