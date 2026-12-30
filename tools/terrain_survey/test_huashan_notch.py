# SPDX-License-Identifier: GPL-3.0-only
"""Signed shore and grass at the retired Huashan 2 entry."""

import unittest
from collections import defaultdict
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import shapely as sh

from game_relief import FACES
from huashan_notch import rejoin, restore
from soil_patch import SoilPatch
from survey import read


# Original lowered courses, world millimetres. The two indentation
# vertices belong to the retired stair, not the stone edge.
LAWN = np.array([
    [[-1194800, -3470, -326000], [-1191900, -4650, -328800], [-1193700, -5202, -331000]],
    [[-1194400, -5200, -330900], [-1198500, -5200, -330300], [-1194415, -5194, -330600]],
    [[-1194800, -3470, -326000], [-1193795, -5192, -330570], [-1194415, -5194, -330600]],
])
STONE = np.array([[-1198500, -4872, -330300], [-1193700, -4874, -331000], [-1198500, -4884, -330800]])
A, K, E = LAWN[0]
_, F, C = LAWN[1]
B = [-1189000, -5224, -331600]
L = [-1196010, -4715, -329020]
SLOPE = np.array([[K, B, E], [A, C, L], [C, F, L], [F, A, L],
                  [A, [-1191700, -4338, -327100], K], [[-1198100, -4151, -326800], A, F]])
FINE = np.array([[-1189000, -4896, -331600], [-1193700, -4865.5, -331200], [-1193700, -4873.5, -331000]])


def grade(points):
    # Cross-section at x=-1194. The installed test uses the entire field.
    return np.interp(points[:, 2], [-332, -330, -328, -326], [-4.8, -4.76, -4.58, -3.98])


class HuashanNotch(unittest.TestCase):
    def test_exact_recovery_preserves_the_apron_and_fills_both_parts_of_the_notch(self):
        grass = restore(LAWN, STONE)
        np.testing.assert_array_equal(grass[0], LAWN[0])
        old = sh.union_all(sh.polygons(np.concatenate((LAWN, [STONE]))[:, :, ::2]))
        fixed = sh.polygons(np.concatenate((grass, [STONE]))[:, :, ::2])
        joined = sh.union_all(fixed)
        self.assertEqual(joined.area, sum(sh.area(fixed)))
        self.assertEqual(old.difference(joined).area, 0)
        self.assertAlmostEqual(joined.difference(old).area / 1e6, .239245724, places=8)
        for probe in [(-1194020, -330800), (-1194297.4, -328285)]:
            self.assertFalse(old.covers(sh.Point(probe)))
            self.assertTrue(joined.contains(sh.Point(probe)))

    def test_signed_parent_guard_and_retired_stair(self):
        recipe = read(Path(__file__).with_name("paved_walks.json"))["lakeNotch"]
        v = np.zeros(12, dtype=FACES)
        v["p"][:11] = np.concatenate((LAWN, SLOPE, [STONE, FINE])) * .001
        v["ink"][:9] = [153, 183, 97, 4]
        v["ink"][9:11] = [181, 173, 153, 0]
        keys = [135, 459, 460, 136, 461, 612, 613, 122, 138, 415, 5, 528]
        surface = SimpleNamespace(v=v, ordinal=np.array(keys), chunks=np.array([0]*10 + [1, 0]),
                                  frames=[[602, -1176, -2, -315, .001, 614, False],
                                          [289, -1191, -2, -329, .0005, 289, False]], repairs=defaultdict(list))
        surface.local = lambda k, p: SoilPatch.local(surface, k, p)
        blocks = [recipe["soil"]["block"] + [11], recipe["neighbour"]["block"] + [1]]
        with self.assertRaisesRegex(ValueError, "still has a stair"):
            rejoin(surface, blocks, set(), set(), recipe, grade)
        self.assertFalse(surface.repairs)
        surface.ordinal[-1] = 100
        rejoin(surface, blocks, set(), set(), recipe, grade)
        self.assertEqual(list(surface.repairs), [0])  # fine-band stone is read-only
        patches = {face: np.reshape(data, (-1, 3, 3)) + [-1176000, -2000, -315000]
                   for face, _, data in surface.repairs[0]}
        self.assertEqual(set(patches), set(keys[:10]))
        np.testing.assert_array_equal(patches[415][0], STONE)
        old = np.concatenate((restore(LAWN, STONE), SLOPE))
        new = np.concatenate([p for k, p in patches.items() if k != 415])
        normals = np.cross(new[:, 1] - new[:, 0], new[:, 2] - new[:, 0])
        self.assertEqual(np.count_nonzero(normals[:, 1] == 0), 4)
        sheet = sh.polygons(new[normals[:, 1] > 0][:, :, ::2])
        union = sh.union_all(sheet)
        self.assertEqual(sh.area(sheet).sum(), union.area)
        self.assertTrue(union.equals(sh.union_all(sh.polygons(old[:, :, ::2]))))
        # Both long outer shoulders share their original 3D edges with
        # neighbouring grass. Match each edge, including the high crest.
        for mesh in [old, new]:
            edges = {(tuple(a), tuple(b)) for tri in mesh for a, b in zip(tri, np.roll(tri, -1, axis=0))}
            for a, b in [(A, SLOPE[4, 1]), (SLOPE[4, 1], K), (K, B), (F, SLOPE[5, 0]), (SLOPE[5, 0], A)]:
                self.assertIn((tuple(a), tuple(b)), edges)


if __name__ == "__main__":
    unittest.main()
