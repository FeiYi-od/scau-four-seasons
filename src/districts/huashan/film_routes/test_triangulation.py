# SPDX-License-Identifier: GPL-3.0-only
"""python -B test_triangulation.py"""
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from triangulation import blocks, check_track, local_views, project


class MultiViewTest(unittest.TestCase):
    def setUp(self):
        self.views = local_views(dict(
            camera_model="SIMPLE_RADIAL", intrinsics=[800., 360., 640., -.12],
            cameras=[dict(id=f"A{i:04d}.jpg", center_local=[i-2, 0, 0],
                          basis_local=[[1, 0, 0], [0, -1, 0], [0, 0, -1]])
                     for i in range(5)]))
        self.names = list(self.views)
        # Independent distorted projections of (0, 1, 5).
        self.marks = {}
        for i, name in enumerate(self.names):
            x = (2-i)/5
            f = 800 * (1 - .12 * (x*x + .04))
            self.marks[name] = (360 + x*f, 640 + .2*f)

    def test_blind_prediction_is_independent(self):
        name = self.names[2]
        result = check_track(self.views, self.marks)
        json.dumps(result, allow_nan=False)
        self.assertLess(result["loo_max_error_px"], 1e-6)
        self.assertLess(result["loo_max_drift_local"], 1e-7)
        for a, b in zip(result["point_local"], [0, 1, 5]):
            self.assertAlmostEqual(a, b)
        u, v = self.marks[name]
        self.marks[name] = u + 30, v - 40
        changed = check_track(self.views, self.marks, name)
        self.assertEqual(result["blind"]["predicted_px"], changed["blind"]["predicted_px"])
        self.assertAlmostEqual(changed["blind"]["error_px"], 50.)
        self.assertGreater(changed["loo_max_drift_local"], .001)

    def test_need_both_sides(self):
        for name in [self.names[0], self.names[-1], "missing"]:
            with self.assertRaises(ValueError):
                check_track(self.views, self.marks, name)

    def test_gap_and_stride(self):
        even = {k: self.views[k] for k in self.names[::2]}
        marks = {k: self.marks[k] for k in even}
        self.assertEqual(len(list(blocks(even, marks))), 3)
        with self.assertRaises(ValueError):
            check_track(even, marks)
        self.assertLess(check_track(even, marks, step=2)["blind"]["error_px"], 1e-7)
        with self.assertRaises(ValueError):
            check_track(self.views, marks, max_gap=1)
        self.views[self.names[1]]["component"] = 1
        with self.assertRaises(ValueError):
            check_track(self.views, marks)

    def test_scaled_camera_is_not_a_rotation(self):
        self.views[self.names[0]]["R_w2c"][0, 0] = 1.1
        with self.assertRaisesRegex(ValueError, "Invalid camera geometry"):
            check_track(self.views, self.marks)

    def test_parallel_or_behind(self):
        with self.assertRaisesRegex(ValueError, "Parallel"):
            check_track(self.views, dict.fromkeys(self.names, (360, 640)))
        with self.assertRaisesRegex(ValueError, "behind"):
            check_track(self.views, dict(zip(self.names, reversed(self.marks.values()))))
        with self.assertRaises(ValueError):
            project(self.views[self.names[0]], [1, 0, 0])


if __name__ == "__main__":
    unittest.main()
