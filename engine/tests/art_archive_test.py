# SPDX-License-Identifier: MIT
"""Small in-memory format fixtures, no actual models or cloud requests."""
import json
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.art import archive as a


def fake_glb(facts=None):
    # Only marker/size data for the 4K layout check, not encoded images.
    layers = [b'\xff\xd8\xff\xc0\x00\x11\x08\x10\x00\x10\x00' + bytes([i]) for i in range(3)]
    body = b''.join(layers)
    doc = dict(asset=dict(version='2.0'), buffers=[dict(byteLength=len(body))],
               bufferViews=[dict(buffer=0, byteOffset=12*i, byteLength=12) for i in range(3)],
               textures=[dict(source=i) for i in range(3)], images=[dict(bufferView=i) for i in range(3)],
               materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0)), normalTexture=dict(index=2))],
               skins=[dict(joints=[0])], meshes=[dict(name=k) for k in (*a.SLOTS, 'outer')])
    if facts is not None:
        doc['asset']['extras'] = {'wushan':facts}
    data = a.canonical(doc)
    data += b' '*(-len(data)%4)
    return struct.pack('<4sIII4s', b'glTF', 2, 28+len(data)+len(body), len(data), b'JSON')+data+struct.pack('<I4s',len(body),b'BIN\0')+body


class ArchiveTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.target = self.root/'output.zip'
        for tool in (*a.TOOLS, 'hy_studio.py'):
            self.put('scripts/art/'+tool, b'# offline fixture')
        png = b'\x89PNG\r\n\x1a\nfixture'
        spec = dict(schema=1, id='new', name='新同学', actor='player', role='主角', heightMetres=1.7,
                    identity='短发', clips=[], theme='test', mesh=dict(texture='4k',targetFaces=55000,pbr=True),
                    rig=dict(posture='A',motionType=26), reference=dict(file='reference.png',sha256=a.sha(png),
                    source='original-imagegen',description='design'))
        self.put('art/themes/test.json', a.canonical(dict(schema=1,id='test',name='测试',direction='原创',
                                                         swatches=[],referencePrompt='design',checkViews=[])))
        self.put('art/cast/new/asset.json', a.canonical(spec))
        self.put('art/cast/new/reference.png', png)
        mesh, rig = a.model_ids(spec, png)
        raw = fake_glb()
        self.put(a.cloud_file('mesh','new',mesh),raw)
        self.put(a.cloud_file('rig','new',rig),b'Kaydara FBX Binary'+raw)
        self.put('local/studio/hy/mesh.new/extra/receipt.json',b'not an input')
        fitted = fake_glb(dict(surface=a.sha(raw),weights=a.sha(b'bind')))
        self.put('local/studio/fit/new/rig.glb', fitted)
        cut = fake_glb(dict(actor='new',height=1.7,outfit='new-home',part='body',garment=None,master=a.sha(fitted),
                            matchedEdges=12,seamEdges=12,identity={s:a.sha(s.encode()) for s in (*a.SLOTS,'outer')}))
        self.put('local/studio/pieces/new.glb',cut)
        self.put('local/studio/lite/new.glb',cut)

    def put(self,name,data):
        file = self.root/name
        file.parent.mkdir(parents=True,exist_ok=True)
        file.write_bytes(data)

    def test_brand_new_actor_optional_tier_repeat_and_tampering(self):
        first = a.build(self.root,self.target)
        self.assertEqual(a.build(self.root,self.root/'repeat.zip',only=['new']),first)
        with ZipFile(self.target) as z:
            self.assertFalse(any('receipt' in n or 'local/' in n for n in z.namelist()))
            info = json.loads(z.read('manifest.json'))['characters']['new']['outfits']['new-home']
            self.assertEqual(info['profiles'],{'lite':'lite/new.glb'})
        self.assertEqual(a.verify(self.target,first['sha256'])['files'],first['files'])
        with self.assertRaises(ValueError):
            a.verify(self.target,'0'*64)
        with self.assertRaises(ValueError):
            a.build(self.root,self.target)
        modified=self.root/'changed.zip'
        with ZipFile(self.target) as z, ZipFile(modified,'x') as out:
            for item in z.infolist():
                data=z.read(item)
                out.writestr(item, data+b'# edit' if item.filename.endswith('/surface.py') else data)
        with self.assertRaisesRegex(ValueError,'清单已改变'):
            a.verify(modified)
        with ZipFile(self.target,'a') as z:
            z.writestr('not-approved.txt',b'lookalike')
        with self.assertRaises(ValueError):
            a.verify(self.target)

    def test_sensitive_values_links_and_mismatched_source(self):
        for value in [b'https://example.invalid/file?token=stub',b'{"accountId":123}',b'{"secretKey":"stub"}']:
            with self.assertRaises(ValueError):
                a.screen(value,'material.json')
        path=self.root/'local/studio/pieces/new.glb'
        path.unlink()
        path.symlink_to(self.root/'local/studio/lite/new.glb')
        with self.assertRaisesRegex(ValueError,'链接'):
            a.build(self.root,self.target)
        self.assertFalse(self.target.exists())
        self.put('art/cast/new/reference.png',b'changed')
        with self.assertRaisesRegex(ValueError,'原画'):
            a.build(self.root,self.target)
        self.assertFalse(self.target.exists())


if __name__=='__main__':
    unittest.main()
