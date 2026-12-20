# SPDX-License-Identifier: MIT
"""Local geometry and ordered-corner checks, without any proprietary assets."""
import unittest
import numpy as np

from approach import match,tops


class Approach(unittest.TestCase):
    def test_landing_grade_and_orientation(self):
        raw=np.array([[0,0,0],[0,0,.6],[.6,0,.6]])
        original=raw+[[.0002,.121,.0002],[-.0002,.144,.0002],[.0005,.112,.0003]]
        self.assertEqual(match(raw,original[None]),(0,.0005,.144))
        self.assertIsNone(match(raw,original[None,::-1]))
        self.assertIsNone(match(raw,(original+[.003,0,0])[None]))
        self.assertIsNone(match(raw,(original+[0,.45,0])[None]))
        with self.assertRaisesRegex(ValueError,"Ambiguous"):
            match(raw,np.stack([original,original]))

    def test_do_not_collapse_vertical_thickness(self):
        raw=np.array([[0,0,0],[0,-.30,0],[.6,-.30,0]])
        wrong=raw.copy()
        wrong[0,1]=-.2
        self.assertIsNone(match(raw,wrong[None]))
        self.assertEqual(match(raw,np.stack([wrong,raw]))[0],1)

    def test_sample_both_sides_of_a_joint(self):
        strips=np.array([[[0.,0.,0.],[0.,1.,1.],[1.,0.,1.]],
                         [[0.,1.,1.],[1.,1.,2.],[1.,0.,1.]]])
        x=np.array([.1,.2,.9,1.5])
        y=np.array([.1,.4,.8])
        z=tops(np.concatenate([strips,strips-[0,0,.1]]),x,y)
        np.testing.assert_allclose(z[:,:3],y[:,None]+x[:3])
        self.assertTrue(np.isneginf(z[:,3]).all())


if __name__=="__main__":
    unittest.main()
