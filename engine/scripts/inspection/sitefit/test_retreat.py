# SPDX-License-Identifier: MIT
"""Run from engine/: python3 -B -m unittest discover -s scripts/inspection/sitefit -p test_retreat.py"""
import gzip
import json
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh

from fixed import write
from retreat import Cover, Tape, context, on_grade, scan, triangles_under, visibility
from section import VISIBLE, read


class CourseCapture(unittest.TestCase):
    """Original WSP edce2b4170fa0420/8, the east tip of the Xiyuan court."""
    page = "edce2b4170fa0420"
    original = [
        [[-1166.3995, -3.292, -407.8], [-1166.3275, -3.292, -407.8135], [-1166.3995, -3.2935, -407.812]],
        [[-1166.3995, -3.292, -407.8], [-1166.3995, -3.2935, -407.812], [-1166.4115, -3.2925, -407.8105]],
        [[-1166.2, -2.965, -407.4], [-1166.3275, -2.965, -407.8135], [-1166.3995, -2.965, -407.8]],
    ]

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        d = self.d = Path(folder.name)
        (d / "content/campus").mkdir(parents=True)
        (d / "public/campus").mkdir(parents=True)

        def packet(name, data):
            body = json.dumps(data).encode()
            raw = gzip.compress(len(body).to_bytes(4, "little") + body)
            (d / "public" / name).write_bytes(raw)
            return {"path": name, "sha256": sha256(raw).hexdigest(), "bytes": len(raw)}

        nav = packet("campus/navigation.bin.gz", {"boundary": [], "roads": []})
        layer = packet("campus/relief.bin.gz", {"name": "relief", "relief": {}})
        meta = {
            "format": 1, "authoringWorld": "map", "geometry": "wsp",
            "contact": "collider", "navigation": nav["sha256"], "source": "source",
            "rect": [-1168, -410, -1164, -406], "layers": [layer],
            "frame": {"cols": 3, "rows": 3, "cell": 2, "width": 4, "height": 4, "x": -1168, "z": -410},
            "projection": {"fronts": sha256(b"").hexdigest()},
        }
        write(d / "capture.json", meta)
        write(d / "content/campus/atlas.json", {
            "layers": [layer], **{k: {"sha256": meta[k]} for k in ("geometry", "contact", "navigation")},
        })
        write(d / "survey.json", {
            "source": "source", "geometry": "wsp", "contact": "collider",
            "layers": [layer["path"]], "sites": [], "files": [],
        })
        self.masks = {
            "profile": 2, "world": "map", "geometry": "wsp", "relief": layer["sha256"],
            "records": [], "transferred": [],
        }
        write(d / "masks.json", self.masks)
        np.full(9, -300, "<i2").tofile(d / "survey.i16")
        write(d / "road-grade.json", {"cols": 3, "rows": 3, "divisions": 4, "patches": []})
        (d / "fronts.bin").write_bytes(b"")
        write(d / "visible.json", [[self.page, 8, 2, 11978, 3, 3]])
        write(d / "fragment-frames.json", {
            "geometry": "wsp", "native": False, "frames": [[3, -1166, -3, -408, .0005, 3, False]],
        })
        a = np.zeros(3, dtype=VISIBLE)
        a["face"] = [0, 1, 2]
        a["ink"] = [[153, 183, 97, 4], [153, 183, 97, 4], [181, 173, 153, 0]]
        a["p"] = self.original
        a.tofile(d / "visible.bin")
        np.arange(3, dtype="<u4").tofile(d / "ordinals.u32")

    def test_quay_is_a_signed_top_not_a_wider_grade_band(self):
        # c95f715d588fafc1/15/1, translated into this small capture. Its
        # stone is ~1 m above the bed, outside the terrestrial grade band.
        top = np.array([[-591.4, -2.019, -398.2], [-591.1, -1.9625, -394.5],
                        [-590.9, -2.05, -395.8]]) + [-576, 0, -11.7]
        cm = np.rint(top * 100).astype(int)
        page = "surface.quay.-37.-13"
        header = {"schema": 1, "name": "quay", "geometry": "wsp", "contact": "collider",
                  "supports": ["quay"], "pages": [[-37, -13, "quay", 1, -1168, -410, -1166, -406]]}
        head = json.dumps(header).encode()
        raw = (cm - [-37 * 3200, 0, -13 * 3200]).astype("<i2").tobytes()
        blob = gzip.compress(len(head).to_bytes(4, "little") + head + raw)
        ref = {"path": "campus/quay.bin.gz", "sha256": sha256(blob).hexdigest(), "bytes": len(blob)}
        asset = self.d / "public" / ref["path"]
        asset.write_bytes(blob)
        for name in ("capture.json", "content/campus/atlas.json", "survey.json"):
            doc = read(self.d / name)
            doc["layers"].insert(0, ref["path"] if name == "survey.json" else ref)
            if name == "capture.json":
                doc["frame"]["stride"] = 32
            write(self.d / name, doc)
        view = np.fromfile(self.d / "visible.bin", dtype=VISIBLE)
        view["ink"][:2] = [179, 171, 146, 0]
        view["p"] = [top, top + [0, 1, 0], top]
        view.tofile(self.d / "visible.bin")
        write(self.d / "active.json", [[page, 1, "quay", True]])
        (cm / 100).astype("<f4").tofile(self.d / "active.bin")
        # Only the supported stone, never the same footprint on another
        # floor nor an overlapping slab with another finish.
        self.assertEqual(scan(self.d, self.d)[0], [[self.page, 8, 0, 0]])
        self.masks["transferred"] = [[self.page, 8, 0]]
        write(self.d / "masks.json", self.masks)
        self.assertEqual(scan(self.d, self.d)[0], [])
        self.masks["transferred"] = []
        write(self.d / "masks.json", self.masks)
        cm[1, 1] += 1
        (cm / 100).astype("<f4").tofile(self.d / "active.bin")
        self.assertEqual(scan(self.d, self.d)[0], [])
        asset.write_bytes(blob + b"x")
        with self.assertRaisesRegex(ValueError, "Stale quay"):
            scan(self.d, self.d)

    def test_migration_preserves_the_paver_and_both_slivers(self):
        before, report = scan(self.d, self.d)
        self.assertEqual(before, [[self.page, 8, i, i] for i in range(3)])
        self.assertEqual(report["L2"]["step"], {"0.0005": 3})
        self.assertAlmostEqual(report["L2"]["area"], .016250625, places=6)
        self.masks["transferred"] = [r[:3] for r in before]
        write(self.d / "masks.json", self.masks)
        self.assertEqual(scan(self.d, self.d)[0], [])

    def test_child_ordinal_and_source_are_not_interchangeable(self):
        np.array([0, 1, 4], "<u4").tofile(self.d / "ordinals.u32")
        self.masks["records"] = [[self.page, 8, 2, 5, 0, 0, [0], [0, 4], 1]]
        write(self.d / "masks.json", self.masks)
        self.assertEqual(scan(self.d, self.d)[0], [[self.page, 8, 4, 2]])
        self.masks["transferred"] = [[self.page, 8, 2]]
        write(self.d / "masks.json", self.masks)
        with self.assertRaisesRegex(ValueError, "transferred"):
            scan(self.d, self.d)

    def test_partial_and_whole_draws(self):
        rows = [["a", 0, 1, 2, 4, 4]]
        for selected, expected in [(None, []), ([], [0, 2, 3]), ([1, 3], [3])]:
            self.masks["records"] = [["a", 0, 1, 4, 0, 0, selected, [0, 2, 3], 1]]
            near, far = visibility(rows, np.arange(4), self.masks)
            self.assertEqual(np.flatnonzero(near).tolist(), [0, 2, 3])
            self.assertEqual(np.flatnonzero(far).tolist(), expected)

    def test_second_transition_keeps_only_permanent_backing(self):
        # Place one temporary L1 source behind each L2 stone. A foreground
        # wall on the same palette as a lamp cannot cover the L2 tip at L0.
        data = np.fromfile(self.d / "visible.bin", dtype=VISIBLE)
        medium = data.copy()
        medium[2]["ink"] = [140, 134, 121, 0]
        np.r_[medium, data].tofile(self.d / "visible.bin")
        np.tile(np.arange(3, dtype="<u4"), 2).tofile(self.d / "ordinals.u32")
        write(self.d / "visible.json", [["mid", 1, 1, 0, 3, 3], [self.page, 8, 2, 11978, 3, 3]])
        frame = read(self.d / "fragment-frames.json")
        frame["frames"] *= 2
        frame["frames"][0] = [3, -1166, -3, -408, .001, 3, False]
        write(self.d / "fragment-frames.json", frame)
        need, report = scan(self.d, self.d)
        self.assertEqual(need, sorted([["mid", 1, 0, 0], ["mid", 1, 1, 1], [self.page, 8, 2, 2]]))
        self.assertEqual(report["L1"]["step"], {"0.001": 2})
        self.masks["transferred"] = [r[:3] for r in need]
        write(self.d / "masks.json", self.masks)
        self.assertEqual(scan(self.d, self.d)[0], [])

    def test_reject_out_of_range_or_ambiguous_owners(self):
        rows = [["a", 0, 1, 2, 4, 4]]
        self.masks["records"] = [["a", 0, 1, 4, 0, 0, [4], None, 0]]
        with self.assertRaisesRegex(ValueError, "mask"):
            visibility(rows, np.arange(4), self.masks)
        self.masks["records"] = []
        self.masks["transferred"] = [["a", 0, 2], ["a", 0, 2]]
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            visibility(rows, np.arange(4), self.masks)
        with self.assertRaisesRegex(ValueError, "ordinal"):
            visibility(rows, np.array([0, 1, 1, 3]), self.masks)

    def test_foreign_capture_and_stale_masks(self):
        for key in ("world", "geometry", "relief"):
            write(self.d / "masks.json", {**self.masks, key: "changed"})
            with self.assertRaisesRegex(ValueError, "Stale"):
                scan(self.d, self.d)
        write(self.d / "masks.json", self.masks)
        (self.d / "fronts.bin").write_bytes(b"broken")
        with self.assertRaisesRegex(ValueError, "bridge"):
            scan(self.d, self.d)

    def test_signed_fine_patches_clip_the_corner_even_when_center_is_off_grade(self):
        # A one-metre bump at the centre of just one refined survey cell.
        patch = [0] + [0] * 25
        patch[13] = 100
        write(self.d / "road-grade.json", {"cols": 3, "rows": 3, "divisions": 4, "patches": [patch]})
        g = context(Tape(self.d), self.d, read(self.d / "survey.json"))
        cells = np.array([sh.box(-1168, -410, -1164, -406)])
        mesh = np.concatenate(list(triangles_under(g, cells)))
        self.assertEqual(len(mesh), 32 + 6)
        middle = mesh.mean(1)
        np.testing.assert_allclose(middle[:, 1], g.height(middle[:, ::2]))
        ids, parts = on_grade(cells, np.array([[0, 0, -2.0]]), g)
        self.assertEqual(ids.tolist(), [0])
        self.assertAlmostEqual(parts[0].area, .75 * .48 ** 2, places=6)


class ProjectedCover(unittest.TestCase):
    def test_edge_survives_when_centroid_and_deep_background_overlap(self):
        # A broader neighbour sits 22 metres below the split paving. Only
        # the part of the near triangle backed by the short strip can go.
        tile = sh.Polygon([(0, 0), (0, 2), (2, 0)])
        cover = Cover(np.array([tile]), np.array([[0, 0, 0]]))
        cover.add(np.array([[[0, -22, 0], [0, -22, 3], [3, -22, 0]],
                            [[0, 0, 0], [0, 0, 1.9], [2, 0, 0]]]), "wsp")
        left = cover.remaining()[0]
        self.assertFalse(left.contains(tile.centroid))
        self.assertAlmostEqual(left.area, .1)

    def test_vertical_window_clips_intersection_not_whole_face(self):
        # Bottom crosses -2 and +1.55 inside the same tile. No vertex lies
        # in the band; the projected middle strip must still be removed.
        p = np.array([[[0, -3.0, 0], [0, -3.0, 5], [5, 2.0, 0]]])
        triangle = sh.Polygon(p[0, :, ::2])
        cover = Cover(np.array([triangle]), np.zeros((1, 3)))
        cover.add(p, "model")
        self.assertAlmostEqual(cover.remaining()[0].area, 4.5 + .45 ** 2 / 2)

    def test_mixed_line_and_area_cover(self):
        # The upper triangle is touched along an edge only. Clipping must
        # not pass this detached line into a polygon overlay.
        pair = sh.MultiPolygon([sh.box(0, 0, 1, 1), sh.box(2, 1, 3, 2)])
        cover = Cover(np.array([pair]), np.zeros((1, 3)))
        cover.add(np.array([[[-1, 0, 1], [4, 0, 1], [-1, 0, -4]]]), "model")
        self.assertAlmostEqual(cover.remaining()[0].area, 1.0)


if __name__ == "__main__":
    unittest.main()
