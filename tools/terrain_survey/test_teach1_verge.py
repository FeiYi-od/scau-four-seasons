# SPDX-License-Identifier: GPL-3.0-only
"""Replay the old verge, the stair side and the two real grass courses."""

import tempfile
import unittest
from pathlib import Path

import numpy as np
import shapely as sh
from game_relief import FACES
from ground_rims import Tape, inspect_scene
from rim_geometry import Unbound
from survey import write
from teach1_verge import BOUNDS, panels


def capture(root):
    # Native WSP points. Level 0 turf is in 2 mm units. The level 1
    # stone and the two vertical side triangles use a half-mm frame.
    a, b, c = [-3450, -5757, 6850], [-3700, -6013, 8500], [-3250, -5825, 6950]
    u, v, w = [-3275, -5762, 7033], [-3700, -6007, 8500], [-3285, -5795, 7260]
    t = [-3268, -5793, 7260]
    grass = [
        [[-3200, -5647, 5250], a, c],
        [a, b, c],
        [b, a, [-3500, -5760, 6800]],
        [u, v, w],
        [[-3350, -5991, 8650], t, v],
        [w, v, t],
        [[-2053, -5784, 7309], [-3283, -5784, 7255], [-3309, -5784, 7858]],
        [[-2027, -5713, 6710], [-3256, -5713, 6656], [-3283, -5713, 7258]],
    ]
    stair = [
        [[-3400, -135, 4600], [-2400, 696, -2000], [-3000, 701, -2200]],
        [[-3024, 600, -3378], [-3130, 600, -966], [-3130, 1146, -966]],
        [[-3024, 600, -3378], [-3130, 1146, -966], [-3024, 1146, -3378]],
    ]
    data = np.zeros(11, dtype=FACES)
    data["p"][:8] = np.asarray(grass) * 0.002 + [-820, 12, -173]
    data["p"][8:] = np.asarray(stair) * 0.0005 + [-825, 0, -158]
    data["face"] = [66, 67, 72, 399, 400, 401, 408, 410, 0, 47, 48]
    data["ink"][:] = [162, 158, 148, 40]
    data["ink"][:6] = [153, 183, 97, 4]
    data["ink"][8] = [170, 148, 122, 0]
    data.tofile(root / "visible.bin")
    data["face"].tofile(root / "ordinals.u32")
    np.tile(data["ink"], (1, 3)).tofile(root / "corners.bin")
    write(
        root / "visible.json",
        [
            ["468c68157665a5e9", 11, 0, 6475, 1079, 8],
            ["89c2b31d814371c9", 8, 1, 1697, 55, 3],
        ],
    )
    write(
        root / "fragment-frames.json",
        {
            "frames": [
                [1079, -820, 12, -173, 0.002, 1127, False],
                [55, -825, 0, -158, 0.0005, 63, False],
            ]
        },
    )
    write(
        root / "capture.json",
        {"frame": {"x": -828, "z": -160, "rows": 4, "cols": 3, "cell": 2}},
    )
    write(
        root / "road-grade.json", {"rows": 4, "cols": 3, "patches": [], "divisions": 4}
    )
    np.array([[39, 72, 49], [16, 43, 26], [-8, 14, 2], [-33, -14, -23]], "<i2").tofile(
        root / "survey.i16"
    )
    for name in ("water.u8", "gaps.u8"):
        (root / name).write_bytes(bytes(2))
    return Tape(root, *inspect_scene(root, [sh.box(*(np.asarray(BOUNDS) * 2000))]))


class TeachingVerge(unittest.TestCase):
    def test_one_parent_meets_both_sides_and_covers_the_old_witness(self):
        tape = capture(Path(self.enterContext(tempfile.TemporaryDirectory())))
        native = tape.p.copy()
        (group,) = panels(tape)
        tape.bind(*group)
        np.testing.assert_array_equal(tape.p, native)
        (row,) = tape.commands()
        self.assertEqual(row[:6], ["468c68157665a5e9", 11, 6475, 1079, 1127, 2000])
        (command,) = row[6]
        self.assertEqual(command[:3], [67, 67, 1193917402])
        face = group[3] * 4 + [-1640000, 24000, -346000]
        self.assertEqual(len(face), 15)
        normals = np.cross(face[:, 1] - face[:, 0], face[:, 2] - face[:, 0])
        self.assertTrue(normals.any(1).all())
        self.assertFalse(normals[8:, 1].any())
        np.testing.assert_array_equal(face[0, :2], native[2, 1::-1])
        np.testing.assert_array_equal(face[1, :2], native[3, 1::-1])
        np.testing.assert_array_equal(face[3, [2, 0]], native[0, [2, 1]])
        point = sh.Point(-826.55793976, -158.7083325)
        self.assertFalse(
            sh.contains(sh.polygons(native[:6, :, ::2] / 2000), point).any()
        )
        self.assertEqual(
            sh.contains(sh.polygons(face[:8, :, ::2] / 2000), point).sum(), 1
        )
        # The paving chord leaves only a sub-grid sliver. Its full
        # envelope is already inside stair 408, 18 mm below the tread.
        cap = sh.box(-826.538, -158.488, -826.536, -158.48)
        self.assertTrue(sh.Polygon(native[6, :, ::2] / 2000).contains(cap))
        surface = sh.union_all(sh.polygons(face[:8, :, ::2] / 2000))
        stone = sh.Polygon(native[8, :, ::2] / 2000)
        self.assertAlmostEqual(
            cap.difference(surface.union(stone)).area * 1e6, 104 / 17
        )
        self.assertEqual(native[6, :, 1].min() - face[5, :, 1].max(), 36)
        for j in [0, 1, 2, 4, 5, 6]:
            p = face[j].mean(0)
            self.assertLess(abs(tape.check(p[None])[0] - p[1]), 42)
        with self.assertRaises(Unbound):
            tape.bind(*group)

    def test_do_not_retire_an_unknown_parent_or_a_changed_stair(self):
        for changed in [
            "lip",
            "grade",
            "frame",
            "owner",
            "riser",
            "paint",
            "water",
            "reservation",
        ]:
            with self.subTest(changed=changed), tempfile.TemporaryDirectory() as tmp:
                tape = capture(Path(tmp))
                if changed == "lip":
                    tape.p[3, 0, 1] += 4
                elif changed == "owner":
                    tape.parent[1] += 1
                elif changed == "grade":
                    tape.grade.grid[:] += 10
                elif changed == "frame":
                    tape.frames[0][4] = 0.001
                elif changed == "riser":
                    path = tape.folder / "visible.bin"
                    raw = np.fromfile(path, FACES)
                    raw["p"][-1, 1, 2] += 0.001
                    raw.tofile(path)
                elif changed == "paint":
                    tape.paint[0, 6] += 1
                elif changed == "water":
                    tape.wet[:] = True
                else:
                    tape.reserved.add(tape.rows[0][0])
                with self.assertRaises(Unbound):
                    panels(tape)
                self.assertFalse(tape.commands())
