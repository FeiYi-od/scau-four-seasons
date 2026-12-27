# SPDX-License-Identifier: GPL-3.0-only
"""Regression fixtures at original post-fan addresses in half-mm coordinates."""

import unittest
from itertools import pairwise
from types import SimpleNamespace

import numpy as np
import shapely as sh
from profile_courses import (
    ASPHALT,
    CATALOGUE,
    EAST,
    EXCLUSIVE,
    STONE,
    edges,
    plan,
    profile,
    shapes,
)
from rim_geometry import SCALE, Unbound
from survey import read


def junction():
    # Yuehan Road. A half-mm stone edge crosses a 2 mm asphalt
    # chain twice. Both changes of height order must remain reversible.
    p = np.array(
        [
            [
                [-1172600, -3401, 210400],
                [-1172800, -3699, 222000],
                [-1172400, -3402, 210400],
            ],
            [
                [-1172800, -3720, 222000],
                [-1172700, -3528, 216200],
                [-1175000, -3496, 215200],
            ],
            [
                [-1172700, -3528, 216200],
                [-1172600, -3412, 210400],
                [-1175000, -3496, 215200],
            ],
        ]
    )
    colours = np.array([STONE, ASPHALT, ASPHALT], ">u4")
    return SimpleNamespace(
        p=p,
        colour=colours,
        paint=np.tile(colours.view("u1").reshape(-1, 4), (1, 3)),
        chunk=np.array([0, 1, 1]),
        parent=np.array([3, 425, 426]),
        rows=[
            ["4fb5bdf122a17c2c", 25, 1, 660, 14, 15],
            ["fa82de589876b8ce", 8, 0, 3088, 431, 671],
        ],
        frames=[
            [14, -588, -2, 102, 0.0005, 16, False],
            [431, -612, 2, 112, 0.002, 675, False],
        ],
        normal=np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]),
        zones=sh.STRtree([]),
        reserved=set(),
        patches={},
        check=lambda points: points[:, 1],
    )


class ProfileCourses(unittest.TestCase):
    def test_no_repeated_or_exclusive_sources(self):
        ledger = read(CATALOGUE)["courses"]
        self.assertTrue(ledger)
        self.assertEqual(ledger, sorted(ledger))
        self.assertEqual(len(ledger), len({tuple(r[3]) for r in ledger}))
        for (page, k, parent, line, stamp), window in zip(
            ledger, shapes(), strict=True
        ):
            self.assertNotIn((page, k), EXCLUSIVE)
            self.assertGreaterEqual(parent, 0)
            self.assertRegex(stamp, "^[0-9a-f]{16}$")
            self.assertTrue(
                window.contains(sh.LineString(np.array(line).reshape(2, 2)))
            )

    def test_assemble_from_both_real_heights_after_an_unrelated_regrade(self):
        t = junction()
        entry = next(
            e
            for e in read(CATALOGUE)["courses"]
            if e[:3] == ["4fb5bdf122a17c2c", 25, 3]
        )
        original = t.p.copy()
        # Reordering the capture must have no geometric effect.
        _, owner, sheet = plan(t, [2, 1, 0], entry[3], entry)
        self.assertEqual(owner, 0)
        self.assertEqual(len(sheet), 8)
        np.testing.assert_array_equal(t.p, original)
        old = sheet + np.array(t.frames[0][1:4]) * SCALE
        n = np.cross(old[:, 1] - old[:, 0], old[:, 2] - old[:, 0])
        self.assertFalse(n[:, 1].any())
        self.assertTrue(np.all(n[:, 0] * n[0, 0] > 0))
        wanted = sh.make_valid(
            sh.Polygon(np.vstack([t.p[0, :2], t.p[1, 0], t.p[2, :2]])[:, [2, 1]])
        )
        panels = sh.polygons(old[:, :, [2, 1]])
        actual = sh.union_all(panels)
        self.assertAlmostEqual(wanted.difference(actual).area, 0)
        self.assertAlmostEqual(actual.area, sh.area(panels).sum())
        t.p[:, :, 1] += 8
        _, _, moved = plan(t, [0, 1, 2], entry[3], entry)
        np.testing.assert_array_equal(moved, sheet + [0, 8, 0])
        t.p[1, 0, 1] -= 4
        with self.assertRaisesRegex(Unbound, "heights"):
            plan(t, [0, 1, 2], entry[3], entry)

    def test_reject_gaps_duplicate_donors_water_and_prior_claims(self):
        t = junction()
        line = t.p[0, :2, ::2].ravel().tolist()
        for ids in ([0, 1], [0, 1, 1, 2], [0, 2], [1, 2]):
            with self.subTest(ids=ids), self.assertRaises(Unbound):
                edges(t, ids, line)
        for action in (
            "wet",
            "raised",
            "reserved",
            "claimed",
            "hidden",
            "detached",
            "replaced",
        ):
            t = junction()
            entry = plan(t, [0, 1, 2], line)[0]
            if action == "wet":

                def wet(points):
                    raise Unbound("water")

                t.check = wet
            elif action == "raised":
                t.check = lambda points: points[:, 1] + 81
            elif action == "reserved":
                t.reserved.add(t.rows[1][0])
            elif action == "claimed":
                t.patches[0] = {0: [1]}
            elif action == "hidden":
                t.frames[0][-1] = True
            elif action == "detached":
                t.p[2, 0, 1] += 4
            else:
                t.parent[2] += 1
            with self.subTest(action=action), self.assertRaises(Unbound):
                plan(t, [0, 1, 2], line, entry)

    def test_chaohu_midpoint_half_step_never_rounds_the_chord(self):
        key = ("50be594b8b6b083f", 19, 39)
        a = np.array([[-851000, -1186, -358000], [-849000, -765, -348800]])
        b = np.array(
            [
                [-849000, -769, -348800],
                [-850000, -1015, -353400],
                [-851000, -1193, -358000],
            ]
        )
        pieces = np.stack([b[:-1], b[1:]], axis=1)
        chain, patch = profile(key, a, pieces, 1)
        self.assertEqual(len(patch), 3)
        self.assertEqual(
            {tuple(v) for v in patch.reshape(-1, 3)},
            {tuple(v) for v in np.vstack((a, b))},
        )
        polygon = sh.Polygon(np.vstack([a, chain])[:, [2, 1]])
        self.assertTrue(sh.union_all(sh.polygons(patch[:, :, [2, 1]])).equals(polygon))
        with self.assertRaisesRegex(Unbound, "heights"):
            profile((key[0], 19, 38), a, pieces, 1)

    def test_last_turf_edge_is_clipped_without_widening_the_stone(self):
        chord = np.array([[2241600, -27168, -1064000], [2230000, -27939, -1064000]])

        def bank(x, y):
            return [x, y, -1064000]

        lip = np.array(
            [
                bank(*q)
                for q in [
                    (2238000, -27432),
                    (2239000, -27364),
                    (2240000, -27300),
                    (2241000, -27220),
                    (2241252, -27204),
                    (2241500, -27184),
                    (2241752, -27168),
                ]
            ]
        )
        pieces = np.array(
            [[bank(2230000, -27956), bank(2238000, -27428)], *pairwise(lip)]
        )
        chain, triangles = profile(EAST, chord, pieces, 1)
        self.assertEqual(chain[-1].tolist(), bank(2241600, -27178))
        self.assertEqual(chain[1:3, 1].tolist(), [-27428, -27432])
        self.assertTrue((triangles[:, :, 2] == -1064000).all())
        self.assertEqual(triangles[:, :, 0].max(), 2241600)
        surface = sh.Polygon(np.vstack([chord, chain])[:, :2])
        parts = sh.polygons(triangles[:, :, :2])
        self.assertTrue(surface.equals(sh.union_all(parts)))
        self.assertAlmostEqual(surface.area, sh.area(parts).sum())
        pieces[1, 0, 1] -= 4
        with self.assertRaisesRegex(Unbound, "step"):
            profile(EAST, chord, pieces, 1)


if __name__ == "__main__":
    unittest.main()
