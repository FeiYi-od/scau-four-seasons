# SPDX-License-Identifier: GPL-3.0-only
"""Replay Qilin's openings with their actual lips, west wall and sampled grade."""

import tempfile
import unittest
from copy import deepcopy
from pathlib import Path

import numpy as np
from game_relief import FACES
from ground_rims import CATALOGUE, Tape, opening, outline
from qilin_returns import SITE, close
from rim_geometry import Unbound
from survey import read, write

SITE_ROW = next(r for r in read(CATALOGUE)["sites"] if r[0] == SITE)


def capture(case):
    # Half mm XYZ from both courses and the west corner's neighbours.
    a, b, c, d, e, f, g, h, j = [
        [2392800, -35872, -1353800],
        [2401200, -36064, -1358200],
        [2409600, -36160, -1362400],
        [2418000, -36232, -1366800],
        [2426400, -36240, -1371000],
        [2434800, -36368, -1375400],
        [2443200, -36288, -1379600],
        [2451600, -36244, -1383800],
        [2460000, -36228, -1388000],
    ]
    west = [2398200, -36316, -1362400]
    foot = [2415000, -36424, -1371000]
    middle = [2431800, -36604, -1379600]
    east = [2448600, -36252, -1388000]
    xyz = [
        [a, b, west],
        [b, c, west],
        [c, d, foot],
        [d, e, foot],
        [e, f, middle],
        [f, g, middle],
        [g, h, east],
        [h, j, east],
        [[2455352, -33216, -1300000], [2460000, -36216, -1388000], a],
        [
            [2455350, -33218, -1300000],
            [2392800, -35870, -1353800],
            [2393966, -34846, -1300000],
        ],
        [
            [2394622, -38282, -1363310],
            [2408682, -35448, -1288830],
            [2394622, -35642, -1288830],
        ],
        [
            [2394410, -33649, -1355250],
            [2394244, -33408, -1349308],
            [2394244, -33650, -1355250],
        ],
    ]
    page = "eec49b837c676005"
    rows = [[page, 2, 0, 773, 282, 300], [page, 7, 0, 2583, 972, 982]]
    rows.extend(
        [
            [page, 8, 0, 3555, 1893, 1893],
            [page, 3, 0, 1055, 660, 633],
            ["8e4146c433f07972", 11, 1, 88, 293, 293],
        ]
    )
    frames = [
        [282, 1179, -15, -695, 0.001, 302, False],
        [972, 1225, -14, -687, 0.002, 982, False],
        [1893, 1226, -13, -666, 0.001, 1893, False],
        [660, 1178, -14, -658, 0.001, 686, False],
        [293, 1195, -14, -677, 0.0005, 293, False],
    ]
    order = np.array([99, 104, 105, 106, 109, 110, 111, 112, 544, 928, 656, 81])
    data = {
        "p": np.asarray(xyz) / 2000,
        "order": order,
        "parent": order.copy(),
        "chunk": np.array([0] + [1] * 8 + [2, 3, 4]),
        "ink": np.tile(
            np.array(
                [[153, 183, 97, 4]] * 10 + [[222, 223, 215, 0], [215, 217, 214, 0]],
                "u1",
            ),
            (1, 3),
        ),
    }
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)
        write(
            path / "capture.json",
            {"frame": {"x": 1196, "z": -694, "rows": 11, "cols": 19, "cell": 2}},
        )
        write(
            path / "road-grade.json",
            {"divisions": 4, "rows": 11, "cols": 19, "patches": []},
        )
        grid = np.zeros((11, 19), dtype="<i2")
        for z, (x, samples) in enumerate(
            [
                (17, [-1811, -1812]),
                (13, [-1814, -1812, -1812, -1812, -1811, -1810]),
                (11, [-1824, -1820, -1813, -1811, -1811]),
                (9, [-1826, -1820, -1819, -1815, -1810, -1808]),
                (8, [-1820, -1812, -1810, -1808, -1805]),
                (6, [-1815, -1813, -1805, -1803]),
                (4, [-1813, -1810, -1807, -1798]),
                (2, [-1808, -1806, -1803, -1800]),
                (0, [-1800, -1799, -1798, -1796]),
                (0, [-1788, -1790]),
            ]
        ):
            grid[z, x : x + len(samples)] = samples
        grid.tofile(path / "survey.i16")
        for name in ["water.u8", "gaps.u8"]:
            (path / name).write_bytes(bytes(27))
        tape = Tape(path, rows, frames, [list(range(12))], data)
    # Vertical faces are read from the scene tape rather than plan hits.
    tape.folder = Path(case.enterContext(tempfile.TemporaryDirectory()))
    offset = sum(row[-1] for row in rows[:3])
    source = np.zeros(sum(row[-1] for row in rows), dtype=FACES)
    source[offset] = (
        657,
        [222, 223, 215, 0],
        np.array([xyz[10][0], xyz[10][2], [2394622, -14544, -1288830]]) / 2000,
    )
    source.tofile(tape.folder / "visible.bin")
    source["face"].tofile(tape.folder / "ordinals.u32")
    row = SITE_ROW
    return tape, {SITE: tape.stitch(0, outline(row), row[1], opening(row))}


def through(mesh, p, west=False):
    # The oblique rays to the main and lower seams in the same camera.
    eye = np.array([1215.8131586, -16.8144718, -687.8798184])
    xyz = mesh * 0.002 + [1225, -14, -687]
    if west:
        eye = np.array([1196.26798323, -16.68772, -677.93242717])
        xyz = mesh * 0.001 + [1179, -15, -695]
    hits = []
    for i, (a, b, c) in enumerate(xyz):
        system = np.array([b - a, c - a, eye - p]).T
        if abs(np.linalg.det(system)) < 1e-10:
            continue
        u, v, t = np.linalg.solve(system, eye - a)
        if u >= 0 and v >= 0 and u + v <= 1 and t > 0:
            hits.append(i)
    return hits


class QilinReturns(unittest.TestCase):
    def test_closes_only_the_missing_profile(self):
        tape, done = capture(self)
        old = tape.p.copy()
        base = deepcopy(tape.commands())
        close(tape, [SITE_ROW], done)
        one, two = tape.commands()
        np.testing.assert_array_equal(old, tape.p)
        self.assertEqual(base[0][:6], one[:6])
        self.assertEqual(one[6][0][:3], [99, 99, 1172060687])
        self.assertEqual(base[1][:6], two[:6])
        self.assertEqual(two[6][0][:3], [544, 544, 1749887241])
        self.assertEqual(done[SITE]["faces"], 64)
        self.assertAlmostEqual(done[SITE]["drift"], 0.01235)
        self.assertAlmostEqual(done[SITE]["missing"], 0.000277690287365)
        self.assertAlmostEqual(done[SITE]["area"], 0.716775190287187)
        before_west = np.reshape(base[0][6][0][3], (-1, 3, 3))
        west = np.reshape(one[6][0][3], (-1, 3, 3))
        np.testing.assert_array_equal(before_west[:, :, 1], west[:3, :, 1])
        self.assertEqual(
            west[:5, :, 0].max(), 18311
        )  # Actual wall, not the upper sill at 18122.
        p = [1196.71248, -17.93772, -677.05903]
        self.assertFalse(through(before_west, p, True))
        self.assertEqual(len(through(west, p, True)), 1)
        before = np.reshape(base[1][6][0][3], (-1, 3, 3))
        after = np.reshape(two[6][0][3], (-1, 3, 3))
        top = (
            np.cross(before[:, 1] - before[:, 0], before[:, 2] - before[:, 0])[:, 1] > 0
        )
        np.testing.assert_array_equal(
            after[: len(before)][top, :, 1], before[top, :, 1]
        )
        normal = np.cross(after[:, 1] - after[:, 0], after[:, 2] - after[:, 0])
        self.assertTrue(normal.any(axis=1).all())
        self.assertFalse(normal[len(before) :, 1].any())
        main = [1216.25672, -18.05201, -687.00567]
        bottom = [1216.21834, -18.16169, -687.08103]
        self.assertEqual(through(before, main), through(after, main))
        self.assertEqual(len(through(after, main)), 1)
        self.assertFalse(through(before, bottom))
        self.assertEqual(len(through(after, bottom)), 1)
        with self.assertRaises(Unbound):
            close(tape, [SITE_ROW], done)

    def test_refuses_changed_lip_cut_or_support_before_writing(self):
        for change in (
            "mask",
            "owner",
            "parent",
            "paint",
            "lip",
            "payload",
            "wet",
            "grade",
            "frame",
            "sill",
            "wall",
            "fork",
            "west",
        ):
            with self.subTest(change=change):
                tape, done = capture(self)
                row = deepcopy(SITE_ROW)
                if change == "mask":
                    row[3][0][0][0][0] += 0.001
                elif change == "owner":
                    tape.rows[1][3] += 1
                elif change == "parent":
                    tape.parent[4] += 1
                elif change == "paint":
                    tape.paint[5, 8] += 1
                elif change == "lip":
                    tape.p[6, 1, 1] += 4
                elif change == "payload":
                    tape.patches[1][8][15] -= 1
                elif change == "wet":
                    tape.wet[:] = True
                elif change == "grade":
                    tape.grade.grid[:] += 20
                elif change == "frame":
                    tape.frames[1][4] = 0.001
                elif change == "sill":
                    tape.p[11, :, 1] -= 2200
                elif change == "wall":
                    path = tape.folder / "visible.bin"
                    data = np.fromfile(path, FACES)
                    data["p"][data["face"] == 657, 2, 0] += 0.002
                    data.tofile(path)
                elif change == "fork":
                    tape.p[9, 0, 0] += 2
                elif change == "west":
                    tape.patches[0][0][-1] += 1
                original = deepcopy([tape.patches, done])
                with self.assertRaises(Unbound):
                    close(tape, [row], done)
                self.assertEqual([tape.patches, done], original)
