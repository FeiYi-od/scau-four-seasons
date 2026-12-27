# SPDX-License-Identifier: GPL-3.0-only
"""Grass faces remain addressable and continuous across Huashan paving."""

import unittest
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
from types import SimpleNamespace

import numpy as np

from game_relief import FACES
from paved_walks import cuts, install, joint, millimetres, read_faces, settle, split
from review_plantings import overlap
from soil_patch import SoilPatch
from survey import read


def square(lo, hi, y):
    a, b, c, d = [lo, y, lo], [lo, y, hi], [hi, y, hi], [hi, y, lo]
    return np.array([[a, b, c], [a, c, d]], dtype=float)


def source(mesh):
    v = np.zeros(2, dtype=FACES)
    v["p"] = mesh
    v["ink"] = [153, 183, 97, 4]
    v["face"] = [4, 9]
    surface = SimpleNamespace(
        v=v, ordinal=np.array([4, 21]), chunks=np.array([0, 0]),
        frames=[[20, 0, 0, 0, .002, 22, False]], repairs=defaultdict(list),
    )
    surface.local = lambda key, xyz: SoilPatch.local(surface, key, xyz)
    block = ["lawn", 6, 0, 804, 20]
    old = millimetres(mesh).tobytes()
    digest = sha256(old + v["ink"].tobytes() + old).hexdigest()
    return surface, [block + [2]], [{"block": block, "faces": [4, 21], "sha256": digest}]


class PavedWalks(unittest.TestCase):
    def test_two_sided_cut_joins_and_preserves_draped_ordinal(self):
        surface, blocks, groups = source(square(0, 4, .08))
        rows, old = read_faces(surface, blocks, groups, set(), set())
        path = square(1.4, 2.6, 0)
        mesh, parent = split(old, path, 0)
        revised = settle(old, mesh, path, lambda p: p[:, 1] * 0, [])
        lo, hi = [0, -1, 0], [4, 1, 4]
        self.assertGreater(overlap(path, old, lo, hi)["aboveM2"], 1.43)
        self.assertLessEqual(overlap(path, revised, lo, hi)["highestM"], -.01)

        def seam(i):
            pts = millimetres(revised[parent == i]).reshape(-1, 3)
            return {tuple(v) for v in pts if v[0] == v[2]}

        self.assertEqual(seam(0), seam(1))
        self.assertGreater(len(seam(0)), 2)
        self.assertIn((0, 80, 0), seam(0))
        self.assertIn((4000, 80, 4000), seam(1))
        install(surface, rows, revised, parent)
        self.assertEqual([row[0] for row in surface.repairs[0]], [4, 21])
        for row in surface.repairs[0]:
            self.assertEqual(len(row[2]) % 18, 9)
        with self.assertRaisesRegex(ValueError, "different assembled"):
            read_faces(surface, blocks, groups, set(), set())

    def test_no_implicit_authority_to_edit_adjoining_surfaces(self):
        surface, blocks, groups = source(square(0, 4, 0))
        for flags, pages in [({1}, set()), (set(), {"lawn"})]:
            with self.assertRaises(ValueError):
                read_faces(surface, blocks, groups, flags, pages)
        surface.v["ink"][1, 3] = 5
        with self.assertRaisesRegex(ValueError, "material"):
            read_faces(surface, blocks, groups, set(), set())
        surface.v["ink"][1, 3] = 4
        surface.v["p"][1, 1, 1] += .002
        with self.assertRaisesRegex(ValueError, "assembled"):
            read_faces(surface, blocks, groups, set(), set())
        self.assertFalse(surface.repairs)

    def test_no_edge_split_across_an_unverified_level_change(self):
        source = square(0, 4, .08)
        source[1, :, 1] -= .65
        with self.assertRaisesRegex(ValueError, "discontinuous"):
            cuts(source, square(1.4, 2.6, 0), 0)
        corners = [[0, 0], [4000, 4000]]
        joined = joint(source, corners, lambda p: np.zeros(len(p)))
        np.testing.assert_allclose(joined[0, [0, 2]], joined[1, [0, 1]])
        with self.assertRaisesRegex(ValueError, "split lawn"):
            joint(joined, corners, lambda p: np.zeros(len(p)))

    def test_east_lawn_preserves_the_kerb_and_shares_one_new_inner_edge(self):
        from court_lawn import partition

        # b3405fd77b75ca5d / 16 / 63, 65, 23 and 4 after the original cut.
        # Only the four free ends below the path may change on this boundary.
        a = [-1163.7, .275, -295.4]
        b = [-1166.3, .167, -293.4]
        c = [-1165.4, .225, -291.1]
        d = [-1162, .294, -290.8]
        e = [-1160.5, .328, -290.7]
        v = np.array([[a, b, c], [c, d, a], [[-1160.7, .701, -296.5], d, e],
                      [e, [-1157.2, .412, -290.2], [-1155.1, .736, -292.7]]])

        def grade(p):
            return .5 + .03 * (p[:, 2] + 292)

        mesh, parents, locked = partition(v, grade)
        self.assertTrue(np.all(np.bincount(parents) % 2 == 1))
        self.assertIn(tuple(a), map(tuple, locked))
        self.assertIn(tuple(b), map(tuple, locked))
        self.assertNotIn(tuple(c), map(tuple, locked))

        def common(i):
            pts = millimetres(mesh[parents == i]).reshape(-1, 3)
            x, z = pts[:, 0] + 1163700, pts[:, 2] + 295400
            return set(map(tuple, pts[abs(43 * x + 17 * z) <= 31]))

        self.assertEqual(common(0), common(1))
        self.assertGreater(len(common(0)), 3)
        with self.assertRaisesRegex(ValueError, "different d03 cut boundary"):
            partition(v[:-1], grade)

    def test_the_eight_observations_have_disjoint_signed_parents(self):
        plan = read(Path(__file__).with_name("paved_walks.json"))
        keys = set()
        for rec in plan["walks"]:
            self.assertTrue(rec["peakMM"] > 0 and rec["parts"])
            for name, asset in rec["parts"].items():
                self.assertTrue(name.startswith(asset + "-"))
                self.assertEqual(len(bytes.fromhex(plan["sources"][asset]["sha256"])), 32)
            for group in rec["soil"]:
                self.assertEqual(group["block"][2], 0)
                for ordinal in group["faces"]:
                    key = (*group["block"][:2], ordinal)
                    self.assertNotIn(key, keys)
                    keys.add(key)
        lawn = {(*part["block"][:2], face) for part in plan["courtLawn"] for face in part["faces"]}
        self.assertEqual(len(lawn), 66)
        for face in (56, 59):
            self.assertIn(("b3405fd77b75ca5d", 16, face), lawn)
        self.assertEqual(len(plan["walks"]), 8)
        self.assertEqual(len(keys), 124)
        self.assertIn(("f3acedfbd25e5231", 16, 1311), keys)


if __name__ == "__main__":
    unittest.main()
