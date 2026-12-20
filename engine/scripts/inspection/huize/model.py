# SPDX-License-Identifier: MIT
"""Produce an unquantised, evaluated GLB from a read-only site_patch selection."""
import bpy
from pathlib import Path
import sys

objects = [o for o in bpy.data.objects if o.get('wushan_patch_role') == 'edit']
if len(objects) != 147:
    raise ValueError('Expected 147 LS-029 source nodes')
# Never save the in-memory copy. Remove locked references before evaluating,
# and retain the original stable ID through font conversion and GLTF export.
for o in list(bpy.data.objects):
    if o not in objects:
        bpy.data.objects.remove(o, do_unlink=True)
for o in objects:
    o['sourceIds'] = [o['wushan_patch_id']]
    for k in list(o.keys()):
        if k != 'sourceIds':
            del o[k]
# Blender procedural fields do not map to glTF. Use authored viewport pigment
# and the source roughness/metal value in place of each unsupported network.
for m in bpy.data.materials:
    for k in list(m.keys()):
        del m[k]
    if not m.node_tree:
        continue
    shader = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if shader:
        for name, value in [('Base Color',tuple(m.diffuse_color)),('Roughness',m.roughness),('Metallic',m.metallic)]:
            sock = shader.inputs[name]
            if name == 'Base Color' or sock.is_linked:
                for link in list(sock.links):
                    m.node_tree.links.remove(link)
                sock.default_value = value
for ob in objects:
    ob.select_set(ob.type == 'FONT')
bpy.context.view_layer.objects.active = next(o for o in objects if o.type == 'FONT')
bpy.ops.object.convert(target='MESH')
bpy.context.view_layer.update()
out = Path(sys.argv[-1])
if out.exists() or out.suffix != '.glb':
    raise ValueError('A new GLB file is required')
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_extras=True, export_animations=False,
                          export_yup=True, export_tangents=False, export_apply=True, export_materials='EXPORT',
                          export_texcoords=False)
