# SPDX-License-Identifier: MIT
import unittest
import numpy as np
from .source import panels, pairs, navigation, shipped


def quad(y, reverse=False, width=2., ink=b'abc'):
    points = np.array([[0., y, 0.], [width, y, 0.], [width, y, 3.], [0., y, 3.]])
    return [(points[t[::-1] if reverse else t], ink, i) for i, t in enumerate(([0, 1, 2], [0, 2, 3]))]


class Walls(unittest.TestCase):
    def test_full_sheet(self):
        for invalid in (quad(0)[:1], quad(0)*2, quad(0)[:1]*2, quad(0, width=.7),
                        quad(0)[:1]+quad(0, True)[1:]):
            self.assertFalse(list(panels(invalid)))
        self.assertEqual(len(list(panels(quad(0)))), 1)

    def test_pairs(self):
        def pair(other):
            return list(pairs(list(panels(quad(0)+other))))
        self.assertAlmostEqual(pair(quad(.18, True))[0][-1], .18)
        self.assertFalse(pair(quad(.01, True)))  # trim
        self.assertFalse(pair(quad(.9, True)))
        self.assertFalse(pair(quad(.18)))  # same winding
        self.assertFalse(pair(quad(.18, True, ink=b'def')))
        self.assertFalse(pair(quad(.18, True, width=1.95)))  # incomplete overlap
        self.assertFalse(pair(quad(.18, True)+quad(.3, True)))  # ambiguous partners

    def test_ds01(self):
        frame = [0, 0, 0, .001, .001, .001]
        face = np.zeros((1, 3, 14), dtype='u1')
        face[0, 1, 4:6] = [0, 10]
        self.assertEqual(list(shipped([[3, 0, *frame]], face, frame).values()), [(0, 0)])
        self.assertEqual(list(shipped([[6, 0, *frame]], face.repeat(2, axis=0), frame).values()), [None])
        face[0, :, 9] = 70
        self.assertFalse(shipped([[3, 0, *frame]], face, frame))  # glazing

    def test_layout_requires_exact_nonambiguous_match(self):
        floor = dict(id='upper', z=2, poly=[[0, 0], [1, 0], [0, 1]])
        site = dict(placement={}, walls=[], floors=[[2, floor['poly'], []], [1, floor['poly'], []]])
        source = dict(placement={}, walls=[], floors=[floor])
        result = navigation(source, site)
        self.assertEqual([f[0] for f in result['floors']], ['upper', None])
        source['floors'].append(dict(floor, id='other'))
        self.assertIsNone(navigation(source, site)['floors'][0][0])
