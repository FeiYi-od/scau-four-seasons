# SPDX-License-Identifier: GPL-3.0-only
"""Install the three South District pavilions on the 06 R78 campus.
Shared scene isolation and retirement of superseded shells are handled by the caller.
"""
import importlib.util
import json
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

DISTRICTS = Path(__file__).resolve().parents[1]
SOUTH = DISTRICTS / 'south'
PLACEHOLDERS = ['华瑞亭 ｜ 693383712', '湿地水亭 ｜ 693481410']


def _load(path):
    spec = importlib.util.spec_from_file_location('r79_south_' + path.stem, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _edit(name, touched):
    ob = bpy.data.objects[name]
    if name in touched or ob.hide_render:
        raise ValueError('Check South District source: ' + name)
    ob.data = ob.data.copy()
    ob.data.name = 'R79 / ' + name
    touched.append(name)
    return ob


def _world(ob):
    return np.array([tuple(ob.matrix_world @ v.co) for v in ob.data.vertices])


def _replace_flight(touched):
    """Remove only the 13 detached old boxes and corresponding 13 nosings."""
    for name in ('R74 · 按底图台阶线修坡 · 踏步', 'R74 · 台阶防滑边'):
        ob = _edit(name, touched)
        mesh = ob.data
        p = _world(ob)
        take = (p[:, 0] > 97) & (p[:, 0] < 101) & (p[:, 1] > -465) & (p[:, 1] < -452)
        if take.sum() != 104 or any(take[a] != take[b] for a, b in (e.vertices for e in mesh.edges)):
            raise ValueError('Unexpected original landing: ' + name)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if take[v.index]], context='VERTS')
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()


def _clear_planting(touched):
    # Keep scales, rotations, species, counts and point IDs. Target Z measured
    # on the triangles of the R78 hillside rather than copied from the old roots.
    planting = {
        '乔木 1': [(53, 103.21, -452.56, (107., -453.5, 8.8723))],
        '乔木 2': [(41, 95.54, -456.56, (92., -454.2, 9.387))],
        '林下 0': [(427, 101.92, -449.05, (105., -449.1, 8.6567)),
                 (613, 95.76, -453.13, (93., -453.13, 9.2385))],
        '林下 1': [(450, 102.71, -448.04, (105., -448.04, 8.6464)),
                 (494, 101.66, -451.52, (104.6, -451.52, 8.6066)),
                 (499, 101.95, -452.98, (105.1, -453., 8.7392)),
                 (576, 100.72, -448.01, (104.22, -448., 8.6491))],
    }
    moved = []
    for key, rows in planting.items():
        ob = _edit('三馆林带 · ' + key, touched)
        for i, x, y, target in rows:
            v = ob.data.vertices[i]
            src = ob.matrix_world @ v.co
            if abs(src.x-x) + abs(src.y-y) > .025:
                raise ValueError('Unexpected tree position: ' + ob.name)
            moved.append([ob.name, i, list(src), list(target)])
            v.co = ob.matrix_world.inverted() @ Vector(target)
        ob.data.update()
    return moved


def _island_landing(touched):
    """Regrade the original crossing around the north apron of 儒亭.

    The old path ran through the columns. Keep the bank endpoints, transverse
    construction sections, piers, finish, and the uninterrupted lakeside rail.
    Leave a capped opening in the inward curb and rails on the island.
    """
    ob = _edit('滨水步桥 693481411', touched)
    mesh = ob.data
    if (len(mesh.vertices), len(mesh.polygons)) != (2976, 5648):
        raise ValueError('Unsupported R78 bridge geometry')
    old = _world(ob)
    pts = old.copy()
    top = old[304:608].reshape(76, 4, 3)
    middle = top.mean(axis=1)
    origin = np.array([-357.8465, -453.6885])
    if np.linalg.norm(middle[39, :2] - [-357.86, -451.78]) > .035:
        raise ValueError('Unsupported R78 bridge alignment')
    axis = np.array([np.sin(np.radians(6.9)), np.cos(np.radians(6.9))])
    # The inside edge of the deck overlaps the octagon edging by about 10 cm.
    # Transition onto the landing with a 5 mm rise from its edging.
    def ramp(x):
        a = np.clip(x, 0., 1.)
        return a*a*(3.-2.*a)
    i = np.arange(76)
    across = ramp((i-16)/20.) * ramp((65-i)/22.)
    offset = (4.10 - (top[39, 0, :2]-origin) @ axis)*across
    zin = top[:, 2, 2]
    profile = -5.176 + (zin[0]+5.176)*ramp((35-i)/35.) + (zin[-1]+5.176)*ramp((i-44)/31.)
    shift = np.column_stack([offset[:, None]*axis, profile-zin])
    for start in (0, 304, 608, 912, 1216, 1760, 2064, 2368):
        pts[start:start+304] += np.repeat(shift, 4, axis=0)
    # Railing uprights interpolate the exact same offsets as adjacent beams.
    for first, rail in ((1520, 912), (2672, 2064)):
        line = old[rail:rail+304, :2].reshape(76, 4, 2).mean(axis=1)
        seg = np.diff(line, axis=0)
        for j in range(30):
            start = first+8*j
            block = slice(start, start+8)
            anchor = old[block, :2].mean(axis=0)
            f = np.clip(np.sum((anchor-line[:-1])*seg, axis=1)/np.sum(seg*seg, axis=1), 0., 1.)
            k = np.argmin(np.linalg.norm(line[:-1]+f[:, None]*seg-anchor, axis=1))
            pts[block] += shift[k]*(1-f[k])+shift[k+1]*f[k]
            if first == 1520 and j in (15, 16):
                # End posts of the new passage; keep them on the closed side.
                end = 38 if j == 15 else 41
                side = -1 if j == 15 else 1
                center = pts[rail+end*4:rail+end*4+4].mean(axis=0)
                pts[block, :2] += center[:2]+side*.080*np.array([axis[1], -axis[0]])-pts[block, :2].mean(axis=0)
    for j in range(4):
        start = 2912+8*j
        center = old[start:start+8, :2].mean(axis=0)
        idx = np.argmin(np.linalg.norm(middle[:, :2]-center, axis=1))
        for p in (start, start+32):
            pts[p:p+8] += shift[idx]
    near = np.linalg.norm(pts[:608, :2]-origin, axis=1).min()
    if near < 4.03 or not np.allclose(shift[[0, -1]], 0):
        raise ValueError('Ruting deck clearance failure')
    inv = ob.matrix_world.inverted()
    for v, pos in zip(mesh.vertices, pts):
        v.co = inv @ Vector(pos)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    remove = []
    for start, material in ((608, 1), (912, 2), (1216, 2)):
        remove.extend(bm.verts[start+4*39:start+4*41])
        for ring, reverse in ((38, False), (41, True)):
            vs = bm.verts[start+4*ring:start+4*ring+4]
            cap = bm.faces.new(vs[::-1] if reverse else vs)
            cap.material_index = material
    bmesh.ops.delete(bm, geom=remove, context='VERTS')
    if not all(e.is_manifold for e in bm.edges):
        raise ValueError('Bridge edge not capped')
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return {'landingZ': -5.176, 'minRadiusAtSection': float(near),
            'opening': float(np.linalg.norm(pts[912+38*4]-pts[912+41*4])),
            'maxCenterlineGrade': float(np.max(np.abs(np.diff(profile)) /
                    np.linalg.norm(np.diff((middle+shift)[:, :2],axis=0),axis=1)))}


def _add(parent, name, scene, finishes):
    module = _load(SOUTH/(name+'.py'))
    m = scene.MeshCollector()
    m.district = 'south'
    module.build(m)
    site = m.sites[module.SITE]
    pack = bpy.data.collections.new('R79 / ' + site['name'])
    parent.children.link(pack)
    root = bpy.data.objects.new('R79 / ' + site['id'], None)
    pack.objects.link(root)
    ox, oy = site['xy']
    root.empty_display_type = 'CIRCLE'
    root.empty_display_size = .70
    root.location = (ox, oy, module.PAD_Z)
    root['site'] = site['id']
    root['parcel'] = site['pad']
    palette = {}
    for idx, part in enumerate(site['parts']):
        label = part['name']
        tag = f"{site['id']} {idx:03d} / {label}"
        me = bpy.data.meshes.new(tag)
        me.from_pydata([(x-ox, y-oy, z) for x,y,z in part['verts']], [], part['faces'])
        me.update()
        if me.validate(verbose=False):
            raise RuntimeError('Invalid Blender mesh: ' + tag)
        ob = bpy.data.objects.new(tag, me)
        pack.objects.link(ob)
        ob.parent = root
        ob['part'] = label
        ob['site'] = site['id']
        color = part['material']
        ob['swatch'] = color
        if color not in palette:
            mat = bpy.data.materials.new('R79 / ' + color)
            bs = mat.node_tree.nodes['Principled BSDF']
            bs.inputs['Base Color'].default_value = tuple((c/255.)**2.2 for c in scene.color(color))+(1.,)
            bs.inputs['Roughness'].default_value = .64
            palette[color] = mat
        me.materials.append(palette[color])
        finishes.dress(ob)
    return site['id']


def install(parent):
    touched = []
    for name in PLACEHOLDERS:
        ob = bpy.data.objects[name]
        if len(ob.data.vertices) != 440:
            raise ValueError('Not the original placeholder: ' + name)
        ob.hide_render = ob.hide_viewport = True
    _replace_flight(touched)
    moves = _clear_planting(touched)
    bridge = _island_landing(touched)
    scene = _load(DISTRICTS/'scene.py')
    finishes = _load(SOUTH/'materials.py')
    sites, views = [], []
    brief = {1: '长阶与重檐仰视', 2: '匾额与楹联', 8: '紫荆路至树木园俯视'}
    for key, label, ids in [('huarui', '华瑞亭', (0, 3, 4)), ('ruting', '儒亭', (0, 2, 3)),
                            ('linfeng', '林风亭', (1, 2, 8))]:
        sites.append(_add(parent, key, scene, finishes))
        info = json.loads((SOUTH/(key+'.json')).read_text(encoding='utf8'))['sites'][0]
        for i in ids:
            shot = info['views3d'][i]
            caption = brief[i] if key == 'linfeng' else shot['name']
            views.append([key+'_'+str(i), label+' · '+caption,
                          shot['eye'], shot['target'], shot['lens']])
    return {'sites': sites, 'views': views, 'hidden': PLACEHOLDERS, 'touched': touched,
            'rutingBridge': bridge, 'planting': moves}
