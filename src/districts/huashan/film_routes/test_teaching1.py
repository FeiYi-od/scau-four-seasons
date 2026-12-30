# SPDX-License-Identifier: GPL-3.0-only
"""Check the Teaching 1 pass against independent image observations."""
import json
from pathlib import Path
import statistics
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from triangulation import project


class TeachingEntranceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(Path(__file__).with_name("teaching1.json").read_text("utf8"))

    def test_westbound_pass(self):
        views = self.data["poses"]
        self.assertEqual([v["frame"] for v in views], list(range(517, 527)))
        for a, b in zip(views, views[1:]):
            self.assertEqual(b["frame0"] - a["frame0"], 15)
            self.assertAlmostEqual(b["seconds"] - a["seconds"], .5)
            self.assertLess(b["C"][0], a["C"][0])
        for v in views:
            R = np.asarray(v["R_w2c"])
            np.testing.assert_allclose(R @ R.T, np.eye(3), atol=1e-7)
            self.assertAlmostEqual(np.linalg.det(R), 1.)
            x, _, z = v["C"]
            # Westbound, right of the surveyed boulevard centre, inside its kerb.
            centre = -135.18 + 3 * (x + 826.36) / 72.86
            self.assertTrue(0 < centre - z < 4.95, v["frame"])

    def test_withheld_portal_disc(self):
        by_frame = {p["frame"]: p for p in self.data["poses"]}
        errors = []
        for sample in self.data["check"]:
            p = by_frame[sample["frame"]]
            self.assertEqual((p["width"], p["height"]), (1920, 1080))
            pixel = project(p, self.data["disc"])
            errors.append(np.linalg.norm(pixel - sample["xy"]))
        self.assertEqual(len(errors), 4)
        self.assertLess(max(errors), 5.)
        self.assertLess(statistics.median(errors), 4.)


if __name__ == "__main__":
    unittest.main()
