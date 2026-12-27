# SPDX-License-Identifier: MIT
"""Exercise the offline pipeline using the actual nine Yanshan rim edges."""

import gzip
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from hashlib import sha256
from io import StringIO
from pathlib import Path

import numpy as np

from ground_voids import main, scan
from section import VISIBLE
from void_cover import FACE

# 969710168 north verge. One long side, seven subdivided soil segments
# and the end of a second-band slab. The steep 41 is part of the rim.
CHAIN = [
    (144.8, 0.24, -583),
    (148.2, 0.092, -583.1),
    (151.6, -0.084, -583.2),
    (155, -0.288, -583.3),
    (158.4, -0.658, -583.4),
    (161.8, -1.266, -583.5),
    (165.2, -1.52, -583.6),
    (168.6, -1.466, -583.7),
    (172, -1.446, -583.7),
]
RIM = [(51, [(167.6, -1.142, -583.5), CHAIN[-1], CHAIN[0]])] + [
    (face, [CHAIN[i], CHAIN[i + 1], outside])
    for i, (face, outside) in enumerate(
        [
            (21, (149, -0.006, -583.7)),
            (22, (149, -0.006, -583.7)),
            (36, (153.7, -0.24, -583.6)),
            (37, (153.7, -0.24, -583.6)),
            (39, (160.5, -0.676, -583.7)),
            (40, (160.5, -0.676, -583.7)),
            (41, (166.3, -1.064, -583.7)),
        ]
    )
]
SLAB = [(166.3, -1.0665, -583.7), (172, -1.445, -583.7), (166.3, -1.074, -583.9)]


class ProjectionTest(unittest.TestCase):
    def dump(self, name, data):
        (self.path / name).write_text(json.dumps(data))

    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.path = d = Path(work.name)
        (d / "content/campus").mkdir(parents=True)
        (d / "public/campus").mkdir(parents=True)
        boundary = [[140, -588], [180, -588], [180, -578], [140, -578]]
        nav = json.dumps({"boundary": [boundary], "roads": []}).encode()
        packed = gzip.compress(len(nav).to_bytes(4, "little") + nav)
        (d / "public/campus/navigation.bin.gz").write_bytes(packed)
        self.meta = {
            "format": 1,
            "frame": {"cols": 41, "rows": 11, "cell": 1, "width": 40, "height": 10, "x": 140, "z": -588},
            "rect": [140, -588, 180, -578],
            "geometry": "wsp",
            "source": "source",
            "contact": "contact",
            "authoringWorld": "one",
            "layers": [],
            "navigation": sha256(packed).hexdigest(),
        }
        self.dump(
            "content/campus/atlas.json",
            {"layers": [], **{k: {"sha256": self.meta[k]} for k in ("geometry", "contact", "navigation")}},
        )
        self.dump(
            "fixed.json",
            {
                "source": "source",
                "geometry": "wsp",
                "contact": "contact",
                "files": [],
                "layers": [],
                "sites": [],
                "points": [{"id": "gate", "p": [151, 0, -582]}],
            },
        )
        self.dump(
            "content/campus/plots.json",
            [
                {
                    "name": "燕山区研究生宿舍5幢",
                    "key": "969710168",
                    "shape": [[[[150, -581], [151, -581], [150, -580]]]],
                }
            ],
        )
        self.dump("content/campus/hydrology.json", [])
        self.dump("road-grade.json", {"cols": 41, "rows": 11, "divisions": 4, "patches": []})
        np.zeros(41 * 11, "<i2").tofile(d / "survey.i16")
        (d / "water.u8").write_bytes(bytes(57))
        (d / "gaps.u8").write_bytes(bytes(50))
        self.dump("active.json", [["stair", 1, "architecture-entry-1-969710168", True]])
        np.array([[150, 0, -581], [150, 0, -580], [151, 0, -581]], "<f4").tofile(d / "active.bin")
        self.capture()

    def capture(self, rim=RIM, fronts=()):
        blocks, faces, frames = [], [], []

        def block(page, chunk, band, size, ink, group):
            blocks.append([page, chunk, band, 0, size, len(group)])
            frames.append([size, 0, 0, 0, 0.0005])
            faces.extend((k, list(bytes.fromhex(ink)), p) for k, p in group)

        for chunk, ids in [(10, {51, 36, 37, 39, 40, 41}), (11, {21, 22})]:
            block("db327f2c07a2981a", chunk, 0, 52, "99b76104", [q for q in rim if q[0] in ids])
        block("e05d06181054e78f", 27, 1, 7, "b5ad9900", [(5, SLAB)])
        block(
            "f647a6b352435262",
            4,
            0,
            1,
            "89936f09",
            [(0, [[-3276, -21, 3276], [3276, -21, -3276], [-3276, -21, -3276]])],
        )
        block("canopy", 1, 2, 1, "5e633704", [(0, [[130, 7, -600], [130, 7, -545], [205, 7, -600]])])
        self.dump("visible.json", blocks)
        self.dump("fragment-frames.json", {"geometry": "wsp", "native": False, "frames": frames})
        np.array(faces, dtype=VISIBLE).tofile(self.path / "visible.bin")
        data = np.array([(p, [0] * 4) for p in fronts], dtype=FACE).tobytes()
        (self.path / "fronts.bin").write_bytes(data)
        self.dump("capture.json", dict(**self.meta, projection={"fronts": sha256(data).hexdigest()}))

    def report(self, **options):
        return scan(self.path, self.path / "fixed.json", root=self.path, **options)

    def test_half_edge_and_overhead_canopy(self):
        (one,) = self.report()["sites"]
        self.assertEqual(one["area"], 1.19)
        self.assertEqual(one["box"], [144.8, -583.7, 172, -583])
        self.assertEqual(one["first"][0][1], -21)
        self.assertEqual(one["openArea"], one["area"])
        self.assertEqual({r["face"] for r in one["rim"]}, {5, 21, 22, 36, 37, 39, 40, 41, 51})
        self.assertEqual(one["five"][0], "燕山区研究生宿舍5幢")
        self.capture(rim=RIM[::-1])
        self.assertEqual(one["id"], self.report()["sites"][0]["id"])

    def test_partial_frontage_then_exposure(self):
        self.capture(fronts=[[[130, 0, -590], [161, 0, -570], [161, 0, -590]]])
        before = self.report()
        (partial,) = before["sites"]
        self.assertLess(partial["openArea"], 1.19)
        self.assertGreater(partial["point"][0], 161)
        self.dump("before.json", before)
        self.capture()
        (new,) = self.report(reference=self.path / "before.json")["sites"]
        self.assertAlmostEqual(new["addedArea"], 1.19 - partial["openArea"], places=5)

    def test_check_changes_reports_then_fails_even_if_site_count_did_not_change(self):
        self.capture(fronts=[[[130, 0, -590], [161, 0, -570], [161, 0, -590]]])
        self.dump("before.json", self.report())

        def compare(name):
            return main(
                [
                    str(self.path),
                    str(self.path / "fixed.json"),
                    str(self.path / name),
                    "--root",
                    str(self.path),
                    "--reference",
                    str(self.path / "before.json"),
                    "--reject-added",
                ]
            )

        evidence = StringIO()
        with redirect_stdout(evidence):
            self.assertEqual(compare("stable.json"), 0)
            self.capture()
            self.assertEqual(compare("regressed.json"), 1)
        result = json.loads((self.path / "regressed.json").read_bytes())
        self.assertEqual(result["summary"]["sites"], 1)
        self.assertEqual(result["summary"]["added"], 1)
        self.assertGreater(result["sites"][0]["addedArea"], 0.00005)
        self.assertLess(result["sites"][0]["addedXZ"][0], 161)
        self.assertIn(str(result["sites"][0]["addedXZ"]), evidence.getvalue())

    def test_check_changes_needs_baseline(self):
        with redirect_stderr(StringIO()), self.assertRaises(SystemExit) as e:
            main(["unused", "missing", "report.json", "--reject-added"])
        self.assertEqual(e.exception.code, 2)

    def test_unclosed_exterior_or_underwater(self):
        self.capture(rim=RIM[1:])
        self.assertFalse(self.report()["sites"])
        self.capture()
        self.dump("content/campus/hydrology.json", [{"p": [158, 0, -583], "water": {"size": [50, 6]}}])
        self.assertFalse(self.report()["sites"])

    def test_compound_or_steep_only(self):
        self.dump(
            "content/campus/plots.json",
            [
                {
                    "name": "测试楼",
                    "key": "other",
                    "shape": [
                        [[[142, -584], [173, -584], [173, -582], [142, -582]]],
                    ],
                }
            ],
        )
        self.assertEqual(self.report()["summary"]["excluded"]["building"], 1)
        self.dump(
            "content/campus/plots.json",
            [
                {
                    "name": "燕山区研究生宿舍5幢",
                    "key": "969710168",
                    "shape": [[[[150, -581], [151, -581], [150, -580]]]],
                }
            ],
        )
        self.capture(rim=[(k, [(x, y * 500, z) for x, y, z in tri]) for k, tri in RIM])
        self.assertEqual(self.report()["summary"]["excluded"]["steep"], 1)

    def test_real_support_is_not_render_coverage(self):
        np.array([[140, 0, -586], [140, 0, -578], [174, 0, -586]], "<f4").tofile(self.path / "active.bin")
        (site,) = self.report()["sites"]
        self.assertEqual(site["contacts"], [["stair", 0]])
        self.assertEqual(site["openArea"], 1.19)

    def test_reject_changed_fronts(self):
        (self.path / "fronts.bin").write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "bridge or apron"):
            self.report()

    def test_reject_uninstalled_capture(self):
        (self.path / "ordinals.u32").touch()
        with self.assertRaisesRegex(ValueError, "relief-plan"):
            self.report()


if __name__ == "__main__":
    unittest.main()
