# SPDX-License-Identifier: MIT
"""Small synthetic checks for the offline witness code, independent of the survey."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import numpy as np
import shapely as sh

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/campus'))
import mark_inventory as audit


def patch_at(x, y, z, width=3., depth=.15):
    a, b, c, d = [x,y,z], [x+width,y,z], [x+width,y,z+depth], [x,y,z+depth]
    return np.array([[a,b,c],[a,c,d]],dtype=float)


class PaintTests(unittest.TestCase):
    def test_source_edge_not_corner_or_nearby_layer(self):
        q = np.concatenate([patch_at(0,0,0),patch_at(3,0,.15),patch_at(0,.0001,0)])
        self.assertEqual(list(audit.components(q,list(range(6)))),[[0,1],[2,3],[4,5]])

    def test_binding_requires_exact_order_and_unique_frame_address(self):
        source = patch_at(0,.05,0).astype('f4')
        ink = np.full(2,audit.STRIPE)
        src = (source,ink,[('a',),('b',)])
        q = np.rint(source/.001).astype('i2')
        frame = (np.zeros((2,3)),np.full(2,.001),ink,[('first',),('second',)])
        result = audit.bind(src,(q,*frame))
        self.assertEqual(result[-1],frame[-1])
        with self.assertRaisesRegex(ValueError,'Unmatched'):
            audit.bind(src,(q[:,::-1],*frame))
        q[1] = q[0]
        with self.assertRaisesRegex(ValueError,'Ambiguous'):
            audit.bind(src,(q,*frame))

    def test_column_records_underside_without_treating_it_as_support(self):
        tri = np.concatenate([patch_at(0,1,0),patch_at(0,-.3,0)])
        hits, *_ = audit.columns(tri,[(i,) for i in range(4)],np.array([[1.,1.06,.1],[5.,1.,.2]]))
        self.assertEqual(hits,[[(60.,1),(1360.,3)],[]])

    def test_lateral_and_vertical_vetoes(self):
        def run(road, dry=lambda x,z:0, extra=(), mark=None):
            t = patch_at(0,.08,0) if mark is None else mark
            addr = [(i,) for i in range(len(road))]
            hits, tree, ids = audit.columns(road,addr,t.mean(1))
            paving = audit.Pavement(road,tree,ids,addr,hits)
            return audit.inspect({},t,dry,paving,sh.STRtree(extra),[],{})
        road = patch_at(-1,0,-1,5,2)
        with patch.object(audit,'crossing',return_value=[]):
            self.assertEqual(run(road),'review only')
            self.assertEqual(run(road,extra=[sh.box(2.9,0,3.1,1)]),'another level')
            self.assertEqual(run(road,dry=lambda x,z:.03),'road grid disparity')
            self.assertEqual(run(road,mark=patch_at(0,.08,0,.23)),'fragment')
            self.assertEqual(run(patch_at(0,0,0)),'edge or incomplete coverage')
            self.assertEqual(run(np.concatenate((road,road))),'edge or incomplete coverage')
        with patch.object(audit,'crossing',return_value=[('post',)]):
            self.assertEqual(run(road),'check nearby geometry')


if __name__=='__main__':
    unittest.main()
