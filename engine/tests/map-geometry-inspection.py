# SPDX-License-Identifier: MIT
"""CPU-only tests. Run with Python and NumPy, independent of a Blender install."""
from pathlib import Path
import runpy
import sys
import unittest

import numpy as np


root = Path(__file__).resolve().parents[1]/'scripts'/'inspection'
sys.path.insert(0, str(root))
lab = runpy.run_path(str(root/'map-geometry-eastlab.py'))
contact = runpy.run_path(str(root/'map-geometry-contacts.py'))


class LabTest(unittest.TestCase):
    def test_only_matching_triangles_survive(self):
        # A neighbouring triangle with the same centroid and bounding box
        # must not be removed, even if the selected faces surround it.
        tri = np.array([[770, 2, 541], [771, 2, 541], [770, 3, 541]], dtype='f4')
        altered = tri.copy()
        altered[0,0] += .2
        altered[1,0] -= .2
        old = np.stack([tri,altered,tri[::-1],tri+.02])
        ids, _ = lab['correspond'](old,np.array([tri+.003]),np.array([17]))
        self.assertEqual(ids.tolist(),[17,-1,17,-1])
        self.assertEqual(lab['spans']([('hash',8,np.arange(20,24))],ids),
                         [['hash',8,20,1],['hash',8,22,1]])

    def test_same_frame_and_exact_coordinate_order_for_contact(self):
        p = np.array([[[769,2,540],[770,2,540],[770,4,540]]],dtype='f8')
        old = np.concatenate([p,p[:,::-1],p+.004])
        hits = contact['source_matches'](old,p+.00045,np.array([.001]))
        self.assertEqual(hits.tolist(),[0,-1,-1])

    def test_pinned_prism_keeps_the_third_height_at_the_nearer_end(self):
        p = np.array([[[770,2,540],[771,2,540],[771,4,540]],
                      [[770,2,540],[770,4,540],[771,4,540]]],dtype='f8')
        w = contact['project'](p)
        q = contact['cm_face'](w)
        self.assertEqual(q.tolist(),[[77000,200,54000,77100,400,54000,77100,200,54000],
                                     [77000,200,54000,77000,400,54000,77100,400,54000]])


if __name__ == '__main__':
    unittest.main()
