# SPDX-License-Identifier: GPL-3.0-only
"""Replay the 35 actual road owners and their shared lawn stations at Hongze 18."""
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path

import numpy as np
import shapely as sh
from entrance_bake import Passage
from game_relief import FACES
from grade_surface import Grade
from hongze_soil import KEY, PAIRS, TREE, fit_lawn, owners, paving
from street_clearance import constraints
from survey import read, write


class HongzeSoil(unittest.TestCase):
    def setUp(self):
        source = read(Path(__file__).with_suffix(".json"))
        folder = self.enterContext(tempfile.TemporaryDirectory())
        root = Path(folder)
        frame = source["frame"]
        grid = np.array(source["grid"], dtype="<i2")
        grid.tofile(root / "survey.i16")
        for name in ("water.u8", "gaps.u8"):
            (root / name).write_bytes(bytes((grid.size + 7) // 8))
        (root / "forest.f32").touch()
        write(root / "capture.json", {"authoringWorld": "hongze18", "frame": frame})
        write(root / "road-grade.json", dict(
            cols=frame["cols"], rows=frame["rows"], divisions=4, patches=source["patches"]
        ))
        rows, frames, ids, paint, data = [], [], [], [], []
        for row, info, faces in source["blocks"]:
            rows.append([*row, len(faces)])
            frames.append(info)
            for parent, colour, raw in faces:
                ink = list(colour.to_bytes(4, "big"))
                ids.append(parent)
                paint.append(ink * 3)
                data.append((parent, ink, np.reshape(raw, (3, 3)) * info[4] + info[1:4]))
        np.array(ids, dtype="<u4").tofile(root / "ordinals.u32")
        np.array(paint, dtype="u1").tofile(root / "corners.bin")
        np.array(data, dtype=FACES).tofile(root / "visible.bin")
        write(root / "visible.json", rows)
        write(root / "fragment-frames.json", {"frames": frames})
        self.site = Passage(root)
        self.grade = Grade(root, frame, grid)
        self.spec = dict(fans=source["fans"], groundEdges=source["groundEdges"], entries={"blocks": []})

    def test_all_projected_contacts_and_shared_corners(self):
        deck = paving(self.site)
        old = owners(self.site, self.spec, deck, self.grade)
        before = deepcopy(self.spec)
        report = fit_lawn(self.site, self.spec, self.grade)
        self.assertEqual(report, dict(parents=277, added=18, peakMM=53, clearanceMM=8))
        self.assertEqual(len(deck), 758)
        source, result, splits, shared = [], [], set(), {}
        mask = sh.union_all(sh.polygons(np.rint(deck[:, :, ::2] * 2000)))
        for block in old:
            fan = next(v for v in self.spec["fans"] if tuple(v[:2]) == block.key)
            prev = next(v for v in before["fans"] if v[:2] == fan[:2])
            self.assertEqual(prev[7], fan[7][:len(prev[7])])
            changes = {n: xyz for n, _, xyz in fan[7][len(prev[7]):]}
            if block.key == KEY:
                self.assertFalse(set(TREE).intersection(changes))
            for i, original in block.old.items():
                now = original
                if i in changes:
                    now = block.origin + block.step * np.reshape(changes[i], (-1, 3, 3))
                if len(now) > 1:
                    splits.add(i)
                    extent = sh.Polygon(original[0, :, ::2])
                    parts = sh.polygons(now[:, :, ::2])
                    self.assertTrue(extent.equals(sh.union_all(parts)))
                    self.assertEqual(extent.area, sh.area(parts).sum())
                for point in original[0]:
                    levels = now[:, :, 1][(now[:, :, ::2] == point[::2]).all(2)]
                    self.assertTrue(len(levels))
                    expected = shared.setdefault(tuple(point), levels[0])
                    self.assertTrue((levels == expected).all())
                    self.assertLessEqual(expected, point[1])
                    if not mask.contains(sh.Point(point[::2])):
                        self.assertEqual(expected, point[1])
                source.extend(original)
                result.extend(now)
        self.assertEqual(splits, {n for pair in PAIRS for n in pair})
        _, delta, ids = constraints(deck, np.asarray(source) / 2000)
        self.assertEqual(len(set(ids[delta > 0])), 108)
        self.assertAlmostEqual(delta.max(), .0444486913, places=8)
        self.assertLessEqual(constraints(deck, np.asarray(result) / 2000)[1].max(), -.008 + 1e-8)
        for prev, now in zip(before["groundEdges"], self.spec["groundEdges"], strict=True):
            prev[4] += 18 if tuple(prev[:2]) == KEY else 0
            self.assertEqual(prev, now)

    def test_changed_donors_and_other_owners_fail_without_partial_commits(self):
        src = self.site.faces.copy()
        for reason in ("asphalt", "grass", "owner", "support"):
            with self.subTest(reason=reason):
                self.site.faces = src.copy()
                spec = deepcopy(self.spec)
                grade = self.grade
                if reason in ("asphalt", "grass"):
                    _, i = self.site.face((*KEY, 0, 122 if reason == "asphalt" else 425))
                    self.site.faces[i]["p"][1, 1] += .001
                # The paving inventory reads the capture directly.
                self.site.faces.tofile(self.site.capture / "visible.bin")
                if reason == "owner":
                    spec["entries"]["blocks"].append({"page": KEY[0], "chunk": KEY[1]})
                if reason == "support":
                    grade = lambda p: self.grade(p) + .35
                unchanged = deepcopy(spec)
                with self.assertRaises(ValueError):
                    fit_lawn(self.site, spec, grade)
                self.assertEqual(unchanged, spec)
