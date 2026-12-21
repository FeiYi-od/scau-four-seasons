# SPDX-License-Identifier: MIT
"""The grass stencil follows actual path elevations and cutouts."""
from pathlib import Path
import sys
import unittest

import numpy as np
import shapely as sh

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/inspection/sitefit'))
from path_roots import APRON, outline


def panels(x,z,y=0.066):
    a,b,c,d = (x,y,z),(x+1,y,z),(x,y,z+1),(x+1,y,z+1)
    return [[a,c,b],[b,c,d]]


class Planting(unittest.TestCase):
    def test_preserve_island_and_grade_separation(self):
        p = np.array([t for x in range(3) for z in range(3) if (x,z)!=(1,1)
                      for t in panels(x,z)]+panels(1,1,2.)+panels(4,0,-.7))
        a, mask = outline(p,lambda q: np.zeros(len(q)))
        self.assertEqual(a.area,8)
        xy = np.array(mask['points']).reshape(-1,2)+mask['origin']
        faces = xy[np.array(mask['indices']).reshape(-1,3)]*.001
        region = sh.coverage_union_all(sh.polygons(faces))
        self.assertTrue(sh.contains_xy(region,1+APRON,1.5))
        self.assertFalse(sh.contains_xy(region,1.5,1.5))
        self.assertFalse(sh.contains_xy(region,4.5,.5))
        self.assertFalse(sh.contains_xy(region,3+APRON+.04,1.5))
        self.assertEqual(outline(p[::-1],lambda q: np.zeros(len(q)))[1],mask)

    def test_no_projection_on_unverified_high_spans(self):
        top, mask = outline(np.array(panels(-1000,-230,4)),lambda q: np.zeros(len(q)))
        self.assertTrue(top.is_empty)
        self.assertIsNone(mask)


if __name__=='__main__':
    unittest.main()
