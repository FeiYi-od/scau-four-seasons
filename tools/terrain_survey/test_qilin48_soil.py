# SPDX-License-Identifier: GPL-3.0-only
"""Qilin North 48. The actual pre-fan stones, grass, grade and fine cells."""

import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import qilin48_soil as walk
import shapely as sh
from entrance_bake import Passage
from game_relief import FACES
from grade_surface import Grade
from rim_geometry import Unbound
from street_clearance import constraints
from survey import read, write


class QilinSoil(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(TemporaryDirectory()))
        data = read(Path(__file__).with_suffix(".json"))
        f = data["frame"]
        write(folder / "capture.json", {"frame": f, "authoringWorld": "pre-fan"})
        write(folder / "road-grade.json", {**f, "divisions": 4, "patches": data["patches"]})
        self.grid = np.asarray(data["grid"], dtype="<i2")
        self.grid.tofile(folder / "survey.i16")
        for path in ("water.u8", "gaps.u8"):
            (folder / path).write_bytes(bytes((self.grid.size + 7) // 8))
        (folder / "forest.f32").touch()
        rows, frames, ids, paint, faces = [], [], [], [], []
        for row, frame, samples in data["blocks"]:
            rows.append([*row, len(samples)])
            frames.append(frame)
            for parent, ink, corners in samples:
                xyz = np.reshape(corners, (3, 3)) * frame[4] + frame[1:4]
                rgb = list(bytes.fromhex(ink))
                faces.append((parent, rgb, xyz))
                ids.append(parent)
                paint.extend(rgb * 3)
        np.asarray(faces, dtype=FACES).tofile(folder / "visible.bin")
        np.asarray(ids, dtype="<u4").tofile(folder / "ordinals.u32")
        (folder / "corners.bin").write_bytes(bytes(paint))
        write(folder / "visible.json", rows)
        write(folder / "fragment-frames.json", {"frames": frames})
        self.site = Passage(folder)
        self.grade = Grade(folder, f, self.grid)
        self.spec = {
            "fans": [],
            "groundEdges": [[*walk.KEY, 5822, 2979, 2983, 0, [], []]],
            "entries": {"blocks": []},
        }

    def test_clear_all_tops_without_touching_the_bank_or_ordinal_count(self):
        deck, island = walk.paving(self.site)
        self.assertEqual(len(deck), 145)
        original = deepcopy(self.spec)
        stats = walk.fit_lawn(self.site, self.spec, self.grade)
        self.assertEqual(stats, dict(parents=75, added=0, peakMM=46, clearanceMM=8))
        self.assertEqual(self.spec["groundEdges"], original["groundEdges"])
        [row] = self.spec["fans"]
        self.assertEqual(row[:7], [*walk.KEY, 5822, 2979, 2983, 0, []])
        self.assertFalse(walk.BANK.intersection(n for n, _, _ in row[7]))
        _, old, after = zip(*row[7], strict=True)
        a, b = [np.reshape(p, (-1, 3, 3)) + [1130000, -9000, -452000] for p in (old, after)]
        np.testing.assert_array_equal(a[:, :, ::2], b[:, :, ::2])
        self.assertTrue(np.all(a[:, :, 1] >= b[:, :, 1]))
        self.assertTrue(island.covers(sh.union_all(sh.polygons(a[:, :, ::2] * 2))))
        _, before, owners = constraints(deck, a / 1000)
        self.assertEqual(len(np.unique(owners[before > 0])), 44)
        self.assertAlmostEqual(before.max(), .03692)
        self.assertLessEqual(constraints(deck, b / 1000)[1].max(), -.008 + 1e-8)
        # All copies of a changed corner must descend by the same amount.
        edits = {}
        for point, new in zip(a.reshape(-1, 3), b.reshape(-1, 3), strict=True):
            self.assertEqual(edits.setdefault(tuple(point), new[1]), new[1])
        self.assertEqual(sum(key[1] != y for key, y in edits.items()), 32)
        mounted = deepcopy(self.spec)
        with self.assertRaisesRegex(ValueError, "claimed turf"):
            walk.fit_lawn(self.site, self.spec, self.grade)
        self.assertEqual(mounted, self.spec)

    def test_no_exposed_corner_or_tree_may_descend(self):
        deck, island = walk.paving(self.site)
        with self.assertRaisesRegex(Unbound, "shoulder"):
            walk.underlay(self.site, self.grade, deck, island - sh.box(
                2267950, -937050, 2268050, -936950
            ))
        self.site.forest = np.array([[1134, -16.669, -468.5, 0, 0, 0]])
        with self.assertRaisesRegex(Unbound, "tree"):
            walk.fit_lawn(self.site, self.spec, self.grade)
        self.assertFalse(self.spec["fans"])

    def test_refuse_drift_in_the_paving_or_prior_edge_owners(self):
        edge = self.spec["groundEdges"][0]
        edge[6] = [2196 * 3 + 1, -1]
        with self.assertRaisesRegex(ValueError, "unaccounted lawn"):
            walk.fit_lawn(self.site, self.spec, self.grade)
        self.assertFalse(self.spec["fans"])
        # A different substrate must never reuse this clearance result.
        grid = self.grid.copy()
        grid[2, 5] += 2
        grid.tofile(self.site.capture / "survey.i16")
        with self.assertRaisesRegex(Unbound, "paving tops"):
            walk.paving(self.site)
