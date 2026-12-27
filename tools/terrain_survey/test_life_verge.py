# SPDX-License-Identifier: GPL-3.0-only
"""Post-fan triangles at entrance 5, plus the nearest measured 2 m cells."""

import tempfile
import unittest
from pathlib import Path

import numpy as np
import shapely as sh
from game_relief import FACES
from ground_rims import Tape, inspect_scene
from life_verge import BOUNDS, PAGE, close
from rim_geometry import SCALE, Unbound
from survey import read, write


def capture(folder, wall=None):
    data = read(Path(__file__).with_suffix(".json"))
    if wall is not None:
        # A newly surveyed upright is absent from the horizontal index.
        # It must still be found in the fragment's original triangle tape.
        data["groups"][-1][2].insert(
            2, [23, 23, [153, 149, 138, 40], wall.ravel().tolist()]
        )
    rows, frames, raw = [], [], []
    for address, frame, group in data["groups"]:
        rows.append([*address, len(group)])
        frames.append(frame)
        raw.extend(group)
    triangles = np.zeros(len(raw), dtype=FACES)
    triangles["p"] = np.array([r[3] for r in raw]).reshape(-1, 3, 3) / SCALE
    triangles["face"] = [r[1] for r in raw]
    triangles["ink"] = [r[2] for r in raw]
    triangles.tofile(folder / "visible.bin")
    np.repeat(triangles["ink"], 3, axis=0).tofile(folder / "corners.bin")
    np.array([r[0] for r in raw], dtype="<u4").tofile(folder / "ordinals.u32")
    write(folder / "visible.json", rows)
    write(folder / "fragment-frames.json", {"frames": frames})
    write(
        folder / "capture.json",
        {"frame": {"x": 238, "z": -172, "cell": 2, "cols": 3, "rows": 3}},
    )
    write(
        folder / "road-grade.json",
        {"cols": 3, "rows": 3, "divisions": 4, "patches": data["patches"]},
    )
    np.array(data["grid"], dtype="<i2").tofile(folder / "survey.i16")
    for field in ("gaps", "water"):
        (folder / f"{field}.u8").write_bytes(bytes(2))
    return Tape(folder, *inspect_scene(folder, [sh.box(*(np.array(BOUNDS) * SCALE))]))


def panels(tape):
    result = {}
    for _, _, _, _, _, unit, commands in tape.commands():
        for at, parent, _, local in commands:
            (i,) = np.flatnonzero(tape.order == at)
            assert parent == tape.parent[i]
            frame = tape.frames[tape.chunk[i]]
            result[at] = (
                np.array(local).reshape(-1, 3, 3) * (unit // 500)
                + np.array(frame[1:4]) * SCALE
            )
    return result


def cast(mesh, tag, x, y):
    """The first viewport was 1344 x 840. Probe the actual pixel centre."""
    eye, target, fov = tag
    axis = np.subtract(target, eye)
    axis /= np.linalg.norm(axis)
    right = np.cross(axis, [0, 1, 0])
    right /= np.linalg.norm(right)
    ray = (
        axis
        + ((x + 0.5 - 672) * right + (420 - y - 0.5) * np.cross(right, axis))
        * np.tan(np.deg2rad(fov / 2))
        / 420
    )
    a, b, c = mesh.transpose(1, 0, 2) / SCALE
    v, w, q = b - a, c - a, eye - a
    left = np.cross(ray, w)
    cross = np.cross(q, v)

    def dot(u, v):
        return (u * v).sum(axis=1)

    denominator = dot(left, v)
    denominator[np.abs(denominator) < 1e-13] = np.nan
    u = dot(left, q) / denominator
    t = dot(cross, ray) / denominator
    return np.flatnonzero(
        (u >= 0) & (t >= 0) & (u + t <= 1) & (dot(cross, w) / denominator > 0)
    )


class LifeVerge(unittest.TestCase):
    def setUp(self):
        self.t = capture(Path(self.enterContext(tempfile.TemporaryDirectory())))

    def test_old_sky_pixels_hit_only_the_intended_return(self):
        t = self.t
        before = t.p.copy()
        close(t)
        after = panels(t)
        np.testing.assert_array_equal(t.p, before)
        self.assertEqual(
            {i: len(v) for i, v in after.items()},
            {1802: 2, 1803: 3, 17: 1, 149: 1, 722: 1},
        )
        self.assertFalse(t.courses)
        deck = (
            [239.783431, -1.913767, -171.053882],
            [239.773431, -3.533767, -171.113882],
            48,
        )
        road = (
            [241.543002, -2.215818, -170.916142],
            [240.343002, -3.575818, -171.776142],
            52,
        )
        grass = (
            [239.971739, -1.945147, -171.635958],
            [239.961739, -3.565147, -171.695958],
            48,
        )
        for pose, x, y, owner in (
            (deck, 599, 592, 1803),
            (deck, 834, 620, 17),
            (deck, 849, 562, 17),
            (road, 321, 764, 722),
            (road, 388, 735, 722),
            (grass, 458, 809, 1803),
        ):
            self.assertFalse(len(cast(before, pose, x, y)))
            self.assertEqual(
                [i for i, v in after.items() if len(cast(v, pose, x, y))], [owner]
            )

    def test_native_chords_cover_both_changes_of_order_without_overlap(self):
        t = self.t
        close(t)
        patches = panels(t)
        result = np.vstack(list(patches.values()))
        normal = np.cross(result[:, 1] - result[:, 0], result[:, 2] - result[:, 0])
        self.assertTrue(normal.any(1).all())
        self.assertFalse(normal[:, 1].any())
        profile = sh.polygons(np.vstack([patches[1802], patches[1803][:2]])[:, :, :2])
        cover = sh.union_all(profile)
        self.assertEqual(cover.area, sh.area(profile).sum())
        original = dict(zip(t.order, t.p, strict=True))
        first = original[1807][2]
        left = np.array([first, original[1807][1], *original[1803][[1, 0]]])
        right = np.array([first, *original[1751][:2]])
        x = np.arange(left[0, 0], left[-1, 0] + 1)
        heights = [np.interp(x, *ring[:, :2].T) for ring in [left, right]]
        self.assertLess(np.max(np.abs(heights[0] - heights[1])), 2)
        sections = sh.linestrings(np.stack([np.c_[x, h] for h in heights], axis=1))
        self.assertTrue(sh.covers(cover.buffer(1e-7), sections).all())
        for key in [17, 149, 722]:
            side = patches[key][0]
            end = 759 if key != 722 else 810
            points = np.vstack([original[key], original[end]])
            self.assertTrue(all(tuple(q) in set(map(tuple, points)) for q in side))

    def test_reject_an_existing_wall_even_from_a_different_parent(self):
        t = self.t
        close(t)
        patch = panels(t)[17]
        t = capture(Path(self.enterContext(tempfile.TemporaryDirectory())), patch)
        with self.assertRaisesRegex(Unbound, "existing upright"):
            close(t)
        self.assertFalse(t.commands())

    def test_reject_changed_stair_paint_source_owner_and_double_application(self):
        t = self.t
        for field, index in (
            (t.p, (0, 0, 1)),
            (t.parent, -1),
            (t.paint, (5, 7)),
            (t.order, 6),
        ):
            old = field[index]
            field[index] += 1
            with self.assertRaises(Unbound):
                close(t)
            field[index] = old
            self.assertFalse(t.commands())
        t.reserved.add(PAGE)
        with self.assertRaises(Unbound):
            close(t)
        t.reserved.clear()
        close(t)
        with self.assertRaises(Unbound):
            close(t)
