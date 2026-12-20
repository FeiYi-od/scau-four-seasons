# SPDX-License-Identifier: MIT
"""Unnamed synthetic fittings, negative evidence and supported sight lines."""
from unittest import TestCase

import numpy as np

from .basis import paint, shape
from .scan import classify, components, families
from .sight import standing


class ScanTests(TestCase):
    def setUp(self):
        self.world = np.array([[[0, 0, 0], [0, 1, 0], [1, 0, 0]],
                               [[1, 0, 0], [0, 1, 0], [1, 1, 0]],
                               [[1, 0, 0], [1, 1, 0], [1, 0, .5]],
                               [[.8, .6, 0], [.824, .6, .06], [.8, .6, .06]]])
        self.color = np.full((4, 3), 100, 'u1')

    def query(self, idx, reverse=False):
        q = np.rint(self.world[idx] * 1000).astype('<i2')
        c = self.color[idx].copy()
        if reverse:
            q[-1] = q[-1, ::-1]
            c[-1] += 1
        frame = np.zeros(3), np.full(3, .001), np.sort(paint(q, c)), np.sort(shape(q))
        return classify(self.world, self.world, self.color, frame)

    def test_omitted_parent_and_cut_assembly_do_not_trigger(self):
        self.assertEqual(self.query([0])[0], 'unanchored')
        self.assertEqual(self.query([0, 1, 3])[0], 'layout')
        self.assertEqual(self.query([0, 1, 2])[0], 'anchored')

    def test_uncertain_pigment_and_winding_do_not_trigger(self):
        status, _, missing, uncertain, _ = self.query([0, 1, 2, 3], True)
        self.assertEqual(status, 'intact')
        self.assertTrue(uncertain[-1])
        self.assertFalse(missing.any())

    def test_rotated_same_shape_islands_cluster_without_merging_materials(self):
        p = self.world[-1:] * 2
        q = np.concatenate([p, p[:, :, [2, 1, 0]] + 4, p])
        c = self.color[:3].copy()
        c[-1] += 1
        labels = components(q, c)
        self.assertEqual(len(np.unique(labels)), 3)
        result = families(q, labels, np.array([True, True, False]))
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]['islands'], 2)

    def test_neither_floorless_nor_obstructed_cameras(self):
        deck = np.array([[[-3, 0, -3], [3, 0, -3], [3, 0, 3]],
                         [[-3, 0, -3], [-3, 0, 3], [3, 0, 3]]])
        wall = np.array([[[1.05, 0, -3], [1.05, 2, -3], [1.05, 2, 3]]])
        target = np.array([0., 1., 0.])
        self.assertFalse(standing(wall, target, 0))
        self.assertEqual(len(standing(deck, target, 0)), 16)
        available = standing(np.concatenate([wall, deck]), target, 0)
        self.assertGreater(len(available), 0)
        self.assertTrue(all(abs(v['eye'][0] - 1.05) > .16 for v in available))
        self.assertTrue(all(v['eye'][1] == 1.6 for v in available))
