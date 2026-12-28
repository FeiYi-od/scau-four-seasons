# SPDX-License-Identifier: GPL-3.0-only
"""Small public counterexamples for the entrance bake, independent of the private survey."""

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import numpy as np
from entrance_bake import contacts, merge_ground
from entrance_walls import wall_plan
from ground_edges import blocked_faces


def header():
    return {"pages": [], "supports": []}


class EntranceBake(unittest.TestCase):
    def test_apron_retains_its_top_lock_and_honours_earlier_owners(self):
        from pavement import SONGSHAN, SOURCE, apron_sides

        xyz = [0, -8837, -16500, 0, -8895, -17000, -500, -8877, -16500]
        heights = [-8913, -8900, -8919]
        block = {"page": SONGSHAN, "chunk": 7,
                 "edits": [[1168, [153, 183, 97, 4], xyz, heights, 0]]}

        def collect(taken=False, recipe=SOURCE):
            beds = {}
            apron_sides(beds, {"recipes": [recipe]}, block, 2, [1168], [False, False, taken])
            return beds

        self.assertEqual(collect(), {2: (xyz, heights)})
        self.assertEqual(collect(taken=True), {})
        self.assertEqual(collect(recipe="unrelated"), {})
        heights[0] = xyz[1] + 1
        with self.assertRaisesRegex(ValueError, "invalid apron return"):
            collect()

    def test_cross_tile_tread_keeps_one_copy_and_winds_up(self):
        h = header()
        p = [[-0.08, 1.23, 31.95], [0.30, 1.23, 31.95], [0.12, 1.23, 32.19]]
        data = contacts(h, "step", [p])
        self.assertEqual(
            h,
            {
                "pages": [[0, 1, "step", 1, -1, 31, 1, 33]],
                "supports": ["step"],
                "materials": {"step": "stone"},
            },
        )
        self.assertEqual(len(data), 18)
        xyz = np.frombuffer(data, "<i2").astype(int).reshape(3, 3) + [0, 0, 3200]
        np.testing.assert_array_equal(xyz, np.rint(np.array(p[::-1]) * 100))
        self.assertGreater(np.cross(xyz[1] - xyz[0], xyz[2] - xyz[0])[1], 0)

    def test_ground_claims_keep_water_cutouts_and_other_owners(self):
        from types import SimpleNamespace

        site = SimpleNamespace(grid=np.zeros(25, dtype=np.int16), meta={"frame": {"cols": 5}})

        def merge(row, old=(), wet=0, cut=0):
            return merge_ground(site, [row], set(old), wet.to_bytes(4, "little"), cut.to_bytes(2, "little"))

        good = [12, 0, 80]
        self.assertEqual(merge(good), [good])
        # Centre node touches cells at upper left/right and lower left/right.
        for i in (5, 6, 9, 10):
            with self.subTest(i=i), self.assertRaisesRegex(ValueError, "cutout"):
                merge(good, cut=1 << i)
        self.assertEqual(merge(good, cut=1 << 4), [good])
        with self.assertRaisesRegex(ValueError, "water"):
            merge(good, wet=1 << 12)
        with self.assertRaisesRegex(ValueError, "conflict"):
            merge(good, old=[12])
        for row in [
            [12, 0, 81],
            [12, 0, 0],
            [12, 1, 4],
            [12, 0, 2.5],
            [-1, 0, 2],
            [24, 0, 2],
            [11, False, 3],
        ]:
            with self.subTest(row=row), self.assertRaises(ValueError):
                merge(row)

    def test_invalid_support_never_becomes_a_floor(self):
        for p in (
            [[0, 0, 0], [0.004, 0, 0], [0, 0, 1]],
            [[0, 0, 0], [0, 1, 0], [0, 0, 1]],
            [[0, 0, 0], [1, 1.3, 0], [0, 0, 1]],
            [[0, 0, 0], [1, np.nan, 0], [0, 0, 1]],
        ):
            with self.subTest(p=p), self.assertRaises(ValueError):
                contacts(header(), "step", [p])

    def test_abutment_id_cannot_retarget_a_nearby_face(self):
        old = [100, 100, 100, 200, 100, 100, 200, 200, 100]
        new = [100, 80, 100, 200, 80, 100, 200, 180, 100]
        with TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "active.json").write_text(
                json.dumps([["street", 1, "road", True], ["corner", 1, "wall-built", False]])
            )
            (np.array([[0] * 9, old]) / 100.0).astype("<f4").tofile(root / "active.bin")

            def plan(prior=old, after=new, owners=("stair",)):
                return wall_plan(root, [(owner, [("corner", 0, prior, after)]) for owner in owners])

            self.assertEqual(plan(), [["corner", 1, [[0, "stair", old, [80, 80, 180]]]]])
            self.assertEqual(plan(after=old), [])
            for options in [
                {"prior": [99, *old[1:]]},
                {"after": [101, *new[1:]]},
                {"after": [100, -26, *new[2:]]},
                {"owners": ("a", "b")},
            ]:
                with self.subTest(options=options), self.assertRaises(ValueError):
                    plan(**options)

    @patch("ground_edges.read", return_value={"pages": {}})
    @patch("ground_edges.reservations", return_value=[])
    def test_new_plaza_cannot_erase_a_neighbours_seam(self, *_):
        block = {
            "page": "p",
            "chunk": 1,
            "fragment": 14,
            "size": 6,
            "before": 8,
            "edits": [[1]],
            "parents": [3],
            "anchor": [3],
            "extension": [[], []],
        }
        plan = {"fans": [["p", 1, 14, 6, 6, 2, [4 * 8], []]], "entries": {"blocks": [block]}}

        def sample():
            return blocked_faces(
                plan,
                [["p", 1, 0, 14, 6, 6]],
                [[0, 1, 2, 3, 0.001, 6, 0]],
                np.arange(6),
                np.arange(6),
                np.zeros(6, dtype=int),
                np.zeros((6, 3, 3)),
            )

        locked, before = sample()
        self.assertEqual(locked.tolist(), [False, True, False, True, True, False])
        self.assertEqual(before, [10])
        block["before"] = 6
        with self.assertRaisesRegex(ValueError, "outdated entrance"):
            sample()
