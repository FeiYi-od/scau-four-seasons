# SPDX-License-Identifier: MIT
"""Miniature final-world captures. No installed campus, browser or GPU."""

import gzip
import json
import tempfile
import unittest
from hashlib import sha256
from pathlib import Path

import numpy as np
from ground_delta import replay
from ground_offsets import ROAD, SOIL, groups, scan
from section import VISIBLE
from void_cover import FACE


def face(y):
    return [[-1, y, -1], [-1, y, 4], [4, y, -1]]


class GroundOffsets(unittest.TestCase):
    def dump(self, name, doc):
        (self.root / name).write_text(json.dumps(doc), encoding="utf-8")

    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        d = self.root = Path(work.name)
        (d / "content/campus").mkdir(parents=True)
        (d / "public/campus").mkdir(parents=True)
        boundary = [[-1, -1], [3, -1], [3, 3], [-1, 3]]
        nav = json.dumps({"boundary": [boundary], "roads": []}).encode()
        packed = gzip.compress(len(nav).to_bytes(4, "little") + nav)
        (d / "public/campus/navigation.bin.gz").write_bytes(packed)
        self.meta = {
            "format": 1,
            "authoringWorld": "one",
            "frame": {"cols": 3, "rows": 3, "x": -1, "z": -1, "cell": 2, "width": 4, "height": 4},
            "layers": [],
            "geometry": "geo",
            "source": "source",
            "contact": "base",
            "rect": [-1, -1, 3, 3],
            "navigation": sha256(packed).hexdigest(),
        }
        self.dump(
            "content/campus/atlas.json",
            dict(layers=[], **{k: {"sha256": self.meta[k]} for k in ("geometry", "contact", "navigation")}),
        )
        self.dump(
            "content/campus/plots.json",
            [{"key": "near", "name": "House", "shape": [[[[2, 2], [3, 2], [2, 3]]]]}],
        )
        self.dump("content/campus/hydrology.json", [])
        self.dump(
            "fixed.json",
            {
                "source": "source",
                "geometry": "geo",
                "contact": "base",
                "layers": [],
                "sites": [],
                "files": [],
                "points": [{"id": "a", "p": [1, 0, 1]}],
            },
        )
        self.dump("active.json", [["entry", 1, "entry-a", True]])
        np.array(face(0), "<f4").tofile(d / "active.bin")
        self.dump("road-grade.json", {"cols": 3, "rows": 3, "divisions": 4, "patches": []})
        np.zeros(9, "<i2").tofile(d / "survey.i16")
        (d / "water.u8").write_bytes(bytes(2))
        (d / "gaps.u8").write_bytes(bytes(1))
        self.capture()

    def capture(self, h=-0.3, fronts=()):
        data = [
            ("grass", 0, 0, "99b76104", face(h)),
            ("paving", 5, 1, "aeaa9966", face(h)),
            ("f647a6b352435262", 4, 0, "99b76104", face(h + 1)),
            ("canopy", 1, 2, "99b76104", face(8)),
        ]
        self.dump("visible.json", [[key, i, band, 0, 1, 1] for key, i, band, _, _ in data])
        self.dump(
            "fragment-frames.json",
            {"geometry": "geo", "native": False, "frames": [[1, 0, 0, 0, 0.001]] * len(data)},
        )
        np.array([(0, list(bytes.fromhex(c)), p) for *_, c, p in data], dtype=VISIBLE).tofile(
            self.root / "visible.bin"
        )
        buf = np.array([(p, [0] * 4) for p in fronts], dtype=FACE).tobytes()
        (self.root / "fronts.bin").write_bytes(buf)
        self.dump("capture.json", dict(**self.meta, projection={"fronts": sha256(buf).hexdigest()}))

    def report(self, box=(0, 0, 1, 1), **options):
        return scan(self.root, self.root / "fixed.json", box=box, root=self.root, **options)

    def test_shared_top_and_dense_points(self):
        (site,) = self.report(dense=True)["sites"]
        self.assertEqual((site["median"], site["samples"]), (-0.3, 4))
        self.assertEqual([q["point"][::2] for q in site["probes"]], [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]])
        self.assertTrue(all(q["source"]["page"] == "paving" for q in site["probes"]))
        self.assertLessEqual(len(self.report()["sites"][0]["probes"]), 3)

    def test_fine_road_and_exact_threshold(self):
        self.capture(0.2)
        self.assertEqual(self.report()["summary"]["exposed"], 4)
        patch = [0] * 25
        patch[12] = 20
        self.dump("road-grade.json", {"cols": 3, "rows": 3, "divisions": 4, "patches": [[0, *patch]]})
        report = self.report(min_samples=1, dense=True)
        self.assertEqual(report["summary"]["probes"], 3)
        self.assertFalse(any(q["point"][::2] == [0, 0] for q in report["sites"][0]["probes"]))
        self.assertEqual(self.report()["summary"]["isolatedSamples"], 3)

    def test_opaque_cover_not_overhead(self):
        self.capture(fronts=[face(5), face(-1)])
        self.assertEqual(self.report()["summary"]["exposed"], 4)
        self.capture(fronts=[face(0)])
        self.assertEqual(self.report()["summary"]["wspOrApron"], 4)
        self.assertFalse(self.report()["sites"])

    def test_omit_water_and_absent_grade(self):
        (self.root / "gaps.u8").write_bytes(b"\x01")
        self.assertEqual(self.report()["summary"]["cut"], 4)
        (self.root / "water.u8").write_bytes(b"\x10\x00")
        self.assertEqual(self.report()["summary"]["wetOrCrossing"], 4)
        self.assertFalse(self.report()["sites"])

    def test_replay_traces_the_first_rejection_even_for_a_hidden_source_or_no_skin(self):
        self.capture(fronts=[face(0)])
        (self.root / "gaps.u8").write_bytes(b"\x01")
        (self.root / "water.u8").write_bytes(b"\x10\x00")
        doc = self.report(dense=True, min_samples=1)
        missing = {}
        checks, counts = replay(
            (self.root, self.root, self.root / "fixed.json"), doc,
            [(2, 2), (2, -0.5), (0, 0), (-0.5, -0.5)], missing=missing,
        )
        self.assertFalse(checks)
        self.assertEqual(missing[2, 2], {"reason": "noSkin"})
        self.assertEqual(missing[0, 0]["reason"], "wetOrCrossing")
        self.assertEqual(missing[-0.5, -0.5]["reason"], "cut")
        self.assertEqual(missing[2, -0.5]["reason"], "wspOrApron")
        self.assertEqual(missing[2, -0.5]["source"]["page"], "paving")
        self.assertEqual(missing[2, -0.5]["point"], [2, -0.3, -0.5])
        self.assertEqual(counts["requested"], len(missing))

    def test_neighbour_rules(self):
        labels = groups(
            np.array([2, 3, 4, 5, 6, 7, 8]),
            3,
            np.array([SOIL] * 5 + [ROAD] * 2),
            np.array([0.4, 0.4, 0.4, -0.4, 0.4, 0.4, 0.4]),
            np.array([0, 0, 0, 0, 2, 0, 0]),
            0.5,
        )
        self.assertEqual([row.tolist() for row in labels], [[0], [1, 2], [3], [4], [5, 6]])

    def test_reject_outside_or_wrong_stage(self):
        with self.assertRaisesRegex(ValueError, "within"):
            self.report(box=(-2, 0, 1, 1))
        (self.root / "ordinals.u32").touch()
        with self.assertRaisesRegex(ValueError, "final capture"):
            self.report()


if __name__ == "__main__":
    unittest.main()
