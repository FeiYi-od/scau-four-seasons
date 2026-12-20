# SPDX-License-Identifier: MIT
"""Tire, door, travel and triangulation checks for the electric pair."""
from pathlib import Path
import unittest

import numpy as np

from scripts.inspection.series.clearance import prove, solve, sweep


class ContinuousEnvelope(unittest.TestCase):
    def test_steering_math_includes_intermediate_angles_and_both_extrema(self):
        # Axle coordinate x', rolling coordinate z'. A finite set of poses
        # bounds the optimum from above. The derivatives are bounded by |p|.
        pts=np.random.default_rng(309).uniform(-.58,.58,(96,3))
        w,r,h=.124,.356,.072
        x,y,z=pts.T[:,:,None]
        y=np.maximum(0,abs(y)-h)
        for lock in (0.,.08,.725):
            a=np.linspace(-lock,lock,2049)
            xn=np.abs(x*np.cos(a)-z*np.sin(a))
            zn=z*np.cos(a)+x*np.sin(a)
            sample=np.min(np.maximum(xn-w,np.hypot(zn,y)-r),axis=1)
            d=sweep(pts,w,r,lock,h)
            self.assertTrue(np.all(d<=sample+1e-8))
            self.assertTrue(np.all(sample-d<lock/2048+1e-8))
            np.testing.assert_allclose(d,sweep(-pts,w,r,lock,h))

    def test_triangle_interior_can_intrude_when_all_corners_clear(self):
        faces=np.array([[[-.45,.42,-.5],[.45,.42,-.5],[0.,.42,.5]]])
        spec=(.124,.356,.725,.072)
        self.assertGreater(sweep(faces,*spec).min(),.006)
        distance,witness=prove(faces,*spec,goal=.006)
        self.assertLess(distance,.006)
        self.assertIsNotNone(witness)
        lifted=faces+[0.,.015,0.]
        distance,witness=prove(lifted,*spec,goal=.006)
        self.assertGreaterEqual(distance,.006)
        self.assertIsNone(witness)

    def test_eight_actual_corners_include_steering_stroke_and_door_arc(self):
        root=Path(__file__).resolve().parents[1]
        for key in ('so7','cove'):
            with self.subTest(model=key):
                options=dict(models=root/'public/models',report=False,goal=.006)
                self.assertEqual(solve(root/'content/vehicles',key,**options),[])
                # Deliberately reinstall the long-travel strut. This must
                # flag wheel-to-body contact in these particular shells.
                bad=solve(root/'content/vehicles',key,stroke=.155,**options)
                self.assertEqual({item[0] for item in bad},
                                 {'wheelFL','wheelFR','wheelRL','wheelRR'})


if __name__=='__main__':
    unittest.main()
