# SPDX-License-Identifier: MIT
"""Fail fast if grade changes can deform a complete authored parent."""
import json
from pathlib import Path
import sys
import unittest

import numpy as np

BASE = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(BASE/'scripts'),str(BASE/'scripts/campus')]

from structures.parents import at, axes, center, classify, placement, surfaces
from common import DATUM

SOURCE = json.loads((BASE/'content/authoring/structures/backcourt.json').read_bytes())


class ParentPlacement(unittest.TestCase):
    def test_ownership(self):
        self.assertEqual([r['code'] for r in SOURCE['roots']],list('ABCDE'))
        self.assertEqual(len({name for r in SOURCE['roots'] for name in r['objects']}),112)
        self.assertTrue(all(r['sourceShift'] is not None for r in SOURCE['roots'][:4]))
        self.assertIsNone(SOURCE['roots'][4]['sourceShift'])
        for r in SOURCE['roots']:
            self.assertTrue(np.allclose((at(r,1,2)-center(r))@axes(r),[1,2]))
            t = np.array([[[0,0],[.01,.1],[1,1]],[[0,0],[.01,.1],[0,60]]])
            h = np.full((2,3),r['floor']-DATUM)
            self.assertEqual(classify(r,t,h).tolist(),[True,False])

    def test_only_foundations_extend(self):
        for root in SOURCE['roots']:
            grid = lambda x,z: 2+0.015*(x-root['center'][0])
            pose = placement(root,grid)
            self.assertGreaterEqual(pose['central'][0],.044)
            self.assertLessEqual(pose['central'][1],.181)
            self.assertAlmostEqual(root['floor']-DATUM+pose['translation'],pose['floor'])
            self.assertLessEqual(pose['foundation'],root['foundation']-DATUM+pose['translation']+.0001)
            with self.assertRaises(ValueError):
                placement(root,lambda x,z:x*3.)

    def test_tread_top_is_not_its_soffit(self):
        for root in SOURCE['roots']:
            ent = root['entry']
            start = ent['outer']
            w = ent['width']*.5
            top = root['floor']-DATUM-(ent['treads']-1)*ent['rise']
            t = np.asarray([[[-w,start],[w,start],[w,start+ent['run']]]]*2)
            heights = np.array([[top]*3,[top-.25]*3])
            slab,tread = surfaces(root,t,heights)
            self.assertFalse(slab.any())
            self.assertEqual(tread.tolist(),[True,False])


if __name__=='__main__':
    unittest.main()
