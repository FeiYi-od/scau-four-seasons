# SPDX-License-Identifier: MIT
"""Deterministic codec contract without a Blender install or private assets."""
import argparse
import gzip
from hashlib import sha256
import importlib
import json
from pathlib import Path
import sys
import struct
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from eastlab import model
contacts=importlib.import_module("map-geometry-contacts")


class Codec(unittest.TestCase):
    def test_filter_and_forwarding(self):
        self.assertFalse(model.eastlab_filter("taishan-eastlab",dict(bounds=[[0]])))
        self.assertTrue(model.eastlab_filter("taishan-eastlab",dict(bounds=[[700]])))
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            args=argparse.Namespace(folder=root,out=root/"study")
            (root/"sample.json").write_text(json.dumps(dict(binarySha256="raw-proof")))
            observed=[]
            def example(path):
                observed.append(path.name)
                for name in ("kept","ignored"):
                    obj=dict(name=name,id="test."+name,mesh=name,materials=[0],bounds=[[0]])
                    p=np.array([[[0.,0.,0.],[1.,0.,0.],[0.,0.,1.]]],"f4")
                    yield obj,p,np.zeros_like(p),np.array([0]),[dict(base=[.4,.6,.2,1.])]
            model.encode(args,source=example,packets=("sample",),asset="trial",
                         generator="Wushan",include=lambda tag,o:o["name"]=="kept",
                         classify=lambda m:1,section_for=lambda tag,o:"gallery")
            self.assertEqual(observed,["sample"])
            proof=json.loads((args.out/"projection.json").read_bytes())
            self.assertEqual(proof["sources"],{"sample":"raw-proof"})
            self.assertEqual(proof["excluded"],["ignored"])
            file=args.out/"public/models/trial.glb.gz"
            self.assertEqual(proof["sha256"],sha256(file.read_bytes()).hexdigest())
            glb=gzip.decompress(file.read_bytes())
            size=struct.unpack_from("<I",glb,12)[0]
            index=json.loads(glb[20:20+size])
            self.assertEqual(index["asset"]["generator"],"Wushan")
            self.assertEqual(index["nodes"][0]["extras"],dict(siteZone="gallery",sourceIds=["test.kept"]))
            self.assertEqual(index["meshes"][0]["primitives"][0]["material"],1)

    def test_local_contact_bounds(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)
            (path/"obstacles.f32").touch()
            (path/"kinds.json").write_text('["urban","urban_near"]')
            points=np.array([[[910.,0.,452.],[910.,1.,453.],[911.,0.,453.]]])
            def frames(root,tag):
                yield 0,points,0,1.,None,tag
            with patch.object(contacts,"source_frames",frames),patch.object(contacts,"source_matches",return_value=np.array([0])) as matches:
                contacts.contacts(path,[],[])
                self.assertEqual(matches.call_count,0)
                contacts.contacts(path,[],[],(899,940,440,466))
                self.assertEqual(matches.call_count,2)


if __name__=="__main__":
    unittest.main()
