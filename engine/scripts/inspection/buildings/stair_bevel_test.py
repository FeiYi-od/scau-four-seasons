# SPDX-License-Identifier: GPL-3.0-only
"""Lips are Y up. Include a whole box and a flight without closed sides."""
from pathlib import Path
import sys
import unittest
import numpy as np
if __package__:
    from .stair_bevel import bevel
else:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from stair_bevel import bevel


class TestNosing(unittest.TestCase):
    def setUp(self):
        self.box = np.array([[0,0,0],[3.2,0,0],[0,0,.29],[3.2,0,.29],
                             [0,-.18,0],[3.2,-.18,0],[0,-.18,.29],[3.2,-.18,.29]])
        self.faces = self.box[[[1,0,2],[2,3,1],[4,0,1],[4,1,5],
                               [4,6,2],[4,2,0],[5,1,3],[5,3,7],
                               [6,7,3],[6,3,2],[4,5,7],[4,7,6]]]
        self.line = (self.box[0],self.box[1],[0,1])

    def test_sides(self):
        for t in (self.faces, self.faces[:4]):
            for run,drop in ((.02,.02),(.04,.04),(.06,.06)):
                q,parent,w = bevel(t,[self.line],run,drop)
                self.assertTrue(np.all(w>=-1e-9))
                self.assertTrue(np.allclose(w.sum(2),1))
                p = w @ t[parent]
                self.assertTrue(np.allclose(q[:,:,[0,2]],p[:,:,[0,2]]))
                y = np.where(p[:,:,1]==0, np.clip((p[:,:,2]-run)*drop/run,-drop,0),p[:,:,1])
                self.assertTrue(np.allclose(q[:,:,1],y))
                n = np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
                self.assertTrue(np.all(np.linalg.norm(n,axis=1)>1e-8))
                self.assertAlmostEqual(n[n[:,1]>0,1].sum()/2,3.2*.29)
                if len(t)==12:
                    edges={}
                    for a,b,c in q.round(8):
                        for l,r in [(a,b),(b,c),(c,a)]:
                            edge=tuple(sorted([tuple(l),tuple(r)]))
                            edges[edge]=edges.get(edge,0)+1
                    self.assertEqual(set(edges.values()),{2})
                # Unselected source corners and unrelated rear/bottom remain identical.
                for i in range(8,len(t)):
                    np.testing.assert_array_equal(q[parent==i],t[i:i+1])

    def test_mismatch(self):
        left,right,_ = self.line
        for edges in ([], [self.line]*2, [(left,right,[0,-1])],
                      [(left,right,[1,0])], [(left,right+[0,0,.2],[0,1])]):
            with self.assertRaises(ValueError):
                bevel(self.faces,edges)
        with self.assertRaises(ValueError):
            bevel(self.faces[:2],[self.line])
        with self.assertRaises(ValueError):
            bevel(self.faces,[self.line],run=.01,drop=.05)

if __name__=='__main__':
    unittest.main()
