# SPDX-License-Identifier: GPL-3.0-only
"""Read local commuter mesh data from the original Blender assembly.

blender -b --factory-startup --disable-autoexec Full.blend --python-exit-code 1 \
  --python scripts/inspection/fleet_templates.py -- new-output-folder [--coach]
"""
import bpy
import numpy as np
from pathlib import Path
import json,sys

TEMPLATES = {'cycle':'通勤单车.013', 'moped':'电动自行车'}
COACH = {'body':'南向校巴 · 车身与驾驶室', 'reference':'校巴 · 中巴外观研究',
         'wheelFL':'南向校巴 · 前左轮', 'wheelFR':'南向校巴 · 前右轮',
         'wheelRL':'南向校巴 · 后左轮', 'wheelRR':'南向校巴 · 后右轮'}


def material(m):
    shader = next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None) if m.node_tree else None
    albedo = shader.inputs['Base Color'].default_value if shader else m.diffuse_color
    color = [round(float(x),7) for x in albedo[:3]]
    return dict(material=m.name,albedo=color,
                roughness=round(float(shader.inputs['Roughness'].default_value if shader else m.roughness),5),
                metal=round(float(shader.inputs['Metallic'].default_value if shader else m.metallic),5))


def extract(out,templates=TEMPLATES):
    out.mkdir()
    records = {}
    for key,name in templates.items():
        m = bpy.data.meshes[name]
        m.calc_loop_triangles()
        xyz = np.empty((len(m.vertices),3),dtype='f4')
        m.vertices.foreach_get('co',xyz.ravel())
        normal = np.empty((len(m.loops),3),dtype='f4')
        m.corner_normals.foreach_get('vector',normal.ravel())
        faces = np.array([t.vertices[:] for t in m.loop_triangles],dtype='i4')
        normals = normal[[list(t.loops) for t in m.loop_triangles]]
        inks = np.array([t.material_index for t in m.loop_triangles],dtype='i4')
        palette = [material(mat) for mat in m.materials]
        records[key] = dict(mesh=m.name,triangles=len(faces),vertices=len(xyz),palette=palette)
        with (out/(key+'.npz')).open('xb') as f:
            np.savez_compressed(f,p=xyz,q=faces,n=normals,i=inks)
    # Include only the requested source meshes and their native material
    # blocks. Preserve the input file and the surrounding scene verbatim.
    bpy.data.libraries.write(str((out/'templates.blend').resolve()),
        {bpy.data.meshes[name] for name in templates.values()},fake_user=True,compress=True)
    doc = dict(schema=1,source=Path(bpy.data.filepath).name,authoring=templates,models=records)
    with (out/'templates.json').open('x',encoding='utf-8') as f:
        json.dump(doc,f,ensure_ascii=False,indent=2)
        f.write('\n')
    print({k:r['triangles'] for k,r in records.items()})


if __name__ == '__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    extract(Path(args[0]),COACH if '--coach' in args else TEMPLATES)
