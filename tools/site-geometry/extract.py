# SPDX-License-Identifier: GPL-3.0-or-later
"""Extract the authored, unbevelled Blenders in local metres. No scene mutation.

blender -b --disable-autoexec path.blend --python-exit-code 1 -P extract.py -- xy work
"""
from pathlib import Path
import sys
import json

import bpy
import numpy as np

site,directory=sys.argv[sys.argv.index('--')+1:]
out=Path(directory)
out.mkdir(parents=True,exist_ok=True)
assert site in ('js','hs','xy')
def include(group,name):
    if site=='js':
        return group!='场地_场地' or name.startswith(('TXT_','场地_场地_门前花坛','场地_场地_充电柜'))
    if site=='xy':
        if group.startswith('06  '):
            return any(w in name for w in ('湖侧小方砖与树池','正门步行通道','坡脚铺地与二层门前广场','道路交汇处','二楼广场花槽与防撞柱'))
        return group[:2] in ('01','02','03','04','05') and '非机动车停车带' not in name
    return not any(s in name for s in ('远景配景','场地_绿化_乔木','场地_绿化_地被','叶梢 ·','叶片 ·'))

def values(rows,key,n,dtype=np.float32):
    a=np.empty((len(rows),n),dtype)
    rows.foreach_get(key,a.ravel())
    return a

def color(mat):
    if not mat:return [.35,.35,.35],0
    m=mat.name
    # 71 and 72 carry per-corner UVs packed instead of solid RGB.
    if m in ('Board','Vinyl'):return [1.,1.,1.],71
    if m in ('Front type','Illuminated menus','Stair sign'):return [1.,1.,1.],72
    if m in ('Clear glass','Lake stair glass','Facade glazing','Dark glazing','HS|glass','HS|glass_blue','HS|glass_dark','HS|glass_room','HS|glass_strip'):
        return [.16,.29,.32],70
    bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None) if mat.node_tree else None
    return (bs.inputs['Base Color'].default_value if bs else mat.diffuse_color)[:3],0

def read(o):
    mesh=o.data
    assert all(m.type=='BEVEL' for m in o.modifiers)
    mesh.calc_loop_triangles()
    vertices=values(mesh.vertices,'co',3)
    loops=mesh.loop_triangles
    tri=values(loops,'vertices',3,np.int32)
    mi=values(loops,'material_index',1,np.int32).ravel()
    colors,kinds=zip(*(color(s.material) for s in o.material_slots)) if o.material_slots else ([color(None)[0]],[0])
    rgb=np.array(colors,dtype='f')[mi]
    kind=np.array(kinds,dtype='uint8')[mi]
    uv=np.zeros((len(tri),3,2),dtype='uint16')
    if a:=mesh.color_attributes.get('Albedo'):
        assert a.domain=='CORNER'
        corners=values(loops,'loops',3,np.int32)
        rgb=values(a.data,'color',4)[corners][:,:,:3].mean(axis=1)
        want=kind>=71
        if want.any():
            raw=values(mesh.uv_layers.active.data,'uv',2)[corners[want]]
            assert np.isfinite(raw).all()
            uv[want]=np.rint(np.clip(raw,0,1)*65535)
        rgb[kind==70]=[.12,.25,.24]
    rgb=np.rint(255*np.clip(rgb,0,1)**(1/2.18)).astype('uint8')
    # Linked decorations can contribute millions of microscopic triangles.
    # Cull by physical area only for small parts. Lettering is never area-culled.
    p=vertices[tri]
    area=.5*np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)
    tiny=0 if o.name.startswith('TXT_') else .000015
    i=area>tiny
    return p[i],rgb[i],kind[i],uv[i]

scene=bpy.context.scene
pieces={}
objects=[]
src={}
for o in scene.objects:
    if o.type!='MESH' or o.hide_render:continue
    g=o.users_collection[0].name
    if not include(g,o.name):continue
    key=(o.data.name,tuple(s.name for s in o.material_slots))
    if key not in src:
        i=len(src);src[key]=i
        p,c,k,uv=read(o)
        pieces['p%d'%i]=p
        pieces['c%d'%i]=c
        pieces['k%d'%i]=k
        if (k>=71).any():pieces['uv%d'%i]=uv
    objects.append([o.name,g,src[key],np.array(o.matrix_world).tolist()])
np.savez(out/(site+'.npz'),**pieces)
(out/(site+'.json')).write_text(json.dumps(objects,ensure_ascii=False),encoding='utf8')
print(site,len(objects),'objects',len(src),'masters',sum(len(pieces['p%d'%i]) for _,_,i,_ in objects),'triangles')
