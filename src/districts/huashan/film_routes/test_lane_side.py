# SPDX-License-Identifier: GPL-3.0-only
"""python -B test_lane_side.py"""
import copy
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lane_side import check_side
from triangulation import project


def fixture(camera_z=2, road_z=4, direction=1):
    # Eastbound and westbound on the same X axis. Road digitized east to west.
    path = [[20, 0, road_z], [-20, 0, road_z]]
    cross = [[[s, x, y, z-s, "edge"] for s in (-4, 4)] for x, y, z in path]
    road = dict(id="test", width=8, path=path, offsets=[-4, 4], cross=cross)
    views, left, right = {}, {}, {}
    for i in range(5):
        key = f"f{i:04d}"
        q = dict(frame=i, pts=300*i, seconds=i/2, C=[2*i*direction, 1.5, camera_z],
                 R_w2c=[[0, 0, direction], [0, -1, 0], [direction, 0, 0]],
                 model="SIMPLE_RADIAL", f_px=900, cx=960, cy=540, k1=.035)
        views[key] = q
        left[key] = project(q, [14*direction, 0, -4*direction]).tolist()
        right[key] = project(q, [14*direction, 0, 4*direction]).tolist()
    return views, "f0002", road, left, right


class LaneSideTest(unittest.TestCase):
    def test_right_to_left_conflict_does_not_move_camera(self):
        args = fixture()
        original = copy.deepcopy(args)
        report = check_side(*args)
        json.dumps(report, allow_nan=False)
        self.assertEqual(args, original)
        self.assertEqual(report["status"], "conflict")
        self.assertEqual((report["observed_side"], report["model_side"]), ("right", "left"))
        for row in report["fractions"]:
            self.assertAlmostEqual(row["image"], .75)
            self.assertAlmostEqual(row["observed"], .75)
            self.assertAlmostEqual(row["model"], .25)

    def test_reverse_trip_changes_sign(self):
        report = check_side(*fixture(direction=-1))
        self.assertEqual((report["observed_side"], report["model_side"]), ("left", "right"))

    def test_genuine_left_and_center(self):
        report = check_side(*fixture(camera_z=-2, road_z=0))
        self.assertEqual(report["status"], "consistent")
        self.assertEqual(report["observed_side"], "left")
        self.assertEqual(check_side(*fixture(.1, 0))["status"], "uncertain")

    def test_missing_evidence(self):
        for case in ("gap", "clock", "stationary", "unsupported", "reversed"):
            args = fixture()
            views, key, road, left, right = args
            if case == "gap":
                del left["f0001"]
            elif case == "clock":
                views[key]["pts"] = 300
            elif case == "stationary":
                views[key]["C"] = views["f0001"]["C"]
            elif case == "unsupported":
                road["cross"][0][0][2] = None
            else:
                args = views, key, road, right, left
            with self.subTest(case=case), self.assertRaises(ValueError):
                check_side(*args)


if __name__ == "__main__":
    unittest.main()
