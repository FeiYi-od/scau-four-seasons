# SPDX-License-Identifier: GPL-3.0-only
"""No private capture required. Verify the Yuquan source and member rules."""

import unittest
from types import SimpleNamespace

import numpy as np
import yuquan_deck as y
from entrance_bake import merge_ground


class YuquanDeck(unittest.TestCase):
    def test_authored_crest_and_denied_approach(self):
        a, b = -1.184, -0.169
        self.assertAlmostEqual(y.profile(y.LENGTH * 0.43, a, b), a + 0.43 * (b - a) + 0.155)
        tri = np.array([[-436.6, -2.93, -201.4], [-441.2, -1.618, -201.7], [-441.3, -0.984, -199.1]])
        rows = np.array([tri, tri, tri + [0, 0, 48]])
        part = y.parts(rows, np.array([y.SLATE, [121, 123, 119, 5], y.SLATE]))
        self.assertEqual(part["slab"].tolist(), [True, False, False])
        self.assertFalse(any(m[1:].any() for m in part.values()))

    def test_shared_midpoints_on_full_width_end_walls(self):
        top = np.array(
            [
                [[-446.1, -1.166, -196.9], [-441.5, -1.166, -196.6], [-436.9, -1.090, -196.3]],
                [[-434.5, -0.21, -236.5], [-439.1, -0.175, -236.8], [-443.7, -0.158, -237.1]],
            ]
        )
        before = top.copy()
        y.close_ends(top)
        np.testing.assert_array_equal(top[:, ::2], before[:, ::2])
        np.testing.assert_allclose(top[:, 1, 1], [-1.128, -0.184])
        top[0, 1, 0] += 0.01
        with self.assertRaisesRegex(ValueError, "Displaced"):
            y.close_ends(top)

    def test_only_original_dry_nodes_in_the_two_approaches(self):
        f = {"x": -1600, "z": -1152, "cell": 2, "cols": 1601, "rows": 993}
        grid = np.zeros(1601 * 993, dtype=np.int16)
        for x, z, old, new in y.NODES:
            grid[(z + 1152) // 2 * 1601 + (x + 1600) // 2] = old
            self.assertTrue(0 < old - new <= 23)
        site = SimpleNamespace(meta={"frame": f}, grid=grid)
        changes = y.abutments(site)
        self.assertEqual(len(changes), 12)
        water = bytearray(grid.size // 8 + 1)
        cuts = bytearray(len(water))
        self.assertEqual(merge_ground(site, changes, set(), water, cuts), changes)
        first = changes[0][0]
        with self.assertRaisesRegex(ValueError, "conflicting"):
            merge_ground(site, changes, {first}, water, cuts)
        water[first >> 3] |= 1 << (first & 7)
        with self.assertRaisesRegex(ValueError, "water"):
            merge_ground(site, changes, set(), water, cuts)
        grid[first] += 1
        with self.assertRaisesRegex(ValueError, "approach"):
            y.abutments(site)

    def test_large_lifts_require_the_original_member_and_exact_y(self):
        page, chunk, frag, face = y.ANCHOR
        before = [0, 0, 0, 100, 0, 0, 0, 0, 100]
        after = before.copy()
        after[1] = 1082
        table = {tuple(y.ANCHOR): (0, 0, tuple(y.SLATE), tuple(before), tuple(after))}
        site = SimpleNamespace(
            blocks=[[page, chunk, 0, frag]],
            ids=[face],
            frames=[[0, 0, 0, 0, 0.001]],
            yuquan_changes=table,
            sample=lambda i, k: (before, y.SLATE),
        )
        part = {"source": y.SOURCE, "anchor": y.ANCHOR, "host": y.HOST}
        y.validate(site, 0, 0, part, y.SLATE, before, after)
        self.assertEqual(list(y.trim_table(site).values()), [[face * 65536 + 8192 + 2164]])
        for key in ["source", "anchor", "host"]:
            with self.assertRaisesRegex(ValueError, "Unsigned"):
                y.validate(site, 0, 0, {**part, key: "wrong"}, y.SLATE, before, after)
        after[1] += 1
        with self.assertRaisesRegex(ValueError, "Unsigned"):
            y.validate(site, 0, 0, part, y.SLATE, before, after)

    def test_missing_caps_or_existing_end_walls_cannot_receive_panels(self):
        rows = []
        for side in (-1, 1):
            for i in range(11):
                u, r = i * 3.9, side * 4.38
                x = round(y.X + (y.DX * u - y.DZ * r) / y.LENGTH, 1)
                z = round(y.Z + (y.DZ * u + y.DX * r) / y.LENGTH, 1)
                top = np.array([[x, 1, z], [x, 1, z + 0.2], [x + 0.2, 1, z + 0.2], [x + 0.2, 1, z]])
                low = top - [0, 0.784, 0]
                rows.extend((top[[0, 1, 2]], top[[0, 2, 3]], low[[2, 1, 0]], low[[3, 2, 0]]))
                if i not in (0, 1, 10):
                    for j in range(4):
                        k = (j + 1) % 4
                        rows.extend(([top[k], top[j], low[j]], [top[k], low[j], low[k]]))
        p = np.array(rows)
        panels = y.caps(p, p, np.ones(len(p), dtype=bool))
        self.assertEqual(len(panels), 48)
        existing = np.concatenate((p, [panels[0][0]]))
        for wrong in (p[1:], existing):
            with self.assertRaisesRegex(ValueError, "topology"):
                y.caps(wrong, wrong, np.ones(len(wrong), dtype=bool))
