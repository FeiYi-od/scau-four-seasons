# SPDX-License-Identifier: GPL-3.0-only
"""Numerical and identity checks for the WestGrade contact handoff."""

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import shapely as sh

HERE = Path(__file__).resolve().parent
ENGINE = Path(os.environ.get("WEST_ENGINE", HERE.parents[1] / "engine"))
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from west_walks import intrusion, source_index, ticks


def tile(y):
    return np.array([[-1200, y, -302], [-1200, y, -301], [-1199, y, -302]], float)


class WestWalks(unittest.TestCase):
    def setUp(self):
        # The authoring tools and sitefit each supply a module called
        # section. Keep the sitefit imports private to the current test.
        self.enterContext(patch.dict(sys.modules))
        self.enterContext(patch.object(sys, "path", [str(ENGINE / "scripts/inspection/sitefit"), *sys.path]))
        sys.modules.pop("section", None)

    def test_lookup_by_parent_and_all_three_xz_pairs(self):
        dtype = [("face", "u4"), ("p", "<f4", (3, 3))]
        rows = np.array([(12, tile(6)), (21, tile(1) + [0, 0, 0.5]), (21, tile(3))], dtype=dtype)
        request = np.array([(21, tile(2))], dtype=dtype)[0]
        self.assertEqual(source_index(rows, request), 2)
        self.assertEqual(source_index(rows[1:], request), 1)
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            source_index(np.repeat(rows, 2), request)
        with self.assertRaisesRegex(ValueError, "moved"):
            source_index(rows[:2], request)
        rows["p"][2, 2, 0] -= 0.0005
        with self.assertRaisesRegex(ValueError, "moved"):
            source_index(rows, request)

    def test_half_mm_identity_does_not_snap_foreign_vertices(self):
        p = np.array([-1200.0005, 1.0005, -301.0005], dtype="<f4")
        np.testing.assert_array_equal(ticks(p), [-2400001, 2001, -602001])
        with self.assertRaisesRegex(ValueError, "off the WSP"):
            ticks([0.00025, 0])

    def test_clip_one_sloping_crossing_and_refuse_other_floor(self):
        bounds = sh.box(-1201, -303, -1198, -300)
        soil, deck = tile(-0.1)[None], tile(0)[None]
        self.assertIsNone(intrusion(soil, deck, bounds))
        self.assertIsNone(intrusion(deck, deck, bounds))
        soil[0, 0, 1] = 0.1
        crossings = intrusion(soil, deck, bounds)
        self.assertAlmostEqual(crossings[2][0].area, 0.125, places=9)
        self.assertIsNone(intrusion(soil, deck, sh.box(-1199.4, -303, -1198, -300)))
        with self.assertRaisesRegex(ValueError, "different floor"):
            intrusion(tile(2)[None], deck, bounds)

    def test_overhead_balcony_cannot_hide_the_lower_conflict(self):
        from overlap_faces import planes
        from overlap_lawn import AboveLawn

        cell = sh.polygons(tile(0)[None, :, ::2])
        floor = AboveLawn(cell, planes(tile(0)[None]))
        floor.add(tile(2)[None], "gallery")
        floor.add(tile(-0.05)[None], "buried")
        self.assertAlmostEqual(floor.exposed(0).area, 0.5)
        floor.add(tile(0.03)[None], "step")
        self.assertEqual(floor.exposed(0).area, 0)


if __name__ == "__main__":
    unittest.main()
