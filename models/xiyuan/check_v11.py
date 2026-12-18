# SPDX-License-Identifier: MIT
"""Validate shared-mesh counts, packing, camera bindings and glTF node transforms."""
import sys, struct, json, hashlib
from pathlib import Path
import numpy as np
import bpy
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
from detail_render import views,extra_views
out=root/'output'
cache=root/'cache'/'v11'
counts=json.loads((cache/'counts.json').read_text('utf8'))
stats=counts['mesh']
def total(entries):
    return np.sum(list(entries),axis=0)
site=total(v for k,v in stats.items() if k[:2].isdigit() and not k.startswith('09'))
all_mesh=site+next(v for k,v in stats.items() if k.startswith('09'))
print('Survey',site,'All',all_mesh,'Unique',stats['unique'])
model=out/'Xiyuan-v11.glb'
with model.open('rb') as f:
    magic,version,n,size,fmt=struct.unpack('<4sIIII',f.read(20))
    assert magic==b'glTF' and version==2 and n==model.stat().st_size
    doc=json.loads(f.read(size))
    binary,chunk=struct.unpack('<II',f.read(8))
    assert binary==doc['buffers'][0]['byteLength'] and f.tell()+binary==n
    offset=f.tell()
    def get(idx):
        ac=doc['accessors'][idx]
        v=doc['bufferViews'][ac['bufferView']]
        assert ac['componentType']==5126 and v['byteOffset']+v['byteLength']<=binary
        f.seek(offset+v['byteOffset'])
        return np.frombuffer(f.read(v['byteLength']),'<f4').reshape(ac['count'],-1)
    tris=0;objects=0
    for node in doc['nodes']:
        if 'mesh' not in node:continue
        amount=1
        if 'extensions' in node:
            ext=node['extensions']['EXT_mesh_gpu_instancing']['attributes']
            pos=get(ext['TRANSLATION']);rot=get(ext['ROTATION']);scale=get(ext['SCALE'])
            amount=len(pos)
            assert len(rot)==amount==len(scale)
            assert np.isfinite(pos).all() and np.isfinite(scale).all() and scale.min()>0
            assert np.allclose(np.linalg.norm(rot,axis=1),1,atol=1e-5)
        objects+=amount
        for p in doc['meshes'][node['mesh']]['primitives']:
            attrs=p['attributes']
            verts=doc['accessors'][p.get('indices',attrs['POSITION'])]['count']
            assert verts%3==0 and verts>0
            tris+=verts//3*amount
            if 'baseColorTexture' in doc['materials'][p['material']]['pbrMetallicRoughness']:
                assert 'TEXCOORD_0' in attrs
    print('GLB',len(doc['meshes']),'mesh variants,',objects,'placements,',tris,'triangles')
    assert tris==site[2],(tris,site[2])
bpy.ops.wm.open_mainfile(filepath=str(out/'Xiyuan-v11.blend'))
scene=bpy.context.scene
objects=[o for o in scene.objects if o.type=='MESH']
mesh=[o.data for o in objects]
def measure(ms):
    return [len(ms),sum(len(m.polygons) for m in ms),sum(len(m.loops)-2*len(m.polygons) for m in ms)]
print('Reopened scene',measure(mesh),measure(set(mesh)))
stand=[o.data for o in scene.collection.children['展示底板'].objects if o.type=='MESH']
assert measure(stand)==[1,1,2]
assert measure(mesh)==list(all_mesh+measure(stand))
assert measure(set(mesh))==stats['unique']
assert not bpy.data.libraries[:]
imgs=[i for i in bpy.data.images if i.source=='FILE']
assert imgs and all(i.packed_file for i in imgs),[i.name for i in imgs if not i.packed_file]
for mesh_name,qty in [('HS_Scooter_Master',73),('共享_空调外机',68)]:
    assert sum(m.name==mesh_name for m in mesh)==qty
for key,qty in counts['instances'].items():
    if key not in ('tree','background'):assert sum(o.get('XY_type')==key for o in objects)==qty,key
print('Packed',len(imgs),'images. No linked libraries.')
signatures=set()
for j,(k,params) in enumerate({**views,**extra_views()}.items(),1):
    scene.frame_set(j)
    assert scene.camera.name==k and np.allclose(scene.camera.location,params[:3],atol=.0001)
    if '--models' in sys.argv:continue
    png=out/'v11'/(k+'.png')
    data=png.read_bytes()
    assert data[:4]==b'\x89PNG'
    w,h=struct.unpack('>II',data[16:24])
    assert w>=1800 and h>=1200
    signatures.add(hashlib.sha256(data).hexdigest())
if '--models' not in sys.argv:assert len(signatures)==len(scene.timeline_markers)
print('Camera bindings',len(scene.timeline_markers),'verified. Distinct renders',len(signatures))
