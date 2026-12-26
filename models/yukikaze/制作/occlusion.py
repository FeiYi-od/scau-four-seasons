# SPDX-License-Identifier: GPL-3.0-only
"""Short-range contact shading for the offline GLB, in linear space.

Use the still geometry for occlusion, never bake the positions of moving
doors, rescue gear or mounts onto the deck. Cycles has its own indirect light.
"""
from math import cos, sin, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np


def bake(scene):
    positions, faces, fixed = [], [], []
    offset = 0
    for ob in scene.objects:
        if ob.type != 'MESH' or ob.parent or ob.name.startswith((
                'Ensign','Rig_','Door_','Seat_','Helm_','Shell_Slide_','Shell_Boat',
                'Shell_Ring','Shell_Life','Shell_Screw','Shell_Rudder')):
            continue
        m = ob.data
        xyz = np.empty(len(m.vertices)*3,'f')
        ids = np.empty(len(m.loop_triangles)*3,'i')
        m.vertices.foreach_get('co',xyz)
        m.loop_triangles.foreach_get('vertices',ids)
        positions.append(xyz.reshape(-1,3) @ np.array(ob.matrix_world.to_3x3()).T + np.array(ob.matrix_world.translation))
        faces.append(ids.reshape(-1,3)+offset)
        offset += len(m.vertices)
        if ob.name not in ('Shell_Port','Shell_Starboard','Shell_01_Hull','Shell_05_Aerials'):
            fixed.append(ob)
    tree = BVHTree.FromPolygons(np.vstack(positions).tolist(),np.vstack(faces).tolist(),all_triangles=True)
    rays = []
    for i in range(16):
        z = 1-(i+.5)/8
        d = sqrt(1-z*z)
        rays.append(Vector((d*cos(2.399963*i),d*sin(2.399963*i),z)))
    for ob in fixed:
        m = ob.data
        layer = m.color_attributes.new(name='Cavity',type='BYTE_COLOR',domain='POINT')
        colors = np.ones((len(m.vertices),4),'f')
        matrix = ob.matrix_world
        basis = matrix.to_3x3().inverted_safe().transposed()
        for j, vertex in enumerate(m.vertices):
            n = (basis @ vertex.normal).normalized()
            p = matrix @ vertex.co+n*.006
            weight = .001
            coverage = 0.
            for ray in rays:
                dot = n.dot(ray)
                if dot <= 0:
                    continue
                weight += dot
                hit = tree.ray_cast(p,ray,.85)[3]
                if hit is not None:
                    coverage += dot*(1-hit/.85)**2
            colors[j,:3] = 1.-.49*coverage/weight
        layer.data.foreach_set('color',colors.ravel())
        m.color_attributes.active_color = layer
