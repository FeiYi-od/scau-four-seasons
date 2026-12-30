# SPDX-License-Identifier: GPL-3.0-only
"""Offline checks for signed road review; no private survey or campus bake."""

import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import pavement_review as review
from entrance_bake import Passage
from game_relief import FACES
from road_spline import RoadSpline
from survey import read


def tape(ys):
    # Two clipped source records and a child whose render ordinal is not its source face.
    page = "deadbeefaabbccdd"
    site = Passage.__new__(Passage)
    site.meta = {"source": "c" * 40}
    site.blocks = [[page, 3, 0, 42, 6, 3]]
    site.frames = [[6, 0, 0, 0, 0.001, 8, False]]
    site.index = {(page, 3): 0}
    site.ids = np.array([1, 4, 7], np.uint32)
    site.start = np.array([0, 3])
    site.faces = np.zeros(3, dtype=FACES)
    site.faces["ink"] = list(bytes.fromhex(review.ASPHALT))
    site.faces["face"] = [1, 4, 4]
    for k, heights in enumerate(ys):
        site.faces[k]["p"] = [[2 * k, heights[0], 0], [2 * k, heights[1], 1], [2 * k + 1, heights[2], 0]]
    return site


class RoadReview(unittest.TestCase):
    def setUp(self):
        self.site = tape([[0, 0.3, 0], [0.35, 0.35, 0.35], [-1.4, -1.4, -1.4]])
        self.spline = RoadSpline(-12, -12, np.full((14, 14), 6130))
        self.wet = np.zeros(1601 * 993, bool)
        self.cut = np.zeros(1600 * 992, bool)

    def scan(self, at=None):
        return review.scan(self.site, self.spline, self.wet, self.cut, at)

    def test_child_identity_and_balanced_plateau(self):
        selected, query, counts = self.scan([4, 1])
        self.assertEqual(selected.tolist(), [0, 2])
        self.assertEqual(counts["covered"], 3)
        atlas = read(review.CAMPUS / "atlas.json")
        landmarks = review.Landmarks({"navigation": atlas["navigation"]["sha256"]})
        groups, spot = review.summarize(
            self.site, self.spline, lambda p: np.zeros(p.shape[:-1]), landmarks, selected, query
        )
        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0]["blocks"][0]["ordinalRuns"], [[1, 1], [7, 1]])
        self.assertEqual(groups[0]["nearSplineFaces"], 1)
        self.assertEqual(groups[0]["peak"]["visibleMinusSplineM"], -1.4)
        self.assertEqual((spot["face"], spot["ordinal"], spot["corner"]), (4, 7, 1))
        self.assertEqual(spot["cluster"], 1)
        self.assertEqual(spot["geometry"]["face"]["sourceFace"], 4)
        self.assertEqual(spot["geometry"]["face"]["fragment"], 42)
        self.assertEqual(spot["nearestKnot"]["xz"], [4, 2])
        self.assertEqual(spot["probe"]["p"], [4, 0.013, 1])
        self.assertTrue(spot["nearestNamedWay"]["name"])

    def test_no_hits_and_no_dry_corners(self):
        self.site.faces["p"][:, :, 1] = 0
        selected, query, counts = self.scan([0, 0])
        self.assertEqual(counts["alerts"], 0)
        self.assertEqual(query, (0, 0, 0))
        self.wet[:] = True
        selected, query, counts = self.scan([0, 0])
        self.assertEqual(counts["dry"], 0)
        self.assertEqual(
            review.summarize(self.site, self.spline, None, None, selected, query), ([], None)
        )

    def test_screen_wet_half_steps_gaps_partial_masks_and_downward_faces(self):
        # z=1 is a half-step. JavaScript rounds to the southern sample,
        # whereas nearest-even would incorrectly keep this face.
        self.wet[(576 + 1) * 1601 + 800] = True
        self.cut[576 * 1600 + 802] = True
        self.assertEqual(self.scan()[2]["dry"], 1)
        self.assertFalse(len(self.scan()[0]))
        self.wet[:] = self.cut[:] = False
        self.spline.mask[:, 5] = 0
        self.assertEqual(self.scan()[0].tolist(), [2])
        self.site.faces[2]["p"] = self.site.faces[2]["p"][::-1]
        self.assertEqual(self.scan()[2]["up"], 2)
        self.site.faces[0]["ink"] = 0
        self.site.blocks[0][2] = 2
        self.assertEqual(self.scan()[2]["asphalt"], 0)

    def test_no_silent_parent_reassignment(self):
        self.site.faces[0]["face"] = 2
        with self.assertRaisesRegex(ValueError, "asphalt parent"):
            self.scan()
        self.site.faces[0]["face"] = 1
        self.site.faces[1]["p"][0, 0] = np.nan
        with self.assertRaisesRegex(ValueError, "nonfinite"):
            self.scan()

    def test_same_radius_across_negative_bins_dense_stacks_and_exact_ties(self):
        pts = np.array([[-6.001, 0], [2.999, 0], [11.999, 0], [21.01, 0], [30.01, 0]])
        self.assertEqual([g.tolist() for g in review.components(pts)], [[0, 1, 2], [3, 4]])
        # A neighbour matrix would contain 450 million pairs for this block.
        stack = np.repeat([[0, 0], [9, 0], [18, 0]], 10000, axis=0)
        self.assertEqual([len(g) for g in review.components(stack)], [30000])
        self.assertEqual(review.components(np.empty((0, 2))), [])

    def test_reject_stale_world_parents_sources_and_incomplete_masks(self):
        a = read(review.CAMPUS / "atlas.json")
        up = read(review.CAMPUS / "upstream.json")
        frames = {"geometry": a["geometry"]["sha256"], "native": False}
        m = {
            "format": 1,
            "frame": review.FRAME,
            "rect": [0, 0, 20, 6],
            "w": 10,
            "h": 3,
            "step": 2,
            "source": a["source"],
            "authoringWorld": "1" * 64,
            "layers": deepcopy(a["layers"]),
            **{k: a[k]["sha256"] for k in ("geometry", "contact", "navigation")},
        }
        review.validate(m, frames, a, up)
        for change in [
            {"format": 0},
            {"frame": {**review.FRAME, "stride": 16}},
            {"source": "d" * 40},
            {"w": 11},
            {"authoringWorld": "1" * 12},
            {"navigation": "0" * 64},
        ]:
            with self.assertRaises(ValueError):
                review.validate({**m, **change}, frames, a, up)
        with self.assertRaises(ValueError):
            review.validate(m, frames, a, up, "2" * 64)
        staged = "f" * 64
        m["layers"][-1]["sha256"] = staged
        with self.assertRaises(ValueError):
            review.validate(m, frames, a, up)
        with self.assertRaises(ValueError):
            review.validate(m, frames, a, up, None, staged)
        review.validate(m, frames, a, up, m["authoringWorld"], staged)
        m["layers"][0]["sha256"] = staged
        with self.assertRaises(ValueError):
            review.validate(m, frames, a, up, m["authoringWorld"], staged)
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "water.u8").write_bytes(b"\x00")
            with self.assertRaisesRegex(ValueError, "mask"):
                review.masks(root)
            with self.assertRaisesRegex(ValueError, "pavement source"):
                review.review(root, root / "water.u8")


if __name__ == "__main__":
    unittest.main()
