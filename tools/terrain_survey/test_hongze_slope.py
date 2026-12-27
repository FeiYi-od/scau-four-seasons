# SPDX-License-Identifier: GPL-3.0-only
"""Native 1 mm grass ring, its actual five-by-five contact grid and old edge commands."""

import tempfile
import unittest
from copy import deepcopy
from pathlib import Path

import numpy as np
from entrance_bake import Passage
from game_relief import FACES
from grade_surface import Grade
from hongze_slope import FACES as PATCH
from hongze_slope import KEY, RING, fit
from songshan_lawn import moves
from survey import read, write


def cast(triangles, width, height, x, y):
    """Replay street.png at pixel centres in the two real viewports."""
    eye = np.array([-770.2, -0.945, 20.8])
    axis = [-766.34, -2.24, 21.44] - eye
    axis /= np.linalg.norm(axis)
    right = np.cross(axis, [0, 1, 0])
    right /= np.linalg.norm(right)
    ray = axis + (
        (x + 0.5 - width / 2) * right + (height / 2 - y - 0.5) * np.cross(right, axis)
    ) * (np.tan(np.deg2rad(29)) * 2 / height)
    hits = []
    for face, (a, b, c) in triangles.items():
        m = np.column_stack((b - a, c - a, -ray))
        u, v, t = np.linalg.solve(m, eye - a)
        if u >= 0 and v >= 0 and u + v <= 1 and t > 0:
            hits.append(face)
    return hits


class HongzeSlope(unittest.TestCase):
    def setUp(self):
        rows = read(Path(__file__).with_suffix(".json"))
        base = Path(self.enterContext(tempfile.TemporaryDirectory()))
        frame = dict(x=-766, z=24, cell=2, cols=5, rows=5)
        self.origin = np.array([-750, -1, 25])
        faces = np.zeros(len(rows["faces"]), dtype=FACES)
        for j, (_, parent, rgba, old) in enumerate(rows["faces"]):
            faces[j]["ink"] = list(rgba.to_bytes(4, "big"))
            faces[j]["p"] = self.origin + np.array(old).reshape(3, 3) / 1000
            faces[j]["face"] = parent
        faces.tofile(base / "visible.bin")
        np.array([r[0] for r in rows["faces"]], dtype="<u4").tofile(base / "ordinals.u32")
        np.array(rows["grid"], dtype="<i2").tofile(base / "survey.i16")
        (base / "forest.f32").touch()
        write(base / "visible.json", [[*KEY, 0, 0, 1177, len(faces)]])
        write(base / "fragment-frames.json", {"frames": [[1177, -750, -1, 25, 0.001, 1185, False]]})
        write(base / "capture.json", {"authoringWorld": "hongze18", "frame": frame})
        write(base / "road-grade.json", dict(cols=5, rows=5, divisions=4, patches=rows["patches"]))
        self.site = Passage(base)
        self.grade = Grade(base, frame, self.site.grid.reshape(5, 5))
        self.fan = [*KEY, 0, 1177, 1185, 66, [], []]
        self.spec = dict(fans=[self.fan], groundEdges=[rows["edge"]], entries={"blocks": []})

    def mesh(self):
        p = {}
        for ordinal in [*PATCH, *(i for i, _ in RING)]:
            k, j = self.site.face((*KEY, 0, ordinal), derived=True)
            p[ordinal] = np.array(self.site.sample(k, j)[0]).reshape(3, 3)
        for ordinal, _, coords in self.fan[7]:
            p[ordinal] = np.array(coords).reshape(3, 3)
        for corner, dy in moves(self.spec["groundEdges"][0][6], 2):
            if corner // 3 in p:
                p[corner // 3][corner % 3, 1] += dy
        return {i: self.origin + xyz / 1000 for i, xyz in p.items()}

    def test_sky_pixels_meet_the_original_slope(self):
        before = self.mesh()
        old = deepcopy(self.spec["groundEdges"][0])
        result = fit(self.site, self.spec, self.grade)
        self.assertEqual(result, {"corners": 3, "dropMM": 628, "grade": -1.808})
        after = self.mesh()
        for ray in [(1344, 840, 1248, 233), (844, 390, 688, 108)]:
            self.assertFalse(cast(before, *ray))
            self.assertEqual(cast(after, *ray), [1071])
        self.assertEqual(self.fan[5], 66)
        current = self.spec["groundEdges"][0]
        self.assertEqual(current[:5], old[:5])
        self.assertEqual(current[7], old[7])
        for i, tri in before.items():
            expected = tri.copy()
            if i in PATCH:
                expected[tri[:, 1].round(3) == -1.2, 1] = -1.828
            np.testing.assert_allclose(after[i], expected, rtol=0, atol=1e-12)
        np.testing.assert_array_equal(after[1071][[2, 0]], after[8][[2, 1]])
        np.testing.assert_array_equal(after[1090][[2, 0]], after[1180][[1, 0]])

    def test_reject_a_changed_bed_or_an_existing_owner(self):
        for change in ("bed", "weld", "height", "owner", "tree", "mate"):
            spec = deepcopy(self.spec)
            grade = self.grade
            if change == "bed":
                grade = lambda xyz: self.grade(xyz) + 0.6
            elif change == "weld":
                spec["groundEdges"][0][6][3] += 1
            elif change == "owner":
                spec["fans"][0][6].append(1071 * 8)
            elif change == "mate":
                spec["fans"][0][6].append(44 * 8)
            else:
                self.site.faces = self.site.faces.copy()
                if change == "height":
                    self.site.faces[0]["p"][0, 1] -= 0.001
                else:
                    self.site.faces[-1]["face"] = 43
            saved = deepcopy(spec)
            with self.assertRaises(ValueError):
                fit(self.site, spec, grade)
            self.assertEqual(spec, saved)
            self.site.faces = np.memmap(self.site.capture / "visible.bin", dtype=FACES, mode="r")
        fit(self.site, self.spec, self.grade)
        with self.assertRaises(ValueError):
            fit(self.site, self.spec, self.grade)
