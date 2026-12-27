# SPDX-License-Identifier: GPL-3.0-only
"""Original levels on the two sides of service way 858352688.0."""

import unittest
from hashlib import sha256

import numpy as np
from game_relief import packed
from ningyin_bed import closed
from ningyin_verge import CHUNK, DETAIL, FIRST, PAGE, east, projection, retain, stone


class NingyinVerge(unittest.TestCase):
    def setUp(self):
        # Actual pavement corners from 363, 47/15 and 49/6 in half mm.
        self.top = np.array(
            [
                [-1303400, 5686, -701800],
                [-1301600, 5372, -695600],
                [-1306000, 6384, -714800],
            ]
        )
        self.north = np.array(
            [
                [-1304400, 6015, -708400],
                [-1306000, 6384, -714800],
                [-1303800, 5844, -705200],
            ]
        )
        self.south = np.array(
            [
                [-1303800, 5844, -705200],
                [-1301600, 5372, -695600],
                [-1303000, 5673, -702000],
            ]
        )
        self.patch = stone(self.top, self.north, self.south)
        local = self.patch - [-656000, 9000, -359000]
        self.row = [363, local[0].ravel().tolist(), local.ravel().tolist()]
        self.spec = {"fans": [[PAGE, CHUNK, FIRST, 4551, 4553, 40, [], [self.row]]]}

    def test_shared_course_has_no_new_top_and_both_returns_face_the_lower_side(self):
        top, north, south = self.patch
        np.testing.assert_array_equal(top * 2, self.top)
        np.testing.assert_array_equal(north[[0, 2]] * 2, self.north[1:])
        np.testing.assert_array_equal(south[[2, 1]] * 2, self.south[:2])
        np.testing.assert_array_equal(north[[1, 2]], south[[0, 2]])
        np.testing.assert_array_equal(north[1] - north[2], [0, 17, 0])
        for a, b, c in (north, south):
            self.assertEqual(np.cross(b - a, c - a).tolist(), [81600, 0, -18700])
        self.north[2, 1] += 1
        with self.assertRaisesRegex(ValueError, "unmatched"):
            stone(self.top, self.north, self.south)

    def test_only_a_complete_ring_can_move_beneath_the_original_west_walk(self):
        # Face 2587 and its five neighbours. The lower bank at 2720 mm
        # is present, but not among the six corners moved here.
        ring = np.array(
            [
                [-658500, 3158, -353500],
                [-658625, 2720, -353375],
                [-658750, 3164, -353250],
                [-658625, 3149, -353125],
                [-658500, 3135, -353000],
                [-658250, 3129, -353250],
            ]
        )
        center = [-658500, 3146, -353250]
        p = np.array(
            [
                [center, v, w]
                for v, w in zip(ring, np.roll(ring, -1, axis=0), strict=True)
            ]
        )
        shifts = np.array([[3 * i, -16] for i in range(6)])
        np.testing.assert_array_equal(closed(p, shifts), [center])
        with self.assertRaisesRegex(ValueError, "incomplete"):
            closed(p, shifts[:-1])
        with self.assertRaisesRegex(ValueError, "unbounded"):
            closed(p, np.vstack([shifts, shifts[-1:]]))
        shifts[-1, 1] = -15
        with self.assertRaisesRegex(ValueError, "incomplete"):
            closed(p, shifts)

    def test_signed_retention_is_idempotent_and_preserves_other_courses(self):
        courses = [[DETAIL, [49, 51]]]
        report = {}
        retain({}, [], courses, report)
        self.assertEqual((courses, report), ([[DETAIL, [49, 51]]], {}))
        edits = []
        for _ in range(2):
            retain(self.spec, edits, courses, report)
            self.assertEqual(courses, [[DETAIL, [47, 49, 51]]])
            self.assertEqual(report["detail"], 3)
            self.assertEqual(
                report["stamp"], sha256(packed([edits, courses])).hexdigest()
            )
            self.assertEqual(
                [report[k] for k in ("blocks", "parents", "faces")], [1, 1, 2]
            )
            self.assertEqual(edits[0][:6], [DETAIL, 47, 13605, 326, 350, 500])
            sides = np.array(edits[0][6][0][3]).reshape(2, 3, 3)
            np.testing.assert_array_equal(sides[0, 1] - sides[0, 2], [0, 5, 0])
        edits[0][6][0][3][0] += 1
        with self.assertRaisesRegex(ValueError, "occupied"):
            retain(self.spec, edits, courses, report)
        conflict = [[DETAIL, 47, 13605, 326, 350, 500, [[15, 15, 1, []]]]]
        with self.assertRaisesRegex(ValueError, "unbound"):
            retain(self.spec, conflict, courses, report)
        self.row[2][-2] += 1
        with self.assertRaisesRegex(ValueError, "unbound"):
            retain(self.spec, [], courses, report)

    def test_only_the_east_aperture_is_added_and_existing_weld_is_retained(self):
        source = {
            120: [
                [-652700, 3216, -359200],
                [-651900, 2311, -356000],
                [-651200, 2913, -354400],
            ],
            121: [
                [-651900, 2311, -356000],
                [-651200, 2848, -352800],
                [-651200, 2913, -354400],
            ],
            122: [
                [-651200, 2848, -352800],
                [-650500, 2715, -349600],
                [-650500, 2737, -350400],
            ],
            123: [
                [-650500, 2715, -349600],
                [-649800, 2566, -346400],
                [-650500, 2737, -350400],
            ],
            3799: [
                [-653470, 3299, -361000],
                [-649800, 2570, -346400],
                [-652700, 3220, -359200],
            ],
        }
        v = {i: np.array(q) for i, q in source.items()}

        def grade(p):
            np.testing.assert_allclose(p[:, ::2], [[-651.9, -356], [-651.68, -354.4]])
            return np.array([3.058, 2.969])

        before = {i: [q] for i, q in v.items()}
        edit = east(v, grade)
        a, _ = projection(before)
        b, overlap = projection({**before, **edit})
        self.assertEqual((a - b).area, 0)
        self.assertAlmostEqual((b - a).area, 480000)
        self.assertEqual(overlap, 0)
        self.assertEqual(len(edit[3799]), 7)
        np.testing.assert_array_equal(np.array(edit[3799][0])[[2, 0]], v[3799][[2, 0]])
        np.testing.assert_array_equal(edit[120][0][1], [-651900, 3053, -356000])
        self.assertEqual(v[120][1, 1], 2311)
        v[3799][2, 1] += 1
        with self.assertRaisesRegex(ValueError, "weld"):
            east(v, grade)


if __name__ == "__main__":
    unittest.main()
