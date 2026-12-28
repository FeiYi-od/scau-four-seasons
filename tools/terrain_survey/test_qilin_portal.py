# SPDX-License-Identifier: GPL-3.0-only
"""Guard the original lip, both side returns and the sampled support."""

import unittest

import numpy as np
from qilin_portal import LIP, profile, samples


class QilinPortal(unittest.TestCase):
    def test_approach_anchors_and_bearing_do_not_move(self):
        north = [435200, -12012, -190000]
        south = [436900, -12037, -183000]
        foot = [434700, -12444, -190700]
        mm = np.array([[north, south, LIP[0]], [LIP[1], LIP[2], LIP[3]], [LIP[4], LIP[1], foot]])
        new = profile(mm)
        np.testing.assert_array_equal(new[:, :, ::2], mm[:, :, ::2])
        np.testing.assert_array_equal(
            new[:, :, 1], [[-12012, -12037, -12040], [-11998, -12032, -12032], [-12044, -11998, -12444]]
        )
        with self.assertRaisesRegex(ValueError, "approach corner"):
            profile(mm[1:])
        with self.assertRaisesRegex(ValueError, "missing Qilin lip"):
            profile(mm[:2])

    def test_support_is_evaluated_only_inside_its_own_road_face(self):
        face = np.array([[[436.1, -12.032, -186.5], [439.5, -12.019, -187.6], [438.8, -12.024, -189.7]]])
        self.assertEqual(samples(np.array([[438, -188]]), face).tolist(), [-1203])
        with self.assertRaisesRegex(ValueError, "left its source"):
            samples(np.array([[436, -188]]), face)
