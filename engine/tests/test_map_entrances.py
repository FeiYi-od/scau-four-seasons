# SPDX-License-Identifier: MIT
from pathlib import Path
from types import SimpleNamespace
import gzip
import json
import sys
import unittest
from unittest.mock import patch

import numpy as np

BASE = Path(__file__).resolve().parents[1]
sys.path[:0]=[str(BASE/'scripts'),str(BASE/'scripts/campus')]
from structures.entrances import walkable


class EntryCatalog(unittest.TestCase):
    def test_full_originals_and_ownership(self):
        catalog = json.loads(gzip.decompress((BASE/'content/authoring/structures/entrances.json.gz').read_bytes()))
        self.assertEqual(catalog['counts']['rows'],747)
        self.assertEqual(catalog['counts']['hosts'],267)
        self.assertEqual(catalog['counts']['states'],{'exterior':729,'shared-interior':8,'retired':10})
        active = [e for e in catalog['items'] if e['status']=='exterior']
        all_faces = [f for e in active for f in e['faces']]
        self.assertEqual(len(all_faces),11174)
        self.assertEqual(len(all_faces),len(set(all_faces)))
        self.assertEqual(len(set((e['key'],e['index']) for e in active)),729)
        self.assertLess(max(e['error'] for e in active),.0025)
        for e in catalog['items']:
            if e['status']!='exterior':
                self.assertNotIn('route',e)
                self.assertNotIn('faces',e)
                continue
            r=e['route']
            self.assertEqual(len(r['centers']),4+e['extra']-2*('bridge' in e))
            if 'approach' in e:
                pt=np.asarray(r['centers'][-1])
                axis=np.asarray(r['outside'])
                self.assertLess(abs(np.linalg.norm(axis)-1),.00001)
                a=e['approach']
                np.testing.assert_allclose(pt[[0,2]]+axis*r['halfDepth'],a['edge'],atol=.0005)
                self.assertTrue(.035<pt[1]-a['y']<.18)

    def test_reject_wrong_anchor_and_inverted_contact(self):
        p=[]
        for x,y,w in [(0,.44,.78),(.85,.2715,.16),(1.16,.1005,.16),(1.47,-.0705,.16)]:
            box=np.array([[x-w,y,-1],[x-w,y,1],[x+w,y,1],[x+w,y,-1]])
            p.extend(box[[[0,1,2],[0,2,3]]])
        entry=dict(status='exterior',key='a',faces=list(range(8)),base=6.13,extra=0,toe=[1.47,0],axis=[1,0],
            route=dict(frame='XYZ',centers=np.asarray(p).reshape(4,6,3).mean(1).tolist(),outside=[1,0],halfDepth=.16),
            approach=dict(source='raw',edge=[1.63,0],width=2,y=-.175))
        src=SimpleNamespace(plots=[dict(key='a')],faces={'p':np.asarray(p)})
        def read():
            return list(walkable(src,dict(items=[entry],inputs={'raw':'v'})))
        with patch('structures.entrances.face_index',return_value=(np.arange(8),np.arange(8))):
            self.assertEqual(len(read()),1)
            entry['approach']['edge'][0]+=.12
            with self.assertRaisesRegex(ValueError,'ground record'):
                read()
            src.faces['p'][1]=src.faces['p'][1,::-1]
            with self.assertRaisesRegex(ValueError,'underside'):
                read()


if __name__=='__main__':
    unittest.main()
