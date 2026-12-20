# SPDX-License-Identifier: MIT
import unittest
import numpy as np
from .lineage import unique_faces, runs, world_columns, wrangle, area, frame, locate, reproject, signature, split_by_island


class Lineage(unittest.TestCase):
    def test_pigment_winding_and_grid(self):
        p=np.array([[[1,0,0],[0,1,0],[0,0,0]]])
        c=np.array([[230,230,230]])
        k=np.array([0])
        keys=signature(p,c,k)
        self.assertTrue(locate(keys,signature(p.copy(),c,k))[0])
        for q,r,s in [(p[:,::-1],c,k),(p,c-1,k),(p,c,k+1),(p+1,c,k)]:
            self.assertFalse(locate(keys,signature(q,r,s))[0])
        with self.assertRaises(ValueError):
            reproject(p*40,np.zeros(3),.001)

    def test_islands_do_not_join_different_materials(self):
        p=np.array([[[0,0,0],[1,0,0],[1,1,0]],
                    [[0,0,0],[1,1,0],[0,1,0]],
                    [[0,0,0],[1,1,0],[0,1,0]],
                    [[2,0,0],[3,1,0],[2,1,0]]])
        c=np.zeros((4,3),'u1')
        k=np.array([0,0,1,0])
        self.assertEqual([ids.tolist() for ids in split_by_island(p,c,k)],[[0,1],[2],[3]])
        self.assertAlmostEqual(area(p).sum(),2)

    def test_upstream_transform_does_not_reflect_the_site(self):
        place=dict(angle=np.pi/2,scale=2,translation=[2,3,7.13])
        q=frame(np.array([[1,0,1],[0,1,2]]),place)
        np.testing.assert_allclose(q,[[2,2,-5],[0,3,-3]],atol=1e-8)

    def test_index_masks_must_be_unambiguous_and_group_only_consecutive_faces(self):
        ids,faces=unique_faces(np.array([1,5,4,2,9,7]),np.array([4,0,2,9,7,12,1]))
        self.assertEqual(ids.tolist(),[0,2,3,4,6])
        self.assertEqual(runs(faces),[[0,1],[2,4]])
        self.assertEqual(runs([]),[])
        for src,target in [([3,3],[3]),([3],[3,3])]:
            with self.assertRaises(ValueError):
                unique_faces(np.array(src),np.array(target))
        with self.assertRaises(ValueError):runs([2,2])

    def test_placement_maps_template_to_the_same_frame_as_scene_compilation(self):
        x=np.array([[0,1,0,14],[-1,0,0,-2],[0,0,1,7],[0,0,0,1]])
        place=dict(angle=.35,scale=1.02,translation=[2,3,7.13])
        vertices=np.array([[.1,.3,.5],[.45,.28,.725],[-.84,0,0]])
        columns=np.array(world_columns(x,place)).reshape(4,4)
        np.testing.assert_allclose(vertices@columns[:3,:3]+columns[3,:3],wrangle(vertices,x,place),atol=1e-9)
        x[0,1]=-1
        with self.assertRaises(ValueError):world_columns(x,place)
