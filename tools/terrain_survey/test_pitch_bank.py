# SPDX-License-Identifier: GPL-3.0-only
"""Small fixtures for the signed contact and native sidewalk edge contracts."""

from types import SimpleNamespace
import unittest

import numpy as np

from entrance_bake import merge_ground
from fan_returns import bind, restore
from ground_edges import GRASS, PAVING, SCALE, returns
from pitch_bank import RECEIPT, pin_edge
from survey import read


class ContactSignature(unittest.TestCase):
    def test_only_complete_dry_stamp_admits_deep_changes(self):
        rows = read(RECEIPT)["nodes"]
        self.assertEqual(len(rows), 87)
        site = SimpleNamespace(meta={"frame": {"cols": 1601}}, grid=np.zeros(1601 * 993, dtype="<i2"))
        for k, old, _ in rows:
            site.grid[k] = old
        water = bytearray((len(site.grid) + 7) // 8)
        cuts = bytearray(len(water))

        def merge(changes=rows, bank=True):
            return merge_ground(site, changes, set(), water, cuts, bank=bank)

        self.assertEqual(merge(), rows)
        with self.assertRaisesRegex(ValueError, "unbound deep cut"):
            merge(bank=False)
        k, old, new = rows[0]
        for bad in (rows[1:], [[k, old, new + 1]] + rows[1:]):
            with self.assertRaisesRegex(ValueError, "incomplete or changed"):
                merge(bad)
        site.grid[k] += 1
        with self.assertRaisesRegex(ValueError, "stale"):
            merge()
        site.grid[k] = old
        for mask, bit in [(water, k), (cuts, k - k // 1601 - 1601)]:
            mask[bit >> 3] = 1 << (bit & 7)
            with self.assertRaisesRegex(ValueError, "water or cutout"):
                merge()
            mask[bit >> 3] = 0


class SideSignature(unittest.TestCase):
    # Grass edge along +Z. The original steep face, pinned child, and
    # opposing paving are expressed in millimetres.
    raw = np.array([[0, 0, 0], [0, 0, 1000], [1000, 3100, 0]])
    child = np.array([[0, 0, 0], [0, 0, 1000], [500, 90, 0]])
    stone = np.array([[0, 38, 1000], [0, 40, 0], [-1000, 41, 0]])

    def owners(self, parent=None, patch=None):
        old = self.raw if parent is None else parent
        new = self.child if patch is None else patch
        cmds = {("page", 3, 12): (0, old.ravel().tolist(), new.ravel().tolist())}
        faces = {"p": np.array([self.raw]) * .001}
        up = np.zeros(1, dtype=bool)
        found = bind(cmds, [["page", 3, 1]], [[1, 0, 0, 0, .001]], np.array([1]),
                     np.array([12]), faces, np.array([0]), up, SCALE)
        self.assertTrue(up[0])
        return found

    def test_pinned_order_and_height(self):
        for side in range(3):
            mesh = np.array([self.stone, np.roll(self.child, 1, axis=0)])
            parent = np.roll(self.raw, side, axis=0)
            pin_edge(mesh, parent, side)
            np.testing.assert_array_equal(mesh[0], np.roll(self.child, side, axis=0))
        for point in [(0, 0), (1, 1), (1, 2), (2, 1)]:
            stale = self.child.copy()
            stale[point] += 2000
            with self.assertRaisesRegex(ValueError, "lost its inspected"):
                self.owners(patch=stale)
        with self.assertRaisesRegex(ValueError, "lost its inspected"):
            self.owners(parent=self.raw + 1)

    def test_exactly_one_return_no_duplicate_uprights(self):
        def join(i=0, j=3, upright=False, opposite=PAVING[0], locked=False, occupied=False):
            return restore(self.owners(), np.array([0, 1]), np.array([self.raw, self.stone]) * 2,
                           np.array([i]), np.array([j]), np.array([upright]), np.array([2, 2]),
                           np.array([True, locked]), np.array([GRASS[0], opposite]), {0: None} if occupied else {},
                           lambda p: np.zeros(p.shape[:2]), returns, GRASS[0], PAVING[0])

        np.testing.assert_array_equal(join(), [[3, -38, -40]])
        np.testing.assert_array_equal(join(i=3, j=0), join())
        for args in ({"i": 1}, {"upright": True}, {"opposite": PAVING[1]}, {"locked": True}, {"occupied": True}):
            with self.assertRaisesRegex(ValueError, "fan curb|two owners"):
                join(**args)
