# SPDX-License-Identifier: MIT
"""Small floor plates that exercise the same route costs as the campus compiler."""
from pathlib import Path
import sys
import unittest

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/campus'))
from indoors import Floor,step_flank

def layout(points,w=7):
    return np.array(sorted((z*w+x)*16384+8192+cm for x,z,cm in points),dtype=np.int64)

class Landings(unittest.TestCase):
    def test_edges_are_local_and_directional(self):
        points=[(0,0,0),(1,0,0),(2,0,0),(3,0,14)]
        along_x,along_z=step_flank(layout(points),7)
        np.testing.assert_allclose(along_x,0.)
        np.testing.assert_allclose(along_z,[0,.065,.34,.34])
        z,x=step_flank(layout([(j,i,h) for i,j,h in points]),7)
        np.testing.assert_allclose(x,along_x)
        np.testing.assert_allclose(z,along_z)
    def test_clearance_above_and_below_is_independent(self):
        points=[(0,0,-100),(0,0,250),(1,0,-99),(1,0,264)]
        x,z=step_flank(layout(points),7)
        np.testing.assert_allclose(x,0.)
        np.testing.assert_allclose(z,[0,.34,0,.34])
    def test_do_not_wrap_at_the_raster_edge(self):
        np.testing.assert_allclose(step_flank(layout([(6,1,0),(0,2,14)]),7),0.)
    def test_riser_still_connects(self):
        points=[(0,0,0),(1,0,0),(0,1,14),(1,1,14)]
        floor=Floor.__new__(Floor)
        floor.id='two treads'
        floor.w=7
        floor.code=layout(points)
        floor.cost=np.ones(len(points))
        floor.xyz=np.array(points,dtype=float)
        floor.nodes=floor.xyz[:1]
        floor.search=cKDTree(floor.xyz)
        floor.graph()
        self.assertAlmostEqual(floor.graph3[0,1],.2*1.34)
        self.assertAlmostEqual(floor.graph3[0,2],np.hypot(.2,.14))
        self.assertEqual(len(floor.live),4)

if __name__=='__main__':unittest.main()
