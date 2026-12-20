# SPDX-License-Identifier: MIT
"""Trusted offline worker for convert.ts, always in a fresh Blender process."""
import json
import math
from pathlib import Path
import sys

import bpy
from bpy_extras.io_utils import axis_conversion
from mathutils import Matrix

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sources import Sources


def prepare(request):
    bpy.context.view_layer.update()
    axis = axis_conversion(from_forward=request['forward'], from_up=request['up'],
                           to_forward='Y', to_up='Z').to_4x4()
    transform = axis @ Matrix.Scale(request['scale'], 4)
    for obj in bpy.context.scene.objects:
        # Transform object roots once. Applying scales to individual meshes
        # after binding would move the shoulders away from their vertices.
        if obj.parent is None:
            obj.matrix_world = transform @ obj.matrix_world
        if obj.type == 'ARMATURE':
            obj.data.pose_position = 'REST'
            for bone in obj.pose.bones:
                bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def measure(sources):
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.polygons]
    if not meshes:
        raise ValueError('no-mesh')
    vertices = sum(len(o.data.vertices) for o in meshes)
    if vertices > 600000:
        raise ValueError('vertex-budget')
    low, high = math.inf, -math.inf
    weighted = triangles = unassigned = 0
    materials = set()
    for obj in meshes:
        mesh = obj.data
        bones = {b.name for m in obj.modifiers if m.type == 'ARMATURE' and m.object
                 for b in m.object.data.bones if b.use_deform}
        groups = {g.index for g in obj.vertex_groups if g.name in bones}
        world = obj.matrix_world
        for v in mesh.vertices:
            y = (world @ v.co).z
            low, high = min(low, y), max(high, y)
            if any(g.group in groups and g.weight > .001 for g in v.groups):
                weighted += 1
        for face in mesh.polygons:
            triangles += len(face.vertices) - 2
            if face.material_index >= len(mesh.materials) or not mesh.materials[face.material_index]:
                unassigned += 1
            else:
                materials.add(mesh.materials[face.material_index])
    if not math.isfinite(high - low) or high - low < 1e-6:
        raise ValueError('invalid-height')
    if unassigned:
        sources.warnings.append('missing-material')
    if 0 < weighted < vertices:
        sources.warnings.append('unweighted-vertices')
    for image in bpy.data.images:
        if image.source == 'FILE' and (Path(bpy.path.abspath(image.filepath)).resolve() not in sources.images.values()
                                       or not all(image.size)):
            raise ValueError('unresolved-image')
    return dict(meshes=len(meshes), vertices=vertices, triangles=triangles, weightedVertices=weighted,
                heightMetres=high-low, materialCount=len(materials), unassignedFaces=unassigned,
                armatures=sum(o.type == 'ARMATURE' for o in bpy.context.scene.objects),
                textures=list(sources.images), warnings=sources.warnings)


def convert(work):
    request = json.loads((work / 'request.json').read_text(encoding='utf-8'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if bpy.context.preferences.filepaths.use_scripts_auto_execute:
        raise ValueError('auto-exec-enabled')
    src = Sources(request['root'], work)
    fmt = request['ext']
    path = work / ('input' + fmt)
    imported = src.obj(path) if fmt == '.obj' else src.fbx(path)
    if 'FINISHED' not in imported:
        raise ValueError('blender-import-failed')
    prepare(request)
    result = measure(src)
    status = bpy.ops.export_scene.gltf(
        filepath=str(work / 'result.glb'), export_format='GLB', export_materials='EXPORT', export_image_format='AUTO',
        export_yup=True, export_apply=False, export_animations=False, export_rest_position_armature=True,
        export_current_frame=True, export_skins=True, export_def_bones=False, export_all_influences=False,
        export_morph=True, export_morph_normal=True, export_try_sparse_sk=True, export_vertex_color='ACTIVE',
        export_active_vertex_color_when_no_material=True, export_texcoords=True, export_normals=True,
        export_cameras=False, export_lights=False, export_extras=False,
        export_draco_mesh_compression_enable=False, export_meshopt_compression_enable=False)
    if 'FINISHED' not in status:
        raise ValueError('blender-export-failed')
    return dict(ok=True, blender=bpy.app.version_string, **result)


if __name__ == '__main__':
    folder = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
    receipt = folder / 'result.json'
    try:
        record = convert(folder)
    except Exception as exc:
        receipt.write_text(json.dumps(dict(ok=False, error=str(exc)[:480])), encoding='utf-8')
        raise
    receipt.write_text(json.dumps(record, allow_nan=False), encoding='utf-8')
