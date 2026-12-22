# SPDX-License-Identifier: MIT
"""Check the saved bridge in Blender. Optional sampled profiles are for preview cameras."""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mesh import DATUM, original, position, source


def check_structure(objects):
    """Compare world coordinates, including any transforms applied after generation."""
    piers = 0
    for name, _, points, faces in original():
        if '/pier-' in name:
            key = 'Pier.' + name.replace('/', '.')
            piers += 1
        else:
            continue
        obj = objects[key]
        if len(obj.data.vertices) != len(points) or len(obj.data.polygons) != len(faces):
            raise ValueError(f'{key} vertex or face count changed')
        for vert, expected in zip(obj.data.vertices, points):
            if (obj.matrix_world @ vert.co - Vector(expected)).length > .0001:
                raise ValueError(f'{key} shifted at vertex {vert.index}')
    if piers != 15 or sum(key.startswith('Pier.') for key in objects) != piers:
        raise ValueError('Unexpected pier count')


def surface_tree(objects):
    vertices, faces = [], []
    for name, obj in objects.items():
        if name not in ('Deck.Asphalt', 'Deck.Cycle') and not name.startswith('Walk.'):
            continue
        start = len(vertices)
        vertices.extend(obj.matrix_world @ vertex.co for vertex in obj.data.vertices)
        faces.extend(tuple(start + k for k in face.vertices) for face in obj.data.polygons)
    return BVHTree.FromPolygons(vertices, faces, epsilon=.00001)


def check_routes(objects):
    # Sample in both directions on each carriageway, including the outside edges
    # of a vehicle with mirrors, a cyclist, or a pedestrian. Exclude painted lines.
    lanes = [(s*d, width, height) for d, width, height in
             [(1.72, 2.038, 2.07), (4.55, .8, 1.85), (6.98, .6, 1.85)] for s in (1, -1)]
    floor = surface_tree(objects)
    scene = bpy.context.scene
    deps = bpy.context.evaluated_depsgraph_get()
    rows = [[] for _ in range(1261)]
    for d, width, height in lanes:
        for shift in (0., -.5*width, .5*width):
            last = None
            for k in range(len(rows)):
                i = len(rows)-1-k if d > 0 else k
                # Ray cast just inside the open end triangles in single precision.
                x = min(558.9995, max(307.0005, 307 + i/5))
                start = position(x, d+shift, .4)
                hit = floor.ray_cast(start, (0, 0, -1), .52)[0]
                if hit is None:
                    # Stations exactly on a shared edge can miss both triangles.
                    hit = floor.ray_cast(position(x+.00025, d+shift, .4), (0, 0, -1), .52)[0]
                if hit is None or (last is not None and abs(hit.z-last) > .05):
                    raise ValueError(f'Discontinuous deck at x={x}, offset={d+shift}')
                last = hit.z
                # Skip relief from raised road paint and expansion joints.
                found, _, _, _, obj, _ = scene.ray_cast(
                    deps, hit + Vector((0, 0, .025)), (0, 0, 1), distance=height-.025)
                if found:
                    raise ValueError(f'{obj.name} in clearance at x={x}, offset={d+shift}')
                if shift == 0.:
                    rows[i].append(round(hit.z-DATUM, 5))
    return rows


if __name__ == '__main__':
    if bpy.context.scene.get('source') != source.WEBGL_SHA256:
        raise ValueError('Open the isolated ZijingBridge.blend before verifying')
    objects = {o.name: o for o in bpy.data.collections['紫荆桥 · 实拍精修'].all_objects}
    check_structure(objects)
    profiles = check_routes(objects)
    if '--' in sys.argv:
        path = Path(sys.argv[sys.argv.index('--')+1])
        with path.open('x', encoding='utf8') as f:
            json.dump(profiles, f, separators=(',', ':'))
    print('ZijingBridge OK: 15 piers, 6 routes, 22698 vertical checks')
