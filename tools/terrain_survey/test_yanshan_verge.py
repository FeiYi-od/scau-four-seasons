# SPDX-License-Identifier: GPL-3.0-only
"""Yanshan paving clearances, shared cuts and signed source protection."""

from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import numpy as np
import shapely as sh

from street_clearance import constraints
from game_relief import FACES
from yanshan_verge import BEDS, fit_bed, fit_yanshan


def strip(x0, x1, z0, z1, rise):
    # A canted street with separate asphalt and paving strips.
    points = np.array([[x, 1 + .05 * x + .02 * z + rise, z] for x in (x0, x1) for z in (z0, z1)])
    return points[[[0, 1, 2], [2, 1, 3]]]


class YanshanVerge(unittest.TestCase):
    def test_crossing_reaches_both_road_and_sidewalk_and_retains_the_bank(self):
        road = strip(51, 60, -587, -584.7, 0)
        sidewalk = strip(51, 60, -584.7, -583.7, 0)
        deck = np.vstack([road, sidewalk])
        turf = strip(53, 59, -586, -583.5, .142)
        old = turf.copy()
        for step in (.001, .002):
            result, parents = fit_bed(deck, turf, step)
            np.testing.assert_array_equal(old, turf)
            np.testing.assert_array_equal(parents, [0, 0, 0, 1, 1, 1])
            for surface in (road, sidewalk):
                self.assertGreater(constraints(surface, turf)[1].max(), .14)
                self.assertLess(constraints(surface, result)[1].max(), -.007)
            # Independent exterior corners and the exact projected footprint survive.
            for group in range(2):
                section = result[parents == group]
                for corner in turf[group]:
                    if corner[2] > -583.7:
                        self.assertTrue((section == corner).all(2).any())
            region = sh.union_all(sh.polygons(result[:, :, ::2]))
            self.assertTrue(region.equals(sh.box(53, -586, 59, -583.5)))
            lip = result[result[:, :, 2] == -583.7]
            # The two parents meet at one shared cut on the diagonal.
            self.assertEqual(len(np.unique(lip, axis=0)), 3)
            np.testing.assert_allclose(lip / step, np.rint(lip / step), atol=1e-8)

    def test_disconnected_pavement_cannot_cut_over_open_ground(self):
        deck = np.vstack([strip(51, 55, -587, -583.7, 0), strip(56, 60, -587, -583.7, 0)])
        with self.assertRaisesRegex(ValueError, "footprint"):
            fit_bed(deck, strip(53, 59, -586, -584, .1), .002)

    def test_existing_clearance_is_kept_and_missing_sidewalk_fails_closed(self):
        deck = strip(50, 60, -587, -583.7, 0)
        turf = strip(53, 59, -586, -584, -.1)
        result, parents = fit_bed(deck, turf, .002)
        np.testing.assert_array_equal(parents, [0, 1])
        np.testing.assert_allclose(result, turf, atol=1e-10)
        with self.assertRaisesRegex(ValueError, "uncovered"):
            fit_bed(deck[:1], turf, .002)


    def test_only_available_signed_parents_are_written(self):
        with TemporaryDirectory() as tmp:
            mesh = Path(tmp)
            key = ("c" * 16, 1, 0)
            block = [key[0], 1, 0, 0, 7, 6]
            frame = [7, 55, 0, -585, .002, 7, False]
            (mesh / "visible.json").write_text(json.dumps([block]))
            (mesh / "fragment-frames.json").write_text(json.dumps({"frames": [frame]}))
            ordinal = np.arange(6, dtype="<u4")
            ordinal.tofile(mesh / "ordinals.u32")
            raw = np.zeros(6, dtype=FACES)
            raw["face"] = ordinal
            raw["ink"][:2] = [121, 123, 119, 5]
            raw["ink"][2:4] = [181, 173, 153, 0]
            raw["ink"][4:] = [153, 183, 97, 4]
            raw["p"][:2] = strip(51, 60, -587, -584.7, 0)
            raw["p"][2:4] = strip(51, 60, -584.7, -583.7, 0)
            raw["p"][4:] = strip(53, 59, -586, -583.5, .142)
            raw.tofile(mesh / "visible.bin")
            digest = sha256()
            for span in (slice(4), slice(4, 6)):
                digest.update(ordinal[span].tobytes())
                digest.update(np.rint(raw["p"][span] * 2000).astype("<i4").tobytes())
                digest.update(raw["ink"][span].tobytes())
            record = [*key, 7, 7, 2, [48], []]
            spec = dict(fans=[record], entries={"blocks": []})
            plan = {"plot": ({key: [0, 1, 2, 3]}, digest.hexdigest())}
            with patch.dict(BEDS, plan, clear=True), patch("yanshan_verge.reservations", return_value=[]):
                fit_yanshan(mesh, spec)
                self.assertEqual(record[5:7], [6, [48]])
                self.assertEqual([r[0] for r in record[7]], [4, 5])
                saved = deepcopy(spec)
                with self.assertRaisesRegex(ValueError, "occupied"):
                    fit_yanshan(mesh, spec)
                raw["p"][2, 0, 1] += .002
                raw.tofile(mesh / "visible.bin")
                with self.assertRaisesRegex(ValueError, "changed"):
                    fit_yanshan(mesh, spec)
                self.assertEqual(saved, spec)


if __name__ == "__main__":
    unittest.main()
