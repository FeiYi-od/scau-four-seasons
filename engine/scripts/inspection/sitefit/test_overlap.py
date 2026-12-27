# SPDX-License-Identifier: MIT
"""Analytic intersections and tiny final-world captures. No map assets required."""

import gzip
import json
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh
from overlap import scan
from overlap_delta import scan as delta
from overlap_faces import Tape
from overlap_ground import Ground
from overlap_lawn import AboveLawn, exposed, intrusion
from section import VISIBLE

GRASS, ASPHALT, PAVING, STRIPE = "99b76104", "797b7705", "b5ad9900", "e2dfa900"
BASE = ((0, 0), (0, 2), (2, 0))


def face(ink, y, xz=BASE):
    return ink, [(x, y(x, z) if callable(y) else y, z) for x, z in xz]


class OverlapTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def write(self, name, value):
        (self.root / name).write_text(json.dumps(value), encoding="utf-8")

    def fixture(self, *faces):
        n = len(faces)
        f = {"cols": 5, "rows": 5, "cell": 1, "x": -1, "z": -1}
        self.write(
            "capture.json",
            {
                "format": 1,
                "frame": f,
                "authoringWorld": "candidate",
                "geometry": "revision",
                "rect": [-1, -1, 3, 3],
            },
        )
        self.write("visible.json", [["one", 5, 0, 100, 4, 1], ["two", 8, 1, 500, n + 6, n - 1]])
        self.write(
            "fragment-frames.json",
            {
                "native": False,
                "geometry": "revision",
                "frames": [[4, 0, 0, 0, 0.001], [n + 6, 0, 0, 0, 0.001]],
            },
        )
        self.write("road-grade.json", {"cols": 5, "rows": 5, "divisions": 4, "patches": []})
        np.zeros(25, "<i2").tofile(self.root / "survey.i16")
        data = np.zeros(n, dtype=VISIBLE)
        for k, (colour, xyz) in enumerate(faces):
            data[k] = k + 2, list(bytes.fromhex(colour)), xyz
        data.tofile(self.root / "visible.bin")
        return self.root

    def lawn(self, height, *covers, weights=(100, 100, 100), water=None):
        root = self.fixture(face(GRASS, height), face("aeaa9964", 0), *covers)
        tape = Tape(root)
        colours = np.full((len(tape.v), 3), 0x99B76104, dtype=">u4")
        colours[1] = 0xAEAA9900 + np.array(weights)
        batch = [(np.array([0]), np.array([1]), np.array([sh.Polygon(BASE)]))]
        selected = intrusion(tape, batch, colours)
        if selected is None:
            return []
        soil, _, cells = selected
        mask = AboveLawn(cells, tape.equations[soil])
        mask.native(tape)
        return exposed(tape, selected, mask, sh.Polygon() if water is None else water, 0.0025)

    def test_mixed_cover_preserves_two_open_islands_even_after_snapping(self):
        cell = sh.box(0, 0, 1, 1)
        mask = AboveLawn(np.array([cell]), np.zeros((1, 3)))
        strip = sh.box(0.4, 0, 0.6, 1)
        sliver = sh.box(0.8, 0, 0.80000001, 1)
        edge = sh.LineString([(0.1, 0), (0.1, 1)])
        mask.cuts[0].extend([sh.GeometryCollection([strip, edge]), sliver])
        remaining = mask.exposed(0)
        self.assertAlmostEqual(remaining.area, 0.8)
        self.assertEqual(len(sh.get_parts(remaining)), 2)

    def test_turf_gate_uses_actual_apron_weights_and_layer_height(self):
        self.assertEqual(self.lawn(0.0039), [])
        self.assertEqual(self.lawn(0.02, weights=(102, 103, 103)), [])
        rows = self.lawn(0.02, face("51739028", 4), weights=(100, 103, 103))
        self.assertEqual([r["area"] for r in rows], [0.5])
        self.assertEqual(rows[0]["sources"][0]["face"], 2)
        self.assertEqual(rows[0]["sources"][1]["face"], 3)
        with self.assertRaisesRegex(ValueError, "Incomplete apron"):
            self.lawn(0.02, weights=(100, 103, 7))

    def test_turf_gate_excludes_actual_steps_and_water_but_keeps_uncovered_parts(self):
        self.assertEqual(self.lawn(0.10, face("51739028", 0.24)), [])
        self.assertEqual(self.lawn(0.10, water=sh.box(0, 0, 2, 2)), [])
        rows = self.lawn(0.10, face("51739028", 0.24, ((0, 0), (0, 1), (1, 0))))
        self.assertEqual([r["area"] for r in rows], [1.5])
        rows = self.lawn(0.10, face(GRASS, 0.12), face("51739028", 0.05))
        self.assertEqual([r["area"] for r in rows], [2.0])

    def test_turf_gate_clips_both_height_planes_at_their_slope(self):
        # x=1 is exactly 4 mm above the hard surface. A cover at
        # x=1.5 meets the upper grass plane at 0.5 mm clearance.
        rows = self.lawn(lambda x, z: 0.1 * x - 0.096, face("51739028", 0.0545))
        self.assertAlmostEqual(rows[0]["area"], 0.125, places=5)
        self.assertAlmostEqual(rows[0]["peak"], 0.104, places=6)

    def test_crossing_area_and_lineage(self):
        folder = self.fixture(face(GRASS, lambda x, z: x - 1), face(ASPHALT, 0))
        report = scan(folder)
        soil, near = report["sites"]
        self.assertEqual((soil["kind"], near["kind"]), ("soil-above", "soil-near"))
        self.assertEqual(soil["area"], 0.5)
        self.assertAlmostEqual(near["area"], 0.004008)
        self.assertEqual(soil["box"], [1, 0, 2, 1])
        self.assertEqual(soil["peak"], 1)
        self.assertAlmostEqual(soil["point"][0] - 1, soil["gap"])
        self.assertEqual(
            [(s["page"], s["fragment"], s["face"]) for s in soil["sources"]],
            [("one", 100, 2), ("two", 500, 3)],
        )
        here = scan(folder, [1.25, 0, 2, 2])
        self.assertAlmostEqual(here["sites"][0]["area"], 0.28125)
        self.assertEqual(here["world"], "candidate")
        self.assertEqual(scan(folder, [2, 2, 3, 3])["sites"], [])

    def test_two_cuts_with_no_original_vertex_in_band(self):
        d = scan(self.fixture(face(PAVING, lambda x, z: 0.1 * (x - 1)), face(ASPHALT, 0)))
        self.assertEqual(len(d["sites"]), 1)
        r = d["sites"][0]
        self.assertEqual(r["kind"], "paving-near")
        self.assertAlmostEqual(r["area"], 0.08)
        self.assertAlmostEqual(r["low"], -0.004)
        self.assertAlmostEqual(r["peak"], 0.004)
        self.assertTrue(r["edge"])

    def test_slate_is_a_surface_above_pier_caps_and_still_reports_intrusion(self):
        slate = "777c7c00"
        # Local section of the Poyang bridge. Height datum is the road.
        cap = face(PAVING, -0.43)
        skin = face(slate, 0)
        d = scan(self.fixture(face(GRASS, -0.076), cap, skin))
        self.assertEqual(d["sites"], [])
        self.assertEqual(d["summary"]["materials"]["slate"], 1)
        (leak,) = scan(self.fixture(face(GRASS, 0.1), cap, skin))["sites"]
        self.assertEqual(leak["sources"][1]["material"], "slate")
        self.assertAlmostEqual(leak["peak"], 0.1, places=5)
        # A bridge over a lower street still leaves that street testable.
        (lower,) = scan(self.fixture(face(GRASS, 0.1), face(ASPHALT, 0), face(slate, 3)))["sites"]
        self.assertEqual(lower["sources"][1]["material"], "road")

    def test_covered_lower_paving_and_overhead_structure(self):
        folder = self.fixture(face(GRASS, -0.02), face(PAVING, -0.10), face(ASPHALT, 0))
        self.assertEqual(scan(folder)["sites"], [])
        # The bridge above a conflicting lower road must not hide it.
        folder = self.fixture(face(GRASS, 0.03), face(ASPHALT, 0), face(PAVING, 4))
        (row,) = scan(folder)["sites"]
        self.assertEqual(row["area"], 2)
        self.assertEqual(row["sources"][1]["material"], "road")
        folder = self.fixture(face(GRASS, 0), face(PAVING, -4), face(ASPHALT, 4))
        report = scan(folder)
        self.assertEqual(report["sites"], [])
        self.assertEqual(report["summary"]["otherLevels"], 1)

    def test_partial_occlusion_does_not_discard_whole_face(self):
        d = scan(
            self.fixture(face(GRASS, -0.02), face(PAVING, -0.1), face(ASPHALT, 0, ((0, 0), (0, 1), (1, 0))))
        )
        (row,) = d["sites"]
        self.assertEqual(row["area"], 1.5)
        x, _, z = row["point"]
        self.assertGreater(x + z, 1)

    def test_duplicates_are_counted_once_and_kept_distinct(self):
        d = scan(self.fixture(face(ASPHALT, 0), face(GRASS, 0.1), face(ASPHALT, 0)))
        self.assertEqual([s["kind"] for s in d["sites"]], ["soil-above", "repeat"])
        self.assertEqual(d["sites"][0]["pairs"], 2)
        self.assertEqual(d["sites"][0]["area"], 2)

    def test_no_wall_underside_or_common_edge(self):
        d = scan(
            self.fixture(
                face(ASPHALT, 0),
                face(GRASS, 0.12, ((0, 2), (2, 2), (2, 0))),
                face(GRASS, 0.15, BASE[::-1]),
                face(PAVING, 0.2, ((0, 0), (0, 1), (0, 2))),
            )
        )
        self.assertEqual(d["sites"], [])
        self.assertEqual(d["summary"]["examined"], 2)

    def test_detached_stripe_and_supported_mark(self):
        d = scan(self.fixture(face(STRIPE, 1), face(ASPHALT, 0), face(STRIPE, 0.012)))
        self.assertEqual([s["kind"] for s in d["sites"]], ["stripe-above"])
        self.assertEqual(d["sites"][0]["peak"], 1)
        self.assertEqual(d["sites"][0]["sources"][0]["material"], "stripe")

    def test_empty_and_truncated_capture_are_distinct(self):
        root = self.fixture(face(GRASS, 0), face(ASPHALT, 0))
        (root / "visible.bin").write_bytes(b"")
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            scan(root)
        self.write("visible.json", [])
        self.write("fragment-frames.json", {"native": False, "geometry": "revision", "frames": []})
        report = scan(root)
        self.assertEqual(report["sites"], [])
        self.assertEqual(report["summary"]["pairs"], 0)

    def test_grade_subdivision_and_bad_capture(self):
        root = self.fixture(face(GRASS, 0), face(ASPHALT, 0))
        patch = [0] * 25
        patch[12] = 10
        self.write("road-grade.json", {"cols": 5, "rows": 5, "divisions": 4, "patches": [[6, *patch]]})
        ground = Ground(Tape(root))
        actual = ground.height(np.array([[0.5, 0.5], [0.5, 0.375], [0.375, 0.375]]))
        np.testing.assert_allclose(actual, [0.1, 0.05, 0])
        with self.assertRaises(ValueError):
            scan(root, [-2, 0, 1, 1])
        with self.assertRaises(ValueError):
            scan(root, minimum=float("nan"))
        (root / "ordinals.u32").touch()
        with self.assertRaisesRegex(ValueError, "final capture"):
            Tape(root)

    def replaced(self, earlier, current):
        from shutil import copytree

        # Both captures live inside TemporaryDirectory, including failures.
        old = self.root / "old"
        self.fixture(*earlier)
        copytree(self.root, old)
        return old, self.fixture(*current)

    def world(self, folder, label, *, water=(), weights=None):
        # Same capture stream, navigation and public signatures as the CLI,
        # with a single field and no private GLBs.
        def write(where, data):
            file = folder / where
            file.parent.mkdir(exist_ok=True, parents=True)
            file.write_text(json.dumps(data))

        nav = json.dumps({"boundary": [], "roads": []}).encode()
        blob = gzip.compress(len(nav).to_bytes(4, "little") + nav, mtime=0)
        (folder / "public/campus").mkdir(parents=True, exist_ok=True)
        (folder / "public/campus/navigation.bin.gz").write_bytes(blob)
        capture = json.loads((folder / "capture.json").read_text())
        capture["frame"].update(width=4, height=4)
        capture.update(authoringWorld=label, source="campus", contact="base", navigation=sha256(blob).hexdigest(),
                       projection={"fronts": sha256(b"").hexdigest()}, layers=[], step=1)
        write("capture.json", capture)
        keys = {k: {"sha256": capture[k]} for k in ("contact", "geometry", "navigation")}
        write("content/campus/atlas.json", dict(keys, source="campus", layers=[]))
        write("content/campus/hydrology.json", water)
        write("fixed.json", dict(source="campus", geometry="revision", contact="base", authoringWorld=label,
                                 layers=[], files=[], sites=[]))
        (folder / "fronts.bin").touch()
        data = np.fromfile(folder / "visible.bin", VISIBLE)
        corners = np.tile(data["ink"], (1, 3))
        if weights:
            corners[1, 3::4] = weights
        corners.tofile(folder / "corners.bin")
        return folder, folder / "fixed.json"

    def test_removed_step_reveals_old_overlap_without_moving_either_surface(self):
        layers = face(GRASS, 0.04), face(PAVING, 0)
        old, new = self.replaced((*layers, face("51739028", 0.3)), layers)
        left, right = self.world(old, "before"), self.world(new, "after")
        report = delta(old, new, lawn=left + right)
        self.assertEqual(report["sites"], [])  # no new raw overlap
        self.assertEqual(report["lawn"]["visible"], [0, 1])
        self.assertEqual(report["visibleLawn"]["before"]["sites"], [])
        self.assertEqual(report["visibleLawn"]["after"]["sites"], report["lawn"]["sites"])
        self.assertEqual(report["lawn"]["sites"][0]["area"], 2)
        self.assertFalse(delta(new, old, lawn=right + left)["lawn"]["sites"])
        self.assertFalse(delta(new, new, lawn=right + right)["lawn"]["sites"])

    def test_weights_reveal_only_the_new_portion_at_the_original_level(self):
        layers = face(GRASS, 0.02), face("aeaa9964", 0)
        old, new = self.replaced(layers, layers)
        left = self.world(old, "before", weights=(100, 103, 103))
        right = self.world(new, "after", weights=(100, 100, 100))
        report = delta(old, new, lawn=left + right)
        self.assertFalse(report["sites"])
        self.assertEqual(report["lawn"]["visible"], [1, 1])
        self.assertAlmostEqual(report["lawn"]["sites"][0]["area"], 1.5)
        self.assertFalse(delta(new, old, lawn=right + left)["lawn"]["sites"])

    def test_moved_water_same_count_and_area_but_different_xz(self):
        layers = face(GRASS, 0.04), face(PAVING, 0)
        old, new = self.replaced(layers, layers)
        left = self.world(old, "before", water=[{"p": [0.5, 0, 1], "water": {"size": [1, 2]}}])
        right = self.world(new, "after", water=[{"p": [1, 0, 0.5], "water": {"size": [2, 1]}}])
        report = delta(old, new, lawn=left + right)
        self.assertEqual(report["lawn"]["visible"], [1, 1])
        self.assertEqual(report["lawn"]["sites"][0]["box"], [0, 1, 1, 2])
        self.assertEqual(delta(new, old, lawn=right + left)["lawn"]["sites"][0]["box"], [1, 0, 2, 1])

    def test_visible_floor_and_gap_are_both_compared_pointwise(self):
        old, new = self.replaced(
            (face(GRASS, 0.02), face(ASPHALT, 0)),
            (face(GRASS, lambda x, z: 0.02 + 0.004 * x), face(ASPHALT, 0)),
        )
        left, right = self.world(old, "before"), self.world(new, "after")
        (cell,) = delta(old, new, lawn=left + right)["lawn"]["sites"]
        self.assertAlmostEqual(cell["area"], 0.5, places=5)
        self.fixture(face(GRASS, 0.52), face(ASPHALT, 0.5))
        right = self.world(new, "upstairs")
        (cell,) = delta(old, new, lawn=left + right)["lawn"]["sites"]
        self.assertEqual(cell["area"], 2)
        self.assertEqual(cell["point"][1], 0.5)

    def test_tiny_prior_exposure_is_subtracted_before_thresholding(self):
        old, new = self.replaced(
            (face(GRASS, 0.02, ((0, 0), (0, 0.06), (0.06, 0))), face(ASPHALT, 0)),
            (face(GRASS, 0.02, ((0, 0), (0, 0.09), (0.09, 0))), face(ASPHALT, 0)),
        )
        pair = self.world(old, "before") + self.world(new, "after")
        lawn = delta(old, new, lawn=pair)["lawn"]
        self.assertEqual(lawn["visible"], [0, 1])
        self.assertEqual(lawn["sites"], [])
        (site,) = delta(old, new, minimum=0, lawn=pair)["lawn"]["sites"]
        self.assertAlmostEqual(site["area"], 0.00225, places=7)

    def test_both_worlds_and_coverage_inputs_required_even_for_empty_delta(self):
        layers = face(GRASS, -0.2), face(PAVING, 0)
        old, new = self.replaced(layers, layers)
        left, right = self.world(old, "before"), self.world(new, "after")
        with self.assertRaisesRegex(ValueError, "OLD_ENGINE"):
            delta(old, new, lawn=right)
        for args in (left + left, right + right, right + left):
            with self.assertRaisesRegex(ValueError, "fixed model world"):
                delta(old, new, lawn=args)
        (old / "corners.bin").write_bytes(b"")
        with self.assertRaisesRegex(ValueError, "corners"):
            delta(old, new, lawn=left + right)

    def test_mismatched_apron_or_terrain_signature_on_either_side_is_rejected(self):
        layers = face(GRASS, 0.05), face(PAVING, 0)
        old, new = self.replaced(layers, layers)
        for target in (old, new):
            pair = self.world(old, "before") + self.world(new, "after")
            (target / "fronts.bin").write_bytes(b"stale")
            with self.assertRaisesRegex(ValueError, "apron sample"):
                delta(old, new, lawn=pair)
            (target / "fronts.bin").write_bytes(b"")
            atlas = target / "content/campus/atlas.json"
            atlas.write_text(json.dumps(dict(json.loads(atlas.read_bytes()), layers=["older"])))
            with self.assertRaisesRegex(ValueError, "Stale installed layers"):
                delta(old, new, lawn=pair)

    def test_navigation_changes_between_captures(self):
        def install(folder, name):
            road = [name, name, 4, "local", [[0, 0], [0, 2]]]
            nav = json.dumps({"boundary": [], "roads": [road]}).encode()
            data = gzip.compress(len(nav).to_bytes(4, "little") + nav, mtime=0)
            path = folder / "navigation.bin.gz"
            path.write_bytes(data)
            capture = folder / "capture.json"
            meta = json.loads(capture.read_bytes())
            meta.update(authoringWorld=name, navigation=sha256(data).hexdigest())
            capture.write_text(json.dumps(meta))
            return path

        road = face(ASPHALT, 0)
        old, new = self.replaced((road, face(GRASS, -0.2)), (road, face(GRASS, 0.1)))
        left, right = install(old, "old"), install(new, "new")
        result = delta(old, new, navigation=(left, right))
        self.assertEqual(
            result["baselineNavigation"], sha256(left.read_bytes()).hexdigest()
        )
        self.assertEqual(result["navigation"], sha256(right.read_bytes()).hexdigest())
        self.assertEqual(result["sites"][0]["way"]["id"], "new")
        for paths in ((right, left), (right, right), (left, left)):
            with (
                self.subTest(paths=paths),
                self.assertRaisesRegex(ValueError, "Navigation and captured"),
            ):
                delta(old, new, navigation=paths)
        meta = json.loads((new / "capture.json").read_bytes())
        del meta["navigation"]
        self.write("capture.json", meta)
        with self.assertRaisesRegex(ValueError, "Missing navigation digest"):
            delta(old, new, navigation=(left, right))

    def test_redivided_apron_and_small_old_cells_are_not_new(self):
        a, b, c = BASE
        d = (1, 1)
        road = face(ASPHALT, 0)
        grass = face(GRASS, 0.02)
        left = face(GRASS, 0.02, (a, b, d))
        right = face(GRASS, 0.02, (a, d, c))
        old, new = self.replaced((road, left, right), (road, grass))
        self.assertEqual(delta(old, new)["sites"], [])
        self.assertEqual(delta(new, old)["sites"], [])
        self.assertEqual(delta(new, new)["sites"], [])

    def test_growth_on_the_other_half_of_a_shrinking_bed(self):
        # A replacement covers less total area but the new triangle
        # reaches 50 cm farther east. The lobe outside the old area still matters.
        old, new = self.replaced(
            (face(ASPHALT, 0), face(GRASS, 0.05, ((0, 0), (0, 2), (1.5, 0)))),
            (face(ASPHALT, 0), face(GRASS, 0.01, ((1, 0), (1, 1), (2, 0)))),
        )
        (cell,) = delta(old, new)["sites"]
        self.assertEqual(cell["kind"], "soil-above")
        self.assertAlmostEqual(cell["area"], 1 / 3, places=5)
        self.assertAlmostEqual(cell["peak"], 0.01)

    def test_same_footprint_more_visible_at_one_end(self):
        old, new = self.replaced(
            (face(ASPHALT, 0), face(GRASS, 0.02)),
            (face(ASPHALT, 0), face(GRASS, lambda x, z: 0.020 + x * 0.004)),
        )
        (cell,) = delta(old, new)["sites"]
        self.assertAlmostEqual(cell["area"], 0.5, places=5)
        self.assertAlmostEqual(cell["peak"], 0.028)
        self.assertEqual(delta(new, old)["sites"], [])

    def test_touching_line_and_polygon_cut_keep_all_positive_islands(self):
        import shapely as sh
        from overlap_delta import Previous

        # A cut touches an edge of another triangle. GEOS can return a
        # polygon plus a line, which is not a valid polygon overlay input.
        line = sh.LineString([(1, 0), (1, 1)])
        pieces = sh.GeometryCollection([line, sh.box(0, 0, 0.2, 1), sh.box(0.8, 0, 1, 1)])
        polygons = np.array([pieces], dtype=object)
        floor = np.zeros((1, 3))
        prior = Previous(polygons, floor, floor)
        (remaining,) = prior.subtract(np.array([sh.box(0, 0, 1, 1)]), floor, floor, False)
        self.assertAlmostEqual(remaining.area, 0.6)

    def test_lower_deck_does_not_hide_new_upper_overlap(self):
        old, new = self.replaced(
            (face(ASPHALT, 0), face(GRASS, 0.02)), (face(ASPHALT, 0.5), face(GRASS, 0.52))
        )
        (cell,) = delta(old, new)["sites"]
        self.assertAlmostEqual(cell["area"], 2)
        self.assertAlmostEqual(cell["point"][1], 0.5)
        meta = json.loads((new / "capture.json").read_text())
        self.write("capture.json", dict(meta, step=1))
        with self.assertRaisesRegex(ValueError, "same survey"):
            delta(old, new)
        self.write("capture.json", dict(meta, geometry="other"))
        frames = json.loads((new / "fragment-frames.json").read_text())
        self.write("fragment-frames.json", dict(frames, geometry="other"))
        with self.assertRaisesRegex(ValueError, "WSP has changed"):
            delta(old, new)


if __name__ == "__main__":
    unittest.main()
