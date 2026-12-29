# SPDX-License-Identifier: GPL-3.0-only
"""python -I -B test_registration.py"""
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from registration import fit_controls, register


# Synthetic, asymmetric survey fixture. Engine = 2 * local + (10, 20, 30).
def points():
    coords = [(0, 0, 0), (2, 0, 0), (0, 3, 0), (1, 1, 0), (0, 0, 4), (1, 3, 2)]
    return [dict(id=str(i), evidence="synthetic test", local=[x, y, z],
                 engine_m=[2*x + 10, 2*y + 20, 2*z + 30])
            for i, (x, y, z) in enumerate(coords)]


class RegistrationTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.manifest = Path(temp.name) / "A.json"
        self.solution = Path(temp.name) / "local-2.json"
        self.manifest.write_text(json.dumps(dict(
            file="test.mp4", frame_count=17, time_base="1/600", frames=[
                dict(id="A0000.jpg", index=0, pts=0, t=0.0),
                dict(id="A0001.jpg", index=16, pts=319, t=319/600)])))
        self.pose = dict(frame="A0001.jpg", center=[1, 2, 3],
                         basis=[[0, -1, 0], [1, 0, 0], [0, 0, 1]])
        self.solve = dict(meta=dict(model=2, registered=1, error=0.62,
                                   intrinsics=[900, 360, 640, 0.04],
                                   first="A0001.jpg", last="A0001.jpg"),
                          poses=[self.pose])
        self.solution.write_text(json.dumps(self.solve))
        local = register(self.manifest, self.solution)
        self.survey = dict(source_id=local["source_id"], tolerance_m=0.01, points=points())

    def test_unregistered_has_no_metric_claim(self):
        record = register(self.manifest, self.solution)
        self.assertEqual(record["space"], "local_unscaled")
        self.assertNotIn("registration", record)
        self.assertEqual(record["intrinsics"], self.solve["meta"]["intrinsics"])
        self.assertEqual(len(record["cameras"]), 1)
        camera = record["cameras"][0]
        self.assertNotIn("matrix_world", camera)
        self.assertEqual(camera["basis_local"], self.pose["basis"])
        self.assertEqual((camera["index"], camera["pts"], camera["t"]), (16, 319, 319/600))

    def test_world_pose_scaling_only_affects_center(self):
        result = register(self.manifest, self.solution, self.survey)
        matrix = result["cameras"][0]["matrix_world"]
        expected = [[0, -1, 0, 12], [0, 0, -1, -36], [1, 0, 0, 24], [0, 0, 0, 1]]
        for a, b in zip(matrix, expected):
            for u, v in zip(a, b):
                self.assertAlmostEqual(u, v)
        json.dumps(result, allow_nan=False)

    def test_outlier(self):
        data = points()
        data[3]["engine_m"][1] += 50
        fit = fit_controls(data, .01)
        self.assertAlmostEqual(fit["scale_m_per_unit"], 2.)
        self.assertEqual(fit["inliers"], 5)
        self.assertFalse(fit["controls"][3]["inlier"])
        self.assertLess(fit["rmse_m"], 1e-10)
        self.assertAlmostEqual(fit["all_max_m"], 50.)

    def test_reject_reflection_and_flat_controls(self):
        data = points()
        for p in data:
            p["engine_m"][0] *= -1
        for bad in (data, points()[:4], points()[:3], points() + points()[:1]):
            with self.assertRaises(ValueError):
                fit_controls(bad, .01)

    def test_reject_missing_provenance(self):
        data = points()
        data[0]["evidence"] = " "
        with self.assertRaises(ValueError):
            fit_controls(data, .01)

    def test_reject_swapped_clip_or_modified_solve(self):
        self.solve["meta"]["intrinsics"][0] += 1
        self.solution.write_text(json.dumps(self.solve))
        with self.assertRaises(ValueError):
            register(self.manifest, self.solution, self.survey)
        self.pose["frame"] = "B0001.jpg"
        self.solution.write_text(json.dumps(self.solve))
        with self.assertRaises(ValueError):
            register(self.manifest, self.solution)

    def test_reject_invalid_basis(self):
        for x in (-1, 0, float("nan")):
            self.pose["basis"][2][2] = x
            self.solution.write_text(json.dumps(self.solve))
            with self.assertRaises(ValueError):
                register(self.manifest, self.solution)

    def test_reject_wrong_pts_or_index(self):
        original = self.manifest.read_text()
        for key, value in (("pts", 300), ("pts", 0), ("index", 17), ("index", 0)):
            clip = json.loads(original)
            clip["frames"][1][key] = value
            self.manifest.write_text(json.dumps(clip))
            with self.assertRaises(ValueError):
                register(self.manifest, self.solution)

    def test_refit_noisy_survey(self):
        data = points()
        data[0]["engine_m"][1] += 0.002
        fit = fit_controls(data, .01)
        self.assertEqual(fit["inliers"], len(data))
        self.assertGreater(fit["rmse_m"], 0.)
        self.assertLess(fit["max_m"], .002)


if __name__ == "__main__":
    unittest.main()
