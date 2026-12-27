# SPDX-License-Identifier: GPL-3.0-only
"""Zijing junction: both real courses in one 2 × 7 dry survey window."""

import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from game_relief import FACES
from ground_rims import CATALOGUE, Tape, inspect_scene, opening, outline
from rim_geometry import Unbound
from survey import read, write
from zijing_stripe import LINE, PAVING, SITE, close, verify

ROW = next(r for r in read(CATALOGUE)["sites"] if r[0] == SITE)
ROAD = {
    620: [[16250, -817, 19250], [16288, -837, 17913], [16200, -818, 19075]],
    621: [[16325, -868, 16575], [16262, -838, 17825], [16288, -837, 17913]],
    623: [[16325, -868, 16575], [16362, -923, 15238], [16300, -871, 16488]],
    624: [[16400, -994, 13900], [16350, -925, 15194], [16362, -923, 15238]],
    647: [[16400, -994, 13900], [16375, -924, 15225], [16500, -975, 14250]],
    648: [[16350, -869, 16550], [16425, -916, 15400], [16375, -924, 15225]],
    650: [[16350, -869, 16550], [16300, -837, 17900], [16400, -865, 16750]],
    651: [[16250, -817, 19250], [16325, -835, 18000], [16300, -837, 17900]],
}
STRIPE = np.array([
    [[815.509, -3.6245, 477.182], [815.516, -3.6245, 477.182], [815.513, -3.626, 477.032]],
    [[815.523, -3.626, 477.032], [815.513, -3.626, 477.032], [815.516, -3.6245, 477.182]],
])


def capture(folder):
    source = np.zeros(10, dtype=FACES)
    source["face"] = [*ROAD, 4, 5]
    source["ink"][:8] = [121, 123, 119, 5]
    source["ink"][8:] = [226, 223, 169, 0]
    source["p"][:8] = np.array(list(ROAD.values())) * .002 + [783, -2, 439]
    source["p"][8:] = STRIPE
    source.tofile(folder / "visible.bin")
    source["face"].tofile(folder / "ordinals.u32")
    np.tile(source["ink"], (1, 3)).tofile(folder / "corners.bin")
    write(folder / "capture.json", {"frame": {"x": 814, "z": 466, "cell": 2, "rows": 7, "cols": 2}})
    write(folder / "visible.json", [[*PAVING, 8], [*LINE, 2]])
    write(folder / "fragment-frames.json", {"frames": [
        [1151, 783, -2, 439, .002, 1201, False], [10, 815, -4, 477, .0005, 10, False],
    ]})
    write(folder / "road-grade.json", {"rows": 7, "cols": 2, "divisions": 4, "patches": []})
    levels = [403, 403, 391, 392, 380, 382, 372, 374, 367, 369, 363, 365, 361, 363]
    (-np.array(levels, "<i2")).tofile(folder / "survey.i16")
    (folder / "gaps.u8").write_bytes(bytes(1))
    (folder / "water.u8").write_bytes(bytes(2))
    tape = Tape(folder, *inspect_scene(folder, [outline(ROW)]))
    return tape, {SITE: tape.stitch(0, outline(ROW), ROW[1], opening(ROW))}


class ZijingStripe(unittest.TestCase):
    def test_complete_the_original_corner_without_moving_the_other_five(self):
        with TemporaryDirectory() as tmp:
            tape, done = capture(Path(tmp))
            old = tape.commands()[0][6][0]
            self.assertEqual(old[:3], [650, 650, 142703050])
            prior = np.array(old[-1]).reshape(-1, 3, 3)
            close(tape, [ROW], done)
            row = tape.commands()[0][6][0]
            self.assertEqual(row[:3], [650, 650, 1335548769])
            plate = np.array(row[-1]).reshape(-1, 3, 3)
            self.assertEqual(plate[1].tolist(), [ROAD[620][1], ROAD[620][0], ROAD[651][2]])
            np.testing.assert_array_equal(plate[[0, 2, 3, 4, 5]], prior[3:8])
            self.assertEqual((done[SITE]["faces"], done[SITE]["missing"], done[SITE]["spill"]), (6, 0, 0))
            with self.assertRaises(Unbound):
                close(tape, [ROW], done)

    def test_reject_occupied_or_changed_strip_before_mutating(self):
        for key in ("paint", "grade", "water", "payload"):
            with self.subTest(key=key), TemporaryDirectory() as tmp:
                tape, done = capture(Path(tmp))
                if key == "paint":
                    raw = np.fromfile(tape.folder / "corners.bin", "u1")
                    raw[-1] = 1
                    raw.tofile(tape.folder / "corners.bin")
                elif key == "grade":
                    tape.p[0, 0, 1] += 4
                elif key == "water":
                    tape.wet[:] = True
                else:
                    next(iter(tape.patches[0].values()))[-1] += 1
                expected = deepcopy((tape.commands(), done))
                with self.assertRaises(Unbound):
                    close(tape, [ROW], done)
                self.assertEqual((tape.commands(), done), expected)

    def test_clearance_at_the_actual_intersection(self):
        with TemporaryDirectory() as tmp:
            tape, done = capture(Path(tmp))
            origin = 2000 * np.array([783, -2, 439])
            prior = np.reshape(tape.commands()[0][6][0][3], (-1, 3, 3)) * 4 + origin
            close(tape, [ROW], done)
            plate = np.reshape(tape.commands()[0][6][0][3], (-1, 3, 3)) * 4 + origin
            with self.assertRaisesRegex(Unbound, "clearance"):
                verify(plate, np.rint(STRIPE * 2000) - [0, 20, 0], prior)
