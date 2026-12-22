# SPDX-License-Identifier: MIT
"""Author-side terrain trials must follow shared neighbours, never install."""
from argparse import Namespace
from pathlib import Path
import json
import base64
import gzip
import sys
import tempfile
import unittest

import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/inspection/sitefit'))
from flight_detail import signature
from overflight import PIXEL
from trial import focus,select,page
from trial_delta import baseline,changes,crop,digest,heights,layer_delta


def survey(bounds=None,pos=(5,0,5)):
    sites=[] if bounds is None else [dict(asset='house',id='shed',bounds=bounds)]
    return dict(schema=1,geometry='geom',contact='phys',source='base',sites=sites,files=[],
                points=[dict(id='door',p=list(pos))])


def options(asset='house',at=None,box=None,border=4):
    return Namespace(asset=asset,at=at,box=box,border=border)


class Neighbourhood(unittest.TestCase):
    def test_removed_and_moved_footprint(self):
        a=survey([0,0,10,10])
        b=survey([-9.1,2,3,18.2])
        args=options()
        self.assertEqual(focus(b,args,a),[-14,-4,14,23])
        self.assertEqual(focus(survey(),args,a),[-4,-4,14,14])
        self.assertEqual(changes(a,survey(),args,[-4,-4,14,14])['sites'][0]['status'],'removed')
        self.assertEqual(changes(a,b,args,[-14,-4,14,23])['sites'][0]['fields']['bounds'],
                         [[0,0,10,10],[-9.1,2,3,18.2]])

    def test_old_anchor_and_unowned_sheet(self):
        a=survey(pos=(90,3,40))
        b=survey(pos=(-15,3,30))
        args=options(None,'door')
        target=focus(b,args,a)
        self.assertEqual(target,[-20,25,95,45])
        self.assertEqual(changes(a,b,args,target)['anchors'][0]['status'],'changed')
        b['points'].append(dict(id='other',p=[154,0,30]))
        hits,window=select(b,[70,22,78,27],[-400,-400,400,400])
        self.assertEqual(sorted(p for _,places in hits for p in places),['door','other'])
        self.assertGreater(window[2],250)
        self.assertLess(window[0],-100)

    def test_frames_and_unknown_keys(self):
        for args in [options('missing'),options(None,'missing'),options(None,None,[0,0,1,float('nan')]),
                     options(None,None,[1,0,1,1]),options(None,None,[1,1,2,2],-1)]:
            with self.subTest(args=args), self.assertRaises(ValueError):
                focus(survey(),args)
        with self.assertRaisesRegex(ValueError,'outside'):
            select(survey(),[-1,0,12,12],[0,0,16,16])
        with self.assertRaisesRegex(ValueError,'neighbouring'):
            select(survey(),[2,3,8,10],[0,0,16,16])
        self.assertEqual(select(survey(),[410,410,420,420],[0,0,500,500])[0],[])

    def test_exact_comparison_separates_elevation_from_appearance(self):
        old=np.zeros((8,8),dtype=PIXEL)
        new=old.copy()
        new['h'][3,1]=-1.2
        new['h'][0,4]=.31
        new['h'][7,5]=.01
        new['ink'][2,4,0]=123
        new['ink'][3,1,0]=255
        img,d=layer_delta(old,new,[-9,-6,-8,-5])
        self.assertEqual(d['samples'],dict(raised=1,lowered=1,surface=1,same=61))
        self.assertEqual(d['largest']['x'],-8.8125)
        self.assertEqual(d['largest']['z'],-5.5625)
        self.assertEqual(img.getpixel((7,7))[-1],0)
        self.assertEqual(img.getpixel((1,3)),(0,107,173,255))
        new['h'][0,0]=np.nan
        with self.assertRaisesRegex(ValueError,'Bad height'):
            layer_delta(old,new,[0,0,1,1])

    def test_shared_crop_does_not_copy_or_wrap(self):
        p=np.arange(32*64).reshape(32,64)
        q=crop(p,[-5,-4,3,0],[-4,-2,1,-1],8)
        self.assertEqual(q.shape,(8,40))
        self.assertTrue(np.shares_memory(p,q))
        self.assertEqual(q[0,0],p[16,8])
        with self.assertRaises(ValueError):
            crop(p,[-5,-4,3,0],[-6,-2,1,-1],8)

    def test_incomplete_or_changed_baseline(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            book=survey()
            self.assertIsNone(baseline(root,book))
            field=root/'world.field'
            field.write_bytes(bytes(512))
            mark=root/'trial.json'
            mark.write_text(json.dumps(dict(book,trial=True,fieldSHA256=digest(field),window=[0,0,1,1])))
            self.assertEqual(baseline(root,book)[1].shape,(8,8))
            field.write_bytes(b'A'*512)
            with self.assertRaisesRegex(ValueError,'Changed prior field'):
                baseline(root,book)
            field.write_bytes(b'')
            with self.assertRaisesRegex(ValueError,'Incomplete prior field'):
                baseline(root,book)
            with self.assertRaisesRegex(ValueError,'Mixed prior survey'):
                baseline(root,dict(book,source='different'))

    def test_trial_capture_cannot_become_release(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/'content/campus').mkdir(parents=True)
            (root/'scene').mkdir()
            (root/'fixed.json').write_text(json.dumps(survey()))
            (root/'scene/capture.json').write_text(json.dumps(dict(survey(),layers=[],trialProjection={'marks':'only'})))
            (root/'content/campus/atlas.json').write_text(json.dumps(
                dict(source='base',geometry=dict(sha256='geom'),contact=dict(sha256='phys'),layers=[])))
            with self.assertRaisesRegex(ValueError,'complete'):
                signature(root,root)

    def test_picker_reads_metres_in_source_order_on_both_layers(self):
        field=np.zeros((2,3),dtype=PIXEL)
        field['h']=[[-3.297,0,1.98],[.002,-.008,2.4]]
        other=field.copy()
        other['h'][0,0]=-3.961
        blob=gzip.decompress(base64.b64decode(heights(field,other)))
        self.assertEqual(np.frombuffer(blob,dtype='<i4').tolist(),
                         [-3297,0,1980,2,-8,2400,-3961,0,1980,2,-8,2400])
        self.assertEqual(heights(np.broadcast_to(field[0,0],(2049,2048))),'')
        other['h'][1,0]=np.nan
        with self.assertRaises(ValueError):
            heights(field,other)

    def test_page_escapes_source_labels(self):
        markup=page(dict(sectors=[],focus=[0,0,10,10],title='<img src=x>',
                         neighbours=[dict(asset='a',name='<script>abad()</script>',removedFaces=0,removedContacts=0)]))
        self.assertNotIn('<img src=x>',markup)
        self.assertIn('&lt;script&gt;',markup)
        self.assertNotIn('src="before.webp"',markup)


if __name__=='__main__':unittest.main()
