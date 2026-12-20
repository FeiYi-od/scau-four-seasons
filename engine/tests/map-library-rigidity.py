# SPDX-License-Identifier: MIT
"""Numerical regression for library/rigidity.py without any external study directory."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts/inspection/library"))
from rigidity import compare, connectivity, matrix, Scene, transform


def pose(x=0, y=0, z=0):
    a=np.eye(4)
    a[:3,3]=[x,y,z]
    return a.T.ravel().tolist()


class RigidityTests(unittest.TestCase):
    def setUp(self):
        corners=np.array([[0,0,0],[1,0,0],[0,1,0],[0,0,1]],dtype="<f4")
        faces=np.array([[0,1,2],[1,3,2],[0,2,3],[0,3,1]],dtype="<u2")
        doc={"accessors":[{"bufferView":0,"componentType":5126,"count":4,"type":"VEC3"},
                          {"bufferView":1,"componentType":5123,"count":12,"type":"SCALAR"}],
             "bufferViews":[{"byteOffset":0},{"byteOffset":corners.nbytes}],
             "meshes":[{"primitives":[{"attributes":{"POSITION":0},"indices":1}]}]}
        self.data=(doc,corners.tobytes()+faces.tobytes())
        self.baseline=dict(id="house",model={"sha256":"known"},owner={},pages={},host="building",
            matrix=pose(),entities=[],objects=[
                dict(id="wall",node="wall",role="wall",mesh=0,matrix=pose()),
                dict(id="sash",node="sash",role="window",mesh=0,parent="wall",parentId="wall",matrix=pose(5))])
        self.next=deepcopy(self.baseline)

    def report(self):
        with patch("rigidity.read",return_value=self.data):
            return compare(Scene(None,self.baseline),Scene(None,self.next))

    def test_rotation_and_height_applied_to_every_object(self):
        a=matrix(pose(12,4,8))
        a[:3,:3]=[[0,0,1],[0,1,0],[-1,0,0]]
        self.assertEqual(transform(np.array([1,0,0]),a).tolist(),[12.,4.,7.])
        for obj in [self.next,*self.next["objects"]]:
            obj["matrix"]=(a@matrix(obj["matrix"])).T.ravel().tolist()
        data=self.report()
        self.assertEqual(data["issues"],[])
        self.assertTrue(data["hostMoved"])

    def test_parent_detached_or_moved(self):
        self.next["objects"][0]["matrix"]=pose(.1)
        self.assertEqual(self.report()["counts"],{"shifted-placement":2})
        del self.next["objects"][1]["parentId"]
        self.assertEqual(self.report()["counts"],{"shifted-placement":1,"parent-link":1})

    def test_parent_and_child_sheared_in_the_same_frame(self):
        for o in self.next["objects"]:
            m=np.eye(4)
            m[1,0]=.12
            o["matrix"]=(m@matrix(o["matrix"])).T.ravel().tolist()
        data=self.report()
        self.assertEqual(data["counts"],{"non-rigid-shape":2})
        self.assertIn("face",data["issues"][0]["after"])

    def test_sub_mm_noise_and_duplicate_position(self):
        self.next["objects"][1]["matrix"]=pose(5.0005)
        self.assertEqual(self.report()["counts"],{})
        self.next["objects"][1]["matrix"]=pose()
        self.assertEqual(self.report()["counts"],{"shifted-placement":1,"coincident-instance":1})

    def test_reindexed_vertex_buffer(self):
        self.assertEqual(connectivity(np.array([0,1,2,1,0,3])),connectivity(np.array([6,7,4,7,6,0])))
        self.assertNotEqual(connectivity(np.array([0,1,2,1,0,3])),connectivity(np.array([6,7,4,6,7,0])))


if __name__=="__main__":
    unittest.main()
