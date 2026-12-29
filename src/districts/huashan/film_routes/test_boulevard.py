# SPDX-License-Identifier: GPL-3.0-only
"""Check the Teaching 1 ride without a video decoder or numerical packages."""
import json
import math
from pathlib import Path
import unittest


class BoulevardPass(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.poses = json.loads(Path(__file__).with_name("teaching1.json").read_text("utf8"))["poses"]

    def test_clip_clock(self):
        # 30 fps, sampled twice a second. The clip's time base is 1/600 s.
        self.assertEqual([p["frame"] for p in self.poses], list(range(517, 527)))
        for p in self.poses:
            with self.subTest(frame=p["frame"]):
                self.assertEqual(p["frame0"], 15 * p["frame"])
                self.assertAlmostEqual(p["seconds"], p["pts"] / 600, delta=1e-6)
                self.assertEqual(p["pts"] - self.poses[0]["pts"], 300 * (p["frame"] - 517))

    def test_stays_in_westbound_lane_while_camera_turns(self):
        # Measure travel along the surveyed centre line, independently
        # of camera yaw as the rider looks toward the entrance.
        dx, dz = -72.86, -3.0
        length = math.hypot(dx, dz)
        previous = None
        for p in self.poses:
            x, _, z = p["C"]
            x, z = x + 826.36, z + 135.18
            along = (x * dx + z * dz) / length
            cross = (dx * z - dz * x) / length
            with self.subTest(frame=p["frame"]):
                self.assertTrue(0 < cross < 4.95)
                if previous is not None:
                    advance, drift = along - previous[0], abs(cross - previous[1])
                    self.assertGreater(advance, 0)
                    self.assertLess(drift, advance)
            previous = along, cross


if __name__ == "__main__":
    unittest.main()
