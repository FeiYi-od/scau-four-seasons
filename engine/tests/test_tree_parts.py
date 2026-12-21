# SPDX-License-Identifier: MIT
from pathlib import Path
import sys
import unittest

import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/inspection/library'))
from tree_parts import prototype, footprint, Mesh


class Twig:
    def __init__(self,nudge=0,shade=1,reverse=False):
        self.nudge,self.shade,self.reverse=nudge,shade,reverse

    def pieces(self,index):
        x=np.array([[0.,0,0],[1.,.2,0],[1.,.2,1],[1.5,.45,.3]])
        x[0,1]=self.nudge
        n=np.tile([0.,1,0],(4,1))
        c=np.full((4,3),float(self.shade))
        groups=[np.array([[0,1,2]]),np.array([[2,1,3]])]
        for f in (groups[::-1] if self.reverse else groups):
            if self.reverse:
                # Different local indexing, same ordered triangles.
                yield x[::-1],n[::-1],c[::-1],3-f
            else:
                yield x,n,c,f


class BranchBake(unittest.TestCase):
    def test_shared_stations_private_paint(self):
        a,p,c=prototype(Twig(),0)
        b,q,d=prototype(Twig(shade=.42,reverse=True),0)
        self.assertEqual(a,b)
        np.testing.assert_array_equal(p,q)
        self.assertFalse(np.allclose(c,d))
        self.assertNotEqual(a,prototype(Twig(nudge=.01),0)[0])
        panels=footprint(p)
        self.assertEqual(len(panels),3)
        for uv,quad,order in panels:
            self.assertTrue(np.isfinite(uv).all() and uv.min()>=0 and uv.max()<=1)
            self.assertEqual(quad.shape,(4,3))
            self.assertEqual(sorted(order),[0,1])

    def test_reject_an_unrelated_container(self):
        with self.assertRaises(ValueError):
            Mesh(bytes(100))


if __name__=='__main__':
    unittest.main()
