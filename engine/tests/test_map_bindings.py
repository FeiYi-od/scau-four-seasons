# SPDX-License-Identifier: MIT
from pathlib import Path
import gzip
import json
import sys
from types import SimpleNamespace
import unittest

import numpy as np

BASE = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(BASE/'scripts'),str(BASE/'scripts/campus')]

from structures.align import attach
from structures.bindings import glass,match_rows


class SourceClaims(unittest.TestCase):
    def test_different_finish_equal_storey(self):
        # One party pane, two unambiguous neighbours in another tint.
        box = [[[0,1,0],[1,1,0],[1,3,0]],[[0,1,0],[1,3,0],[0,3,0]]]
        parts = np.zeros(10,dtype=[('p','f4',(3,3)),('ink','u1',4)])
        for i,y in enumerate([0,0,0,2,2]):
            parts['p'][2*i:2*i+2] = np.asarray(box)+[i*3,y,0]
        parts['ink'][:,3] = 6
        parts['ink'][:2,0] = 157
        row = np.r_[0,1,0,1,2:10]
        owners = np.r_[0,0,1,1,0,0,0,0,1,1,1,1]
        raw = parts['p'][:,:,1].copy()
        def claim():
            w,g = attach((row,owners),np.zeros(12),raw,parts)
            return [(int(q),int(k)) for q,k in zip(w,g) if q<2]
        self.assertEqual(claim(),[(0,0),(1,0)])
        raw[6:]-=2.
        self.assertEqual(claim(),[])
        raw[6:]+=2.
        raw[1,2]+=.2
        self.assertEqual(claim(),[])

    def test_stale_or_competing_rows(self):
        src = SimpleNamespace(tags={'built':[[12]]},labels=np.array([2,1,0,3])+(1<<24))
        spans = {'built':[(7,1.2,[[0,2]])]}
        ix,host,dz = match_rows(src,np.arange(4),'built',spans)
        self.assertEqual(ix.tolist(),[1,2])
        self.assertEqual(host.tolist(),[7,7])
        self.assertEqual(dz.tolist(),[1.2,1.2])
        with self.assertRaises(ValueError):
            match_rows(src,np.arange(2),'built',spans)
        spans['built'].append((0,5,[[1,1]]))
        with self.assertRaises(ValueError):
            match_rows(src,np.arange(4),'built',spans)

    def test_material(self):
        a=np.array([[0x33,0x52,0x5a,0],[0x33,0x52,0x5a,2],
                    [0x33,0x52,0x5b,0],[1,0,0,6],[1,0,0,70]],'u1')
        np.testing.assert_array_equal(glass(a),[True,False,False,True,True])

    def test_library(self):
        folder=BASE/'content/authoring/structures'
        data=json.loads(gzip.decompress((folder/'library.json.gz').read_bytes()))
        self.assertEqual(data['geometry'],json.loads((BASE/'content/campus/atlas.json').read_bytes())['geometry']['sha256'])
        items=data['objects']
        self.assertEqual(len(items),len(set(i['name'] for i in items)))
        self.assertLess(len(data['meshes']),len(items))
        self.assertTrue(all(i['mesh'] in data['meshes'] for i in items))
        by_name={i['name']:i for i in items}
        self.assertEqual(by_name['东馆 / 辅房、连廊及台阶']['host'],'1492101745')
        self.assertEqual(by_name['西馆 · 游泳 / 内墙、通透首层']['host'],'1492101743')
        self.assertGreater(by_name['图书馆 · 后座 ｜ 614119183']['groups']['urban']['glass'],0)


if __name__=='__main__':
    unittest.main()
