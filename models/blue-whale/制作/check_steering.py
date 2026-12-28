# SPDX-License-Identifier: GPL-3.0-only
"""Check the built shield against a full steering sweep in the saved Blender model."""
import json
import sys
from math import pi
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


def geometry(obj):
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    return [obj.matrix_world @ v.co for v in mesh.vertices], [list(f.vertices) for f in mesh.polygons]


def check_fit(samples):
    # Pose samples come from the offline page, including its actual skinned shoes.
    names = ('Run.Rear.Swingarm', 'Run.BottomBracket', 'Whale fairing', 'Inner leg moulding',
             'Lower hull', 'Floor gasket', 'Treadboard')
    shells = {n: BVHTree.FromPolygons(*geometry(bpy.data.objects[n])) for n in names}
    assert len(samples) == 2
    for pose, expected in zip(samples, (0, 25)):
        assert abs(pose['speed'] * 3.6 - expected) < .01
        assert pose['meshes']
        soles = []
        for mesh in pose['meshes']:
            xyz, faces = mesh['xyz'], mesh['faces']
            soles.extend(xyz[i] for face in faces for i in face if xyz[i][2] < .31)
            legs = BVHTree.FromPolygons(xyz, faces, all_triangles=True)
            for name, shell in shells.items():
                overlap = legs.overlap(shell)
                assert not overlap, (expected, mesh['name'], name, len(overlap))
        # Guard against an empty/hidden rider or a misplaced frame of reference.
        for side in (-1, 1):
            z = min(p[2] for p in soles if p[0] * side > 0)
            assert (.24 if expected else -.01) < z < .30, (expected, side, z)
        print(f'{expected} km/h: both feet present, no overlaps with {len(shells)} body parts')


def main():
    objects = bpy.data.objects
    steer = objects['Steering']
    axis = Vector(steer['axis']).normalized()
    center = Matrix.Translation(steer.matrix_world.translation)
    fixed = ['Lower hull', 'Floor gasket', 'Treadboard', 'Lower neck', 'Bearing race', 'Lower dust seal']
    shells = {n: BVHTree.FromPolygons(*geometry(objects[n])) for n in fixed}
    # The tire's outer surface and the fork are children of different pivots.
    parts = {o.name: geometry(o) for o in steer.children_recursive
             if o.type == 'MESH' and o.name.startswith('Run.Front.')}
    assert {'Run.Front.Pneumatic', 'Run.Front.Fork', 'Run.Front.SplashGuard'} <= parts.keys()
    for n in ('Lower hull', 'Whale fairing', 'Treadboard', 'Inner leg moulding', 'Floor gasket'):
        vertices, faces = geometry(objects[n])
        shell = BVHTree.FromPolygons(vertices, faces)
        for a, b in shell.overlap(shell):
            # Adjacent faces naturally meet on their common vertices.
            assert not set(faces[a]).isdisjoint(faces[b]), ('self-intersection', n, a, b)
    print('5 body shells checked for self-intersections')
    for i in range(-110, 111):
        angle = i * .005
        pose = center @ Matrix.Rotation(angle, 4, axis) @ center.inverted()
        for n, (vertices, faces) in parts.items():
            turned = BVHTree.FromPolygons([pose @ p for p in vertices], faces)
            for label, shell in shells.items():
                overlap = turned.overlap(shell)
                assert not overlap, (angle, n, label, len(overlap))
    for z in (.30, .323, .35, .40, .45):
        inside = shells['Treadboard'].ray_cast(Vector((0, 0, z)), Vector((0, 1, 0)))[0]
        outside = shells['Lower hull'].ray_cast(Vector((0, .70, z)), Vector((0, -1, 0)))[0]
        thickness = (outside.y - inside.y) * 1000
        assert thickness > 70, (z, thickness)
        print(f'Z {1000*z:.0f} mm, footwell to wheel arch {thickness:.1f} mm')
    print(f'221 steering angles, +/-{.55 * 180 / pi:.2f} degrees, no wheel or fork overlap')

    if '--fit' in sys.argv:
        check_fit(json.load(sys.stdin))


main()
