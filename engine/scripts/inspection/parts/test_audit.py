# SPDX-License-Identifier: MIT
"""Small fixtures for false-positive rejection, independent of map files."""
from unittest import TestCase
from unittest.mock import patch

import numpy as np

from . import audit
from .targets import islands


class TraceTests(TestCase):
    def setUp(self):
        self.rgb = np.array([[12, 45, 67]], 'u1')
        self.small = np.array([[[0, 0, 0], [.02, 0, 0], [0, .01, 0]]])
        self.q = np.rint(self.small * 1000).astype('<i2')

    def run_web(self, source, delivered, ink=None):
        grid = (np.zeros(3), np.full(3, .001), np.sort(audit.paint(delivered, self.rgb if ink is None else ink)),
                np.sort(audit.shape(delivered)))
        return audit.web('hs', grid, source, source, self.rgb, 'opaque')

    def test_winding_and_colour_are_not_deletions(self):
        for order in ([1, 2, 0], [2, 1, 0], [0, 1, 2]):
            with self.subTest(order=order), self.assertRaisesRegex(ValueError, 'geometry-only site'):
                self.run_web(self.small, self.q[:, order], self.rgb + int(order[0] == 0))

    def test_equal_centroid_does_not_identify_triangle(self):
        moved = self.q.copy()
        moved[0, 0, 0] += 1
        moved[0, 1, 0] -= 1
        _, seen, rule, collapsed = self.run_web(self.small, moved)
        self.assertFalse(seen[0] or rule[0] or collapsed[0])

    def test_classify_span_protection_and_quantized_collapse_separately(self):
        for height in [.0003, .001]:
            source = np.array([[[0, 0, 0], [.6, 0, 0], [0, height, 0]]])
            q = np.rint(source * 1000).astype('<i2')
            _, seen, rule, collapsed = self.run_web(source, q if height == .001 else self.q)
            self.assertTrue(rule[0])  # small area, long span
            self.assertEqual(bool(seen[0]), height == .001)
            self.assertEqual(bool(collapsed[0]), height == .0003)

    def test_same_pigment_does_not_join_distinct_islands(self):
        p = np.concatenate([self.small, self.small[:, ::-1], self.small + .1, self.small])
        sizes = sorted(len(ii) for _, ii, *_ in islands(p, np.array([1, 1, 1, 2])))
        self.assertEqual(sizes, [1, 1, 2])

    def test_duplicate_paint_match_stops_audit(self):
        one = audit.paint(self.q, self.rgb)
        with self.assertRaisesRegex(ValueError, 'Ambiguous'):
            audit.lookup(np.repeat(one, 2), one)

    def test_downstream_reintroduced_face_is_not_a_deletion(self):
        frame = ('page', self.q[:, ::-1], np.zeros(3), np.full(3, .001),
                 np.repeat((self.rgb + 1)[:, None], 3, axis=1), np.zeros(1, 'u1'))
        with patch.object(audit, 'scene_frames', return_value=[frame]):
            with self.assertRaisesRegex(ValueError, 'WSP geometry-only'):
                audit.trace(None, [], [self.small, self.rgb, np.array([False]), np.array([0])], {})
