# SPDX-License-Identifier: GPL-3.0-only
import unittest
from copy import deepcopy
from hashlib import sha256
from types import SimpleNamespace

import numpy as np
from arena_chords import signed_panels, split_joins
from huijing_chords import EAST, PAGE, WEST
from rim_geometry import SCALE, Unbound

# Measured A-B-D with the two reverse edges on the same 1 mm grid.
# The first long edge occludes its neighbours, the second leaves a gap.
CASES = (
    (WEST[-1], {
        1740: [[6000, -568, -10700], [7566, -585, -11203], [7559, -585, -11216]],
        1742: [[6772, -577, -10981], [6000, -568, -10700], [6781, -577, -10956]],
        1743: [[6781, -577, -10956], [7559, -585, -11216], [7544, -585, -11262]],
    }),
    (EAST[0], {
        880: [[-22828, 401, -14191], [-23212, 406, -13694], [-22809, 401, -14162]],
        881: [[-23600, 410, -13200], [-23206, 406, -13681], [-23212, 406, -13694]],
        884: [[-22831, 401, -14197], [-23600, 410, -13200], [-22828, 401, -14191]],
    }),
)


class Chords(unittest.TestCase):
    def test_original_knuckle_closes_all_three_loose_edges(self):
        for joins, n in ((WEST, 10), (EAST, 22)):
            self.assertEqual(len(joins), n)
            self.assertEqual(len({j[0] for j in joins}), n)
        for join, rows in CASES:
            parent, _, left, right = join
            a, b = split_joins(rows, [join])[parent]
            self.assertEqual(a[1:], (b[0], b[2]))
            for key, tri in ((left, b), (right, a)):
                points = rows[key]
                self.assertEqual(points[points.index(tri[0]) - 1], tri[1])

    def test_both_road_edges_and_owner_must_be_unambiguous(self):
        for join, rows in CASES:
            with self.assertRaises(Unbound):
                split_joins(rows, [join, join])
            changed = deepcopy(rows)
            for p in changed[join[2]]:
                p[1] += 1
            with self.assertRaises(Unbound):
                split_joins(changed, [join])

    def test_reject_reused_ordinal_wrong_ink_or_height_with_same_outline(self):
        join, faces = CASES[0]
        frame = [1784, -248, -4, 596, 0.001]
        cells = np.asarray(list(faces.values()))
        keys = np.asarray(list(faces))
        source = sha256(np.column_stack((keys, cells.reshape(3, 9))).astype("<i4").tobytes()).hexdigest()
        tape = SimpleNamespace(
            rows=[[PAGE, 2, 0, 306, 1784, 3]],
            frames=[[*frame, 1790, False]],
            chunk=np.zeros(3, dtype=int),
            parent=keys.copy(),
            order=keys,
            paint=np.array([[121, 123, 119, 5] * 3] * 3),
            p=SCALE * np.asarray(frame[1:4]) + (SCALE * cells) // 1000,
        )

        def bind(t):
            return signed_panels(t, PAGE, 2, 306, frame, source, [join])

        self.assertEqual(bind(tape)[0][:3], (PAGE, 2, 1740))
        for field, key in (("parent", 1), ("paint", (2, 11)), ("p", (1, 0, 1))):
            altered = deepcopy(tape)
            getattr(altered, field)[key] += 1 if field != "p" else SCALE // 1000
            with self.assertRaises(Unbound):
                bind(altered)
