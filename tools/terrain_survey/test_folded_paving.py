# SPDX-License-Identifier: GPL-3.0-only
import unittest
from collections import Counter
from contextlib import chdir
from copy import deepcopy

import numpy as np
from folded_paving import ENGINE, bind, inputs, originals, projection, read, replay


class FoldedPaving(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.kit = projection()
        cls.atlas = read(ENGINE / "content/campus/atlas.json")
        cls.source = inputs()
        cls.points = originals(cls.kit, cls.source, cls.atlas)
        cls.targets = replay(cls.kit, cls.source, cls.points)

    def test_against_the_signed_contact_archive(self):
        # Archive indices are before district cuts. Only assembly may
        # resolve them against the current active page and count.
        addresses = {}
        with chdir(ENGINE):
            for key, kind, triangles in self.kit["archive"](self.atlas, (-1600, 1600, -1152, 832)):
                if kind != "wall-ground":
                    continue
                for face, row in enumerate(triangles):
                    address = tuple(row.ravel())
                    if address in self.targets:
                        self.assertNotIn(address, addresses)
                        addresses[address] = (key, face)
        self.assertEqual(set(addresses), set(self.targets))
        per_page = Counter(key for key, _ in addresses.values())
        self.assertEqual((len(self.targets), len(per_page)), (68, 30))
        self.assertNotIn("surface.wall-ground.-16.3", per_page)  # retired Dingying
        self.assertEqual(per_page["surface.wall-ground.21.-9"], 6)
        self.assertEqual(sorted(i for key, i in addresses.values() if key == "surface.wall-ground.1.12"), [5, 6])
        for cm, (key, index) in addresses.items():
            if key == "surface.wall-ground.19.14":
                self.assertEqual((index, self.targets[cm]), (0, ["1788d937ae56a7fd", 10, 396]))
        self.assertEqual(per_page["surface.wall-ground.19.14"], 1)

    def test_preserve_original_half_centimetre_tie_and_invisible_donors(self):
        self.assertIn((-38000, -371, 18250, -37140, -393, 18280, -37140, -417, 18280), self.targets)
        self.assertNotIn((-38000, -371, 18250, -37140, -393, 18280, -37140, -418, 18280), self.targets)
        for face in (142, 521):
            self.assertEqual(sum(row[0] == "47e72438f3984a44" and row[2] == face
                                 for row in self.targets.values()), 1)

    def test_no_real_wall_or_changed_paving(self):
        wall = self.points.copy()
        wall[0, 0, ::2] = wall[0, 1, ::2]
        with self.assertRaisesRegex(ValueError, "not a folded"):
            replay(self.kit, self.source, wall)
        moved = self.points.copy()
        moved[0, 0, 1] += .001
        with self.assertRaisesRegex(ValueError, "obstacle tape"):
            replay(self.kit, self.source, moved)
        stale = deepcopy(self.source)
        stale["donors"][0][-1] += 100
        with self.assertRaisesRegex(ValueError, "corners"):
            originals(self.kit, stale, self.atlas)

    def test_no_duplicate_contact_or_replacement_of_the_east_approach(self):
        east = next(k for k, v in self.targets.items() if v == ["1788d937ae56a7fd", 10, 396])
        old = ["surface.wall-ground.19.14", 1, "wall-ground", False]
        owner = ["surface.eastapproach-walk.19.14", 1, "eastapproach-walk", True]
        triangles = np.array([east, east], "<f4")/100
        with self.assertRaisesRegex(ValueError, "duplicated folded"):
            bind(self.source, self.targets, [old, old], triangles)
        with self.assertRaisesRegex(ValueError, "east approach owner"):
            bind(self.source, self.targets, [old, owner], triangles)
