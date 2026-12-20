# SPDX-License-Identifier: MIT
"""Synthetic authoring checks. No campus files, Blender or browser needed."""
import math
import unittest

import numpy as np

from scripts.inspection.fleet_audit import circles, pairs, rings
from scripts.inspection.street_cabin import divide
from scripts.inspection.street_vehicles import wheels


class FleetSurvey(unittest.TestCase):
    def test_tyre_votes_exclude_paving_and_partial_arcs(self):
        theta=np.arange(24)*math.pi/12
        rim=np.array([np.zeros_like(theta),np.sin(theta),np.cos(theta)]).T*.34
        centre=np.array([432.66,-12.24,-75.17])
        # Reversing alternate triangles must not cancel the ring's axis.
        fan=np.array([[rim[0],*rim[i:i+2]] for i in range(1,23)])
        fan[1::2]=fan[1::2,::-1]
        triangles=np.concatenate([fan,fan[:,:,[1,0,2]],np.zeros_like(fan)])+centre
        idx,c,n,r=circles(triangles)
        np.testing.assert_array_equal(idx,np.arange(len(fan)))
        np.testing.assert_allclose(c,np.tile(centre,(len(fan),1)),atol=1e-7)
        np.testing.assert_allclose(r,.34)
        def detect(count):
            return rings(dict(owner=np.full(count,-1),p=triangles[:count],
                              center=c[:count],r=r[:count],axis=n[:count]))
        self.assertEqual(len(detect(len(fan))),1)
        self.assertEqual(detect(11),[])

    def test_ring_pairs_must_belong_to_the_same_vehicle(self):
        c=np.array([[0,0,0],[0,0,2.6],[1.6,0,0],[1.6,0,2.6]])
        n=np.array([[-1,0,0],[-1,0,0],[1,0,0],[1,0,0]])
        side,axle=pairs(c,n,np.full(4,.34),np.array([8,8,8,9]))
        self.assertEqual(side.tolist(),[[0,1]])
        self.assertEqual(axle.tolist(),[[0,2]])

    def test_headlight_orients_pitch_even_when_reversed(self):
        for forward in (-1,1):
            p=[]
            for z in (-1.33,1.33):
                for x in (-.78,.78):
                    shift=np.array([x,forward*z*.029,z])
                    p.append(np.array([[0,0,-.06],[0,.36,0],[0,0,.06]])+shift)
            p.append(np.tile([.5,.54,forward*2.3],(3,1)))
            ink=np.array([0x242322]*4+[0x969da0])
            middle,yaw,pitch,_,base,track=wheels(np.array(p),ink,True,0x969da0)
            np.testing.assert_allclose(middle,0)
            self.assertAlmostEqual(math.cos(yaw),-forward)
            self.assertAlmostEqual(math.tan(pitch),.029)
            self.assertEqual((base,track),(2.66,1.56))
            with self.assertRaisesRegex(ValueError,'Missing tread or headlight'):
                wheels(np.array(p),ink,True,0xFFFFFF)
            with self.assertRaisesRegex(ValueError,'Left/right tyre'):
                wheels(np.array(p[1:]),ink[1:],True,0x969da0)

    def test_door_cut_preserves_area_normals_and_shared_edge(self):
        rows=np.array([[-1,-1,0,0,0,1],[1,-1,0,.6,0,.8],[1,1,0,0,0,1],[-1,1,0,0,0,1]],float)
        def area(p):
            xy=np.array(p)[:,:2]
            cross=xy[:,0]*np.roll(xy[:,1],-1)-xy[:,1]*np.roll(xy[:,0],-1)
            return cross.sum()*.5
        for sign in (-1,1):
            first,second=divide(rows,0,.25,sign)
            self.assertAlmostEqual(area(first)+area(second),area(rows))
            for q,d in [(first,sign),(second,-sign)]:
                a=np.array(q)
                self.assertTrue(np.all((a[:,0]-.25)*d>=0))
                np.testing.assert_allclose(np.linalg.norm(a[:,3:],axis=1),1)
            edges=lambda q:sorted(tuple(pt) for pt in q if pt[0]==.25)
            self.assertEqual(len(edges(first)),2)
            self.assertEqual(edges(first),edges(second))


if __name__=='__main__':
    unittest.main()
