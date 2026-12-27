# SPDX-License-Identifier: GPL-3.0-only
"""Two original cut faces below the western rail at Songshan 4."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import shapely as sh
from game_relief import FACES
from ground_rims import Tape, inspect_scene
from rim_geometry import SCALE, Unbound
from songshan_side import BOUNDS, CHUNK, FRAME, HIGH, LOW, PAGE, panels
from survey import write


def capture(folder, occupied=False):
    tip = [-174.9, 1.061, 91.5]
    high, low = [-172.9, 1.849, 90.81], [-172.9, 1.848, 90.81]
    rows = [[tip, high, [-172.97, 2.136, 90.505]], [low, tip, [-172.835, 1.956, 91.095]]]
    if occupied:
        rows.append([high, tip, low])
    faces = np.zeros(len(rows), dtype=FACES)
    faces["face"] = [HIGH, LOW, HIGH][:len(rows)]
    faces["ink"] = [153, 183, 97, 4]
    faces["p"] = rows
    faces.tofile(folder / "visible.bin")
    np.tile(faces["ink"], (1, 3)).tofile(folder / "corners.bin")
    np.array([HIGH, LOW, 5865][:len(rows)], "<u4").tofile(folder / "ordinals.u32")
    write(folder / "visible.json", [[PAGE, CHUNK, 0, 23617, FRAME[0], len(rows)]])
    write(folder / "fragment-frames.json", {"frames": [[*FRAME, 5865 + 2 * occupied, False]]})
    write(folder / "capture.json", {"frame": {"x": -178, "z": 88, "cols": 5, "rows": 4, "cell": 2}})
    write(folder / "road-grade.json", {"divisions": 4, "rows": 4, "cols": 5, "patches": []})
    np.full(20, 180, dtype="<i2").tofile(folder / "survey.i16")
    (folder / "water.u8").write_bytes(bytes(3))
    (folder / "gaps.u8").write_bytes(bytes(2))
    return Tape(folder, *inspect_scene(folder, [sh.box(*(np.asarray(BOUNDS) * SCALE))]))


class SongshanSide(unittest.TestCase):
    def test_reverse_both_original_edges_without_a_new_top(self):
        with TemporaryDirectory() as tmp:
            tape = capture(Path(tmp))
            (row,) = panels(tape)
            page, chunk, parent, tri = row
            self.assertEqual((page, chunk, parent), (PAGE, CHUNK, HIGH))
            world = (tri + 1000 * np.array(FRAME[1:4])) * (SCALE // 1000)
            np.testing.assert_array_equal(world[:2], tape.p[0, 1::-1])
            np.testing.assert_array_equal(world[1:], tape.p[1, 1::-1])
            self.assertEqual(np.cross(tri[1] - tri[0], tri[2] - tri[0]).tolist(), [690, 0, 2000])
            tape.bind(*row)
            self.assertEqual(tape.commands()[0][6], [[HIGH, HIGH, 404410169, tri.ravel().tolist()]])
            with self.assertRaises(Unbound):
                panels(tape)

    def test_no_second_owner_or_change_of_grade_or_ink(self):
        with TemporaryDirectory() as tmp, self.assertRaises(Unbound):
            panels(capture(Path(tmp), occupied=True))
        for attr, inn, val in (("p", (1, 0, 1), 3698), ("paint", (0, 3), 0), ("wet", 8, 1)):
            with TemporaryDirectory() as tmp:
                tape = capture(Path(tmp))
                getattr(tape, attr)[inn] = val
                with self.assertRaises(Unbound):
                    panels(tape)
