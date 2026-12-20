# SPDX-License-Identifier: GPL-3.0-only
"""Read native exterior faces of NQ-016 and NQ-018, in background Blender.

The two halls are visible as a backdrop, not playable interiors. Remove plumbing,
sub-centimetre battens, light fixtures and lower the raised east base to meet
the game's local datum. The roof, curtain walls and folded champagne fins
come directly from the Blender study. Use -- path/to/wings.json.
"""
from pathlib import Path
import base64
import json
import struct
import sys

import bpy
import numpy as np

assert bpy.app.background and bpy.data.filepath
dest=Path(sys.argv[sys.argv.index('--')+1]).resolve()
palette=[]
vertices=[]
lookup={}
faces=[]
for group in ('01 西 · 游泳馆','03 东 · 训练馆','04 步行系统'):
    for obj in sorted(bpy.data.collections[group].objects,key=lambda o:o.name):
        if obj.type!='MESH' or obj.hide_render:continue
        if '机房' in obj.name or '主馆' in obj.name:continue
        mesh=obj.data
        mesh.calc_loop_triangles()
        xyz=np.empty((len(mesh.vertices),3),'f4');mesh.vertices.foreach_get('co',xyz.ravel())
        mat=np.array(obj.matrix_world)
        xyz=(xyz @ mat[:3,:3].T+mat[:3,3])[:,[0,2,1]]
        xyz[:,2]*=-1
        if group.startswith('03'):
            # The original eastern wing stands on the uphill side. Only the
            # bottom edge is extended to meet a level background lawn.
            xyz[xyz[:,1]<2.5,1]-=2.5
        tri=np.empty((len(mesh.loop_triangles),3),'i4')
        mesh.loop_triangles.foreach_get('vertices',tri.ravel())
        pts=xyz[tri]
        area=.5*np.linalg.norm(np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0]),axis=1)
        ids=np.empty(len(tri),'i4');mesh.loop_triangles.foreach_get('material_index',ids)
        used=0
        for i in np.flatnonzero(area>.07):
            tint=mesh.materials[ids[i]]
            if '麦穗折面' in obj.name and '浅香槟' not in tint.name and area[i]<.85:continue
            if ('环廊' in obj.name or '屋盖' in obj.name or '采光顶' in obj.name) and area[i]<1.05:continue
            if group.startswith('04') and np.max(pts[i,:,0])<5:continue
            color=tuple(round(c,4) for c in tint.diffuse_color[:3])
            if color not in palette:palette.append(color)
            index=palette.index(color)
            corners=[]
            for v in pts[i]:
                key=tuple(round(100*float(c)) for c in v)
                if key not in lookup:
                    lookup[key]=len(vertices);vertices.append(key)
                corners.append(lookup[key])
            if len(set(corners))==3:
                faces.append([*corners,index]);used+=1
        print(obj.name,used)
assert len(palette)<255 and len(vertices)<65535
packed=b''.join(struct.pack('<hhH',*v) for v in vertices)
packed+=b''.join(struct.pack('<HHHB',*f) for f in faces)
print('positions',len(vertices),'triangles',len(faces),'packed bytes',len(packed))
dest.parent.mkdir(exist_ok=True,parents=True)
dest.write_text(json.dumps(dict(palette=palette,vertices=len(vertices),packed=base64.b64encode(packed).decode()),separators=(',',':'))+'\n')
