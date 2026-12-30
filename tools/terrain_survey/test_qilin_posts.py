# SPDX-License-Identifier: GPL-3.0-only
"""Replay the two 54 entrance piers on the post-fan half-mm lattice."""

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import shapely as sh
from game_relief import FACES
from ground_rims import inspect_scene
from qilin_posts import DONORS, FRONT, SIDES, WINDOW, columns, footing, panels, section
from rim_geometry import SCALE, Unbound
from survey import write


def fixture(root):
    a = [2241600, -25840, -1071200]
    b = [2240092, -25872, -1071304]
    c = [2241600, -26124, -1070600]
    d = [2241600, -25412, -1072000]
    e = [2247000, -25688, -1071000]
    f = [2253000, -24936, -1072000]
    g = [2252000, -25056, -1071728]
    h = [2250948, -25724, -1070380]
    j = [2248856, -25592, -1071000]
    turf = [
        [a, b, c],
        [b, [2239976, -26596, -1069592], c],
        [d, b, a],
        [d, [2240000, -25736, -1071560], b],
        [a, e, f],
        [f, e, g],
        [[2247984, -25768, -1070640], h, j],
        [h, g, j],
        [j, g, e],
    ]

    def side(x, y, u, v):
        return [[x, y, u], [x, y, v], [x, -16136, v]]

    posts = [
        side(2240444, -25736, -1071652, -1070712),
        side(2241124, -25736, -1070716, -1071656),
        side(2249684, -25332, -1071668, -1070728),
        side(2250364, -25332, -1070728, -1071668),
        [
            [2240444, -25737, -1070712],
            [2241124, -25737, -1070714],
            [2241124, -16137, -1070714],
        ],
        [
            [2249684, -25333, -1070726],
            [2250364, -25333, -1070728],
            [2250364, -16137, -1070728],
        ],
    ]
    faces = np.zeros(15, dtype=FACES)
    faces["p"] = np.asarray(turf[:1] + posts[:4] + turf[1:] + posts[4:]) / SCALE
    side_ids, front_ids = [3434, 3436, 3438, 3440], [153, 157]
    faces["face"] = [22, *side_ids, 22, 27, 27, *([28] * 5), *front_ids]
    faces["ink"] = [153, 183, 97, 4]
    faces["ink"][[1, 2, 3, 4, 13, 14]] = [226, 221, 208, 0]
    faces.tofile(root / "visible.bin")
    np.tile(faces["ink"], (1, 3)).tofile(root / "corners.bin")
    children = [5156, 5158, 5159, 5172, 5176, 5178, 5182, 5185]
    ordinals = [22, *side_ids, *children, *front_ids]
    np.asarray(ordinals, "<u4").tofile(root / "ordinals.u32")
    write(
        root / "visible.json", [[*SIDES, 0, 5942, 4876, 13], [*FRONT, 1, 4870, 210, 2]]
    )
    write(
        root / "fragment-frames.json",
        {
            "frames": [
                [4876, 1124, -5, -552, 0.002, 5766, False],
                [210, 1129, -9, -535, 0.0005, 210, False],
            ]
        },
    )


def capture():
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        fixture(root)
        window = [sh.box(*np.ravel(WINDOW))]
        _, _, raw_hits, raw = inspect_scene(root, window)
        rows, frames, (hits,), data = inspect_scene(root, window, uprights=DONORS)
        for name, values in data.items():
            np.testing.assert_array_equal(raw[name][raw_hits[0]], values[hits])
    p = np.rint(data["p"].astype(float) * SCALE).astype("i8")
    data["p"] = p
    return SimpleNamespace(
        **data,
        rows=rows,
        frames=frames,
        normal=np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
        paint=data["ink"],
        colour=data["ink"][:, :4].copy().view(">u4").ravel(),
        reserved=set(),
        patches={},
        zones=sh.STRtree([]),
        check=lambda v: v[:, 1],
    ), hits


class QilinPosts(unittest.TestCase):
    def test_all_six_planes_and_both_one_mm_corners_reach_the_grass(self):
        tape, hits = capture()
        source = tape.p.copy()
        self.assertEqual(len(hits), 9)
        for post, expected in zip(
            columns(tape), [[-26120, -26096], [-25660, -25612]], strict=True
        ):
            self.assertFalse(set(post).intersection(hits))
            edges = source[list(post), :2]
            foot = footing(edges, [section(tape, hits, x) for x in edges])
            np.testing.assert_array_equal(foot, expected)
        records = panels(tape, hits)
        self.assertEqual(len(records), 10)
        self.assertEqual(sum(len(x[2]) for x in records), 16)
        upper = set()
        for (line, _), owner, patch, _ in records:
            f = tape.frames[tape.chunk[owner]]
            points = patch * round(f[4] * SCALE) + np.array(f[1:4]) * SCALE
            normal = np.cross(points[:, 1] - points[:, 0], points[:, 2] - points[:, 0])
            self.assertFalse(normal[:, 1].any())
            self.assertTrue((np.linalg.norm(normal, axis=1) > 0).all())
            xz = np.reshape(line, (2, 2))
            corners = points.reshape(-1, 3)
            ends = [corners[(corners[:, ::2] == v).all(1), 1].min() for v in xz]
            if max(corners[:, 1]) > -17000:
                self.assertEqual(np.abs(xz[0] - xz[1]).tolist(), [0, 2])
                self.assertEqual(
                    set(corners[corners[:, 1] > -17000, 1]), {-16136, -16137}
                )
                self.assertEqual(
                    sorted(ends), [source[owner, 0, 1], source[owner, 0, 1] + 1]
                )
                self.assertEqual(
                    np.sign(normal[:, 0]).tolist(),
                    [1, 1] if tape.parent[owner] == 153 else [-1, -1],
                )
                upper.add(int(tape.parent[owner]))
                continue
            top = np.column_stack([xz[:, 0], np.full(2, source[owner, 0, 1]), xz[:, 1]])
            profile = section(tape, hits, top)
            floor = np.interp(profile[:, 0], [0, 1], ends)
            self.assertTrue((floor <= profile[:, 1] - 2).all())
        self.assertEqual(upper, {153, 157})
        np.testing.assert_array_equal(tape.p, source)

    def test_changed_ink_broken_grass_and_second_cover_are_rejected(self):
        for change in (
            "paint",
            "missing",
            "duplicate",
            "foreign",
            "shift",
            "reserved",
            "bed",
        ):
            with self.subTest(change=change):
                t, h = capture()
                i = columns(t)[0][0]
                if change == "paint":
                    t.paint[i, 0] -= 1
                if change == "missing":
                    h = h[1:]
                if change == "duplicate":
                    h = h + h
                if change == "foreign":
                    t.parent[h[0]] = 99
                if change == "shift":
                    t.p[i, 0, 1] += 4
                if change == "bed":
                    t.check = lambda v: v[:, 1] + 81
                if change == "reserved":
                    t.zones = sh.STRtree([sh.box(*np.ravel(WINDOW))])
                with self.assertRaises(Unbound):
                    panels(t, h)
