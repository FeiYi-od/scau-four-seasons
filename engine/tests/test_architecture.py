# SPDX-License-Identifier: MIT
"""Independent compiler fixtures. No survey, map, model or GPU required."""
from pathlib import Path
import struct
import sys
import unittest
from unittest.mock import Mock

import numpy as np

SCRIPTS = Path(__file__).resolve().parents[1]/'scripts'
sys.path[:0] = [str(SCRIPTS),str(SCRIPTS/'campus')]

from inspection.shells import VERTEX
from structures.align import Claim,connected_panels
from structures.gallery import upper
from structures.balconies import galleries
from structures.layer import ordinary,pair,encode
from structures.probes import Column
from structures.source import FACE,identify


class Authoring(unittest.TestCase):
    def test_correspondence(self):
        old = np.zeros((4,3),VERTEX)
        old['xyz'][:,:,0] = [0,1,1]
        old['xyz'][2,:,0] = [1,2,1]
        old['kind'][3,:] = 6
        above = old[[2,0,3,1]].copy()
        above['xyz'][:,:,2] = 189
        self.assertEqual(identify(above,old).tolist(),[2,0,3,1])
        # One lost duplicate means no unambiguous original occurrence for it.
        self.assertEqual(identify(above[:3],old).tolist(),[2,-1,3])

    def test_window_edges(self):
        p = np.array([[[0,0,0],[2,0,0],[2,2,0]],[[0,2,0],[2,2,0],[0,0,0]],
                      [[0,2,0],[2,3,0],[2,4,0]],[[0,2,0],[2,2,0],[0,0,0]]],float)
        ink = np.zeros((4,4),'u1')
        ink[-1,0]=1
        c = connected_panels(p,ink,np.arange(4))
        self.assertEqual(c[0],c[1])
        self.assertEqual(len(set(c)),3)

    def test_wall(self):
        p = np.array([[[0,0,0],[2,0,0],[2,3,0]]],float)
        t = np.array([[1,1,6]])
        old = p[:,[1,2,0]].copy()
        r,f,y = pair(p,old,t)
        self.assertEqual((r.tolist(),f.tolist(),y.tolist()),([0],[0],[[1,6,1]]))
        old[0,:,0] += [.009,0,-.009]  # same centroid, different endpoints
        self.assertEqual(len(pair(p,old,t)[0]),0)
        with self.assertRaisesRegex(ValueError,'conflicting'):
            pair(np.repeat(p,2,axis=0),p,np.concatenate([t,t+1]))

    def test_stair_void(self):
        # Two caps next to an open stairwell. An occluded bottom face must
        # not become a separate floor. No triangles span the opening.
        p = np.array([[[0,3,0],[0,3,2],[1,3,0]],[[0,2,0],[0,2,2],[1,2,0]],
                      [[2,3,0],[2,3,2],[3,3,0]]],float)
        n = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        keep = upper(p,n,abs(n[:,1]),np.arange(3),[])
        self.assertEqual(keep.tolist(),[True,False,True])
        c = Column(np.array([[.2,.2],[1.5,.2],[2.2,.2]]),np.zeros(3))
        c.hit(p[keep],np.array([0,2]))
        self.assertEqual(c.ref.tolist(),[0,-1,2])

    def test_balcony(self):
        top = np.array([[0,3,0],[0,3,1.258],[13,3,0.]])
        underside = top[::-1]-[0,.18,0]
        guard = np.array([[0,3.015,0],[0,3.565,0],[3.39,3.565,0]])
        faces = np.stack([top,underside,guard,guard,guard+[0,3.15,0],guard+[0,0,5]])
        ink = np.array([[223,210,190,0]]*2+[[195,187,169,0]]*4,'u1')
        host = np.array([0,0,0,1,0,0])
        def test(p,owners):
            return galleries(p,ink,owners,np.zeros(2))
        plate = test(faces,host)
        self.assertEqual(np.flatnonzero(plate.top).tolist(),[0])
        self.assertEqual(np.flatnonzero(plate.components).tolist(),[0,1,2])
        # Different owner, only a matching centroid, or a duplicated soffit.
        host[1]=1
        self.assertFalse(test(faces,host).components.any())
        host[1]=0
        other = faces.copy()
        other[1,0,2] += .12
        other[1,1,2] -= .12
        self.assertFalse(test(other,host).components.any())
        other[1]=other[2]=underside
        ink[2]=ink[1]
        self.assertFalse(test(other,host).components.any())

    def test_gallery_page_join(self):
        # One level is split across 1 mm and 2 mm visual quantisation grids.
        # Converting the 1 mm render value to cm can raise one side by 1 cm.
        y = 4.52493603
        top = np.array([[[0,y,0],[0,y,1.258],[13,y,0.]],[[13,y,0.],[0,y,1.258],[13,y,1.258]]])
        p = np.concatenate([top,top[:,::-1]-[0,.18,0]])
        claim = Claim('walls','detail',np.arange(4),np.zeros(4,int),p[:,:,1])
        layer = Mock(audit={},notes={})
        faces = np.zeros(4,FACE)
        faces['p'],faces['ink'] = p,[223,210,190,0]
        layer.src.faces,layer.src.base = faces,np.zeros(1)
        layer.bind.side_effect = [np.zeros(4,int),np.ones(4,int)]
        visible = np.rint(p[:,:,1]*np.array([[1000],[500]]*2))/np.array([[1000],[500]]*2)
        self.assertEqual(np.rint(visible[:2,0]*100).tolist(),[453,452])
        layer.visual.return_value = visible.copy()
        layer.match.return_value = 0
        ordinary(layer,[claim],{},{},balconies=True)
        values = layer.match.call_args.args[2]
        proposal = layer.balconies.call_args.args[1]
        self.assertEqual(np.rint(values[:2,0]*100).tolist(),[452,452])
        np.testing.assert_array_equal(proposal[:,:,1],claim.target)

    def test_ranges(self):
        ids = np.array([9,8,10,20])
        values = np.repeat(ids[:,None],3,axis=1)
        c = (ids,values,np.array([1,1,2,2]))
        size,data = encode([c])
        self.assertEqual(size,[3,4])
        self.assertEqual(struct.unpack_from('<IHH',data),(8,2,1))
        self.assertEqual(np.frombuffer(data,'<i2',offset=24).tolist(),[8]*3+[9]*3+[10]*3+[20]*3)
        with self.assertRaisesRegex(ValueError,'assigned twice'):
            encode([c,c])


if __name__=='__main__':
    unittest.main()
