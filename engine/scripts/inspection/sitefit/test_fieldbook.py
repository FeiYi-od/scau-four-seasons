# SPDX-License-Identifier: MIT
"""A report must fail closed on stale terrain, cameras and partial files."""

import json
import struct
import unittest
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zlib import compress, crc32

import fieldbook as book


def write(path, obj):
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(obj), encoding="utf-8")


def blank():
    def chunk(name, value):
        return struct.pack(">I", len(value)) + name + value + struct.pack(">I", crc32(name + value))

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", compress(b"\0\0\0\0"))
        + chunk(b"IEND", b"")
    )


class FieldBook(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.roots = [self.root / k for k in ("before", "after")]
        self.manifest = self.root / "cases.json"
        self.worlds = ["older", "newer"]

    def test_road_book_accepts_a_multilevel_crossing_with_no_floor_but_not_stale_evidence(self):
        engine = self.root / "engine"
        engine.mkdir()
        base = self.root / "src/campus/terrain74/inputs/geo/base.json"
        base.parent.mkdir(parents=True)
        base.write_bytes(b"{}")
        clues = {"geometry": "ws", "contact": "support", "navigation": "nav"}
        atlas = {"layers": [], "source": "survey", **{k: {"sha256": v} for k, v in clues.items()}}
        roads = [
            {
                "id": str(i),
                "line": [[0, 0], [1, i]],
                "joints": [{"key": "0|1"}],
                "agent": "ground.road." + str(i),
            }
            for i in range(2)
        ]
        arm = {"id": "0", "xz": [0, 0], "anchor": {}}
        a = {"a": arm, "b": dict(arm, id="1"), "key": "0|1"}
        data = dict(
            clues,
            source="survey",
            layers=[],
            world="newer",
            scope={},
            settings={},
            base=sha256(b"{}").hexdigest(),
            counts={"segments": 2, "roads": 2, "links": {"separate": 1}},
            roads=roads,
            links=[a],
        )
        write(self.manifest, data)

        def load():
            return book.road_network(self.manifest, engine, atlas, self.worlds)

        self.assertEqual(load()["links"][0]["a"]["anchor"], {})
        for mutation in [
            {"scope": {"roads": ["0"]}},
            {"world": "old"},
            {"base": "stale"},
            {"contact": "previous"},
            {"roads": [roads[0], roads[0]]},
            {"links": [dict(a, b=dict(arm, id="7"))]},
            {"links": []},
            {"diff": {"world": "unrelated"}},
        ]:
            write(self.manifest, {**data, **mutation})
            with self.assertRaises(ValueError):
                load()

    def test_identical_camera_intact_frames_and_world_identity(self):
        self.assertEqual(book.photos(None, (None, None), self.worlds), [])
        label = ["west.2", "门楼", "草坡"]
        write(self.manifest, [label])
        for world, folder in zip(self.worlds, self.roots):
            ground = {"pose": [label[0], "campus.no5", [0, 2, 3], [1, 1, 2], 45, 8], "version": world}
            row = {
                "width": 1,
                "height": 1,
                "ground": ground,
                "stillChanged": 0,
                "invalid": [],
                "ratings": [0, 0, 0],
            }
            write(folder / "wobble.json", {"errors": [], "out": {label[0]: row}})
            (folder / "west.2.png").write_bytes(blank())
        frames = book.photos(self.manifest, self.roots, self.worlds)
        self.assertEqual(frames[0]["xyz"], [1, 1, 2])
        self.assertEqual(frames[0]["frames"][1]["sha256"], book.sha256(blank()).hexdigest())
        with self.assertRaisesRegex(ValueError, "Unexpected frame"):
            book.photos(self.manifest, self.roots[::-1], self.worlds)
        for invalid in [[label, label], [["../outside", "位置", "说明"]]]:
            write(self.manifest, invalid)
            with self.assertRaisesRegex(ValueError, "Invalid frame key"):
                book.photos(self.manifest, self.roots, self.worlds)
        write(self.manifest, [label])
        (folder / "west.2.png").write_bytes(blank()[:-2])
        with self.assertRaisesRegex(ValueError, "Unexpected frame"):
            book.photos(self.manifest, self.roots, self.worlds)
        ground["pose"][-1] += 1
        write(folder / "wobble.json", {"errors": [], "out": {label[0]: row}})
        with self.assertRaisesRegex(ValueError, "Mismatched view"):
            book.photos(self.manifest, self.roots, self.worlds)

    def test_layers_baseline_and_navigation_must_match(self):
        atlas = {"source": "source", "layers": [1, 2]}
        header = dict(atlas, geometry="mesh", contact="grid", navigation="route")
        atlas.update({k: {"sha256": header[k]} for k in ("geometry", "contact", "navigation")})
        counts = {"sites": 0, "added": 0}
        left, right = [
            dict(header, world=w, sites=[], summary=counts, settings={"minimum": 0.00005}, rect=[0, 0, 1, 1])
            for w in self.worlds
        ]
        right["reference"] = left["world"]
        for folder, data in zip(self.roots, [left, right]):
            write(folder / "voids.json", data)
        lawn = {"visible": [0, 0]}
        write(
            self.root / "summary.json",
            {
                "worlds": self.worlds,
                "commits": ["a", "b"],
                "xz": counts,
                "lawn": lawn,
                "newOpenings": [],
                "overlaps": {"sites": 0},
            },
        )
        overlap = dict(
            right,
            baseline=left["world"],
            baselineNavigation=header["navigation"],
            visibleLawn={"before": left, "after": right},
            lawn=lawn,
        )
        write(self.root / "overlap.json", overlap)
        summary, _, _, raw, _ = book.reports(self.root, None, atlas)
        self.assertEqual(book.points(summary, right, raw, None), [])
        routes = self.root / "axes.json"
        for change in [{"world": "older"}, {"layers": [2, 1]}, {"contact": "old"}, {"navigation": "old"}]:
            write(routes, {**right, **change})
            with self.assertRaises(ValueError):
                book.reports(self.root, routes, atlas)
        left["geometry"] = "other"
        write(self.roots[0] / "voids.json", left)
        with self.assertRaisesRegex(ValueError, "Mixed fieldbook"):
            book.reports(self.root, None, atlas)

    def test_labels_are_data(self):
        data = {"name": "</script><b>湖边</b>"}
        html = book.render(data)
        self.assertNotIn(data["name"], html)
        self.assertIn(r"\u003c/script>", html)


if __name__ == "__main__":
    unittest.main()
