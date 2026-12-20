"""Export a Blender workshop or another WS-tagged model as a v1 content pack.

Use Blender's bundled Python. No add-ons or operator UI context required.
The interchange subset is intentionally narrow. See docs/workshop.md.
"""
import gzip
import json
import math
from pathlib import Path
import re
import struct
import sys
import zlib

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import numpy as np

AXIS = Matrix(((1., 0., 0.), (0., 0., 1.), (0., -1., 0.)))
KEY = re.compile(r"[a-z][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*")


def require(cond, message):
    if not cond:
        raise ValueError(message)


def vec(value):
    result = [round(float(v), 6) or 0 for v in value]
    require(all(math.isfinite(v) and abs(v)<=100000 for v in result), 'Vector outside world bounds')
    return result


def position(o):
    return AXIS @ o.matrix_world.translation


def check_key(key):
    require(isinstance(key, str) and KEY.fullmatch(key) and len(key) <= 100
            and not {'__proto__', 'prototype', 'constructor'}.intersection(key.split('.')),
            f'Invalid persistent key: {key!r}')
    return key


def label(value, field):
    require(isinstance(value, str) and 0 < len(value.strip()) <= 80,
            field + ': use a name of 1–80 characters')
    return value.strip()


def positive(value, note):
    require(isinstance(value, (int, float)) and math.isfinite(value) and 0 < value <= 10000, note)
    return value


def marker_geometry(o):
    """Empty CUBE/SPHERE display size is a half extent, offset is at its centre."""
    require(o.type == 'EMPTY', f'{o.name}: use a dedicated empty for each body and zone')
    mat = o.matrix_world.to_3x3()
    require(mat.determinant() > 0, f'{o.name}: mirrored or zero size marker')
    rotation = mat.normalized()
    require(rotation.is_orthogonal, f'{o.name}: bake shear before export')
    yaw = AXIS @ rotation @ AXIS.transposed()
    xyz = vec(yaw.to_euler('ZYX'))
    half = [positive(mat.col[i].length * o.empty_display_size, o.name) for i in [0, 2, 1]]
    return xyz, half


def entity(o, asset, tagged):
    k, role = o['ws_id'], o.get('ws_role')
    require(o.type == 'EMPTY', k + ': put the ID on an Empty, parent the mesh to it')
    require(isinstance(role, str), k + ': missing ws_role')
    item = dict(id=k, name=label(o.get('ws_label'), k), p=vec(position(o)))
    if 'ws_stair' in o:
        require(role == 'fixed' and o.empty_display_type == 'CUBE', k + ': a step must be a fixed box')
        item['stair'] = check_key(o['ws_stair'])
    if 'ws_tags' in o:
        item['tags'] = [check_key(s.strip()) for s in o['ws_tags'].split(',')]
        require(len(item['tags']) <= 24, k + ': too many tags')
    if role == 'anchor':
        focus = o.get('ws_target')
        require(focus is not None and focus.name in bpy.context.scene.objects, k + ': missing focus marker')
        require((position(focus)-position(o)).length > .001, k + ': separate the focus and anchor')
        item['anchor'] = dict(target=vec(position(focus)), travel=bool(o.get('ws_travel', True)))
        return item
    xyz, half = marker_geometry(o)
    size = vec([2*h for h in half])
    require(min(size)>0 and max(size)<=10000, k + ': unsupported marker size')
    if role in ('sensor', 'zone'):
        require(o.empty_display_type == 'CUBE' and not any(xyz), k + ': use an axis-aligned box zone')
        item['zone'] = dict(size=size)
        if role == 'sensor':
            item['zone']['door'] = True
        if o.get('ws_place'):
            item['zone'].update(place=True, priority=o.get('ws_priority', 0))
        return item

    require(role in ('dynamic', 'fixed', 'slider'), k + ': unknown role ' + role)
    body = dict(mode='kinematic' if role == 'slider' else role)
    if o.empty_display_type == 'SPHERE':
        require(max(half)-min(half) < 1e-5, k + ': expected a sphere')
        body.update(shape='ball', radius=round(half[0], 6))
    else:
        require(o.empty_display_type == 'CUBE', k + ': expected a box marker')
        body.update(shape='box', size=size)
    if any(xyz):
        if role == 'dynamic':
            # Yaw is unambiguous even when Euler decomposition flips near a half turn.
            rotated = AXIS @ o.matrix_world.to_3x3().normalized() @ AXIS.transposed()
            require((rotated.col[1]-Vector((0,1,0))).length < .00001, k + ': keep dynamic items upright')
            item['yaw'] = round(math.atan2(rotated[0][2], rotated[2][2]), 6)
        else:
            require(role == 'fixed' and 'stair' not in item,
                    k + ': keep stair runs and sliding panels aligned with the world axes')
            body['rotation'] = xyz
    item['body'] = body
    for field in ('friction', 'restitution', 'mass'):
        value = o.get('ws_' + field)
        if value is not None:
            body[field] = value
    require(0 <= body.get('friction', 0) <= 3, k + ': friction outside 0–3')
    require(0 <= body.get('restitution', 0) <= 1, k + ': restitution outside 0–1')
    if 'mass' in body:
        positive(body['mass'], k + ': expected positive mass')
    if role == 'dynamic':
        require('mass' in body, k + ': set ws_mass in kg')
        allowed = {'ball'} if body['shape'] == 'ball' else {'box', 'crate', 'bench'}
        require(o.get('ws_view') in allowed, k + ': select a compatible dynamic prefab')
        item['view'] = dict(kind=o['ws_view'])
        if o.get('ws_color'):
            require(re.fullmatch('#[a-fA-F0-9]{6}', o['ws_color']), k + ': expected #RRGGBB')
            item['view']['color'] = o['ws_color']
        if o['ws_view'] == 'bench':
            w, h, d = body['size']
            require(.24 <= h <= .78 and .18 <= d <= .8, k + ': seat dimensions')
            places = [('middle', 0)] if w < 1.6 else [('left', -.58), ('middle', 0), ('right', .58)]
            item['seat'] = dict(slots=[dict(id=name, at=[x, h / 2, 0], height=h, depth=d) for name, x in places])
        if 'ws_reach' in o:
            item['grip'] = dict(reach=positive(o['ws_reach'], k + ': invalid reach'))
    if role == 'slider':
        require(body['shape'] == 'box', k + ': a sliding door must be a box')
        sensor, end = o.get('ws_sensor'), o.get('ws_end')
        require(sensor is not None and sensor in tagged and sensor['ws_role'] == 'sensor',
                k + ': sensor must be a WS door sensor')
        require(end is not None and end.name in bpy.context.scene.objects, k + ': missing travel endpoint')
        delta = position(end)-position(o)
        require(delta.length >= .01, k + ': door travel under 1 cm')
        item['view'] = dict(kind='node', asset=asset, node=label('ws_' + k.replace('.', '__'), k))
        item['slide'] = dict(gate=sensor['ws_id'], travel=vec(delta), seconds=positive(o['ws_seconds'], k))
        if 'ws_delay' in o:
            require(0 <= o['ws_delay'] <= 20, k + ': delay outside 0–20 seconds')
            item['slide']['delay'] = o['ws_delay']
    return item


def compile_pack():
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    require(scene.unit_settings.system == 'METRIC' and abs(scene.unit_settings.scale_length-1.) < 1e-6,
            'Set scene units to metres at scale 1')
    package = check_key(scene.get('ws_package'))
    model = scene.get('ws_asset')
    title = label(scene.get('ws_label'), 'Map title')
    require(isinstance(model, str) and re.fullmatch('[a-z][a-zA-Z0-9_-]*', model), 'Invalid model slug')
    check_key(model)
    tagged = [o for o in scene.objects if 'ws_id' in o]
    tagged.sort(key=lambda x: check_key(x['ws_id']))
    shell = dict(id=check_key(package+'.shell'), name=label(title+' · 建筑', package), p=[0, 0, 0],
                 view=dict(kind='model', asset=model))
    known = {shell['id']}
    entities = [shell]
    for o in tagged:
        key = o['ws_id']
        require(key not in known, key+': duplicate ID. Keep the original, assign a new ID to its copy')
        require(key.startswith(package+'.'), key + ': expected namespace ' + package)
        known.add(key)
        entities.append(entity(o, model, tagged))
    spawn = scene.get('ws_spawn')
    require(spawn in tagged and spawn['ws_role'] == 'anchor', 'Missing player start')
    return dict(schema=1, id=package, map=package, title=title, spawn=spawn['ws_id'],
                models={model:'models/'+model+'.glb.gz'}, entities=entities)


def emit_primitive_groups(pack):
    """Batch by shader group. Preserve stable ID and author object per range."""
    scene = bpy.context.scene
    graph = bpy.context.evaluated_depsgraph_get()
    shell = pack['entities'][0]['id']
    entities = {e['id']: e for e in pack['entities']}
    groups = {}
    for o in sorted(scene.objects, key=lambda o: o.name):
        if o.hide_render or o.get('ws_exclude'):
            continue
        require(o.instance_type == 'NONE', o.name+': realize instances or set ws_exclude')
        if o.type in {'EMPTY','LIGHT','CAMERA','ARMATURE','LIGHT_PROBE','SPEAKER'}:
            continue
        require(o.type == 'MESH', o.name+': convert to mesh or set ws_exclude')
        require(o.name in bpy.context.view_layer.objects, o.name+': include the mesh in the active View Layer')
        marker = o
        while marker is not None and 'ws_id' not in marker:
            marker = marker.parent
        role = marker['ws_role'] if marker else 'fixed'
        if role == 'dynamic':
            # Runtime primitives. The author's proxy must not travel in the shell.
            continue
        require(role in ('fixed', 'slider', 'zone'), o.name + ': geometry on a sensor or anchor')
        owner = marker['ws_id'] if marker else shell
        parent = owner if role == 'slider' else shell
        origin = Vector(entities[parent]['p'])
        evaluated = o.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        try:
            transform = evaluated.matrix_world
            coords = [AXIS @ (transform @ v.co) - origin for v in mesh.vertices]
            mirrored = transform.to_3x3().determinant() < 0
            materials = []
            for slot in evaluated.material_slots:
                m = slot.material
                require(m is not None, o.name+': empty material slot')
                kind = m.get('ws_surface', 'matte')
                require(kind in STYLES, m.name + ': unknown WS shading group')
                materials.append((kind, tuple(m.diffuse_color[:3])))
            require(materials or not mesh.polygons, o.name + ': missing material')
            mesh.calc_loop_triangles()
            for tri in mesh.loop_triangles:
                style, color = materials[tri.material_index]
                points = tuple(coords[i] for i in tri.vertices)
                if mirrored:
                    points = points[::-1]
                n = (points[1]-points[0]).cross(points[2]-points[0])
                if n.length < 1e-7:
                    continue
                n.normalize()
                group = groups.setdefault((parent, style), [])
                group.append((points, n, color, o.name, owner))
        finally:
            evaluated.to_mesh_clear()
    return groups


# Roughness, metalness, opacity, emission. Color comes from each face's material.
STYLES = {
    'matte': (.80, .015, 1., 0.),
    'concrete': (.88, .0, 1., 0.),
    'paint': (.47, .11, 1., 0.),
    'metal': (.39, .46, 1., 0.),
    'glass': (.21, .10, .34, 0.),
    'light': (.35, .05, 1., .72),
}


def grain():
    """Periodic micro-grain for cast surfaces, independent of scene scale."""
    res = 256
    rows, cols = np.indices((res, res), dtype=float)
    lum = np.full((res, res), 244.)
    for span, gain in [(5, 3), (21, 1.8), (128, 2.), (256, 5.5)]:
        f, j = np.modf(rows * span / res)
        g, i = np.modf(cols * span / res)
        i = i.astype(int)
        j = j.astype(int)
        rng = np.random.default_rng(78450+span)
        table = rng.normal(0, gain, size=(span, span))
        for dx in (0, 1):
            for dy in (0, 1):
                lum += (g if dx else 1.-g)*(f if dy else 1.-f)*table[(i+dx) % span, (j+dy) % span]
    pixels = np.clip(lum, 197., 255.).astype('u1')
    raw = b''.join(b'\x00'+r.tobytes() for r in pixels)

    def chunk(kind, data):
        return struct.pack('>I', len(data))+kind+data+struct.pack('>I', zlib.crc32(kind+data))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>2I5B', res, res, 8, 0, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def occlusion(groups, shell):
    """Short-range occlusion only. Sun and shadows are evaluated by the engine."""
    pts = []
    for (owner, style), group in groups.items():
        if owner == shell and style not in ('glass', 'light'):
            for triangle, *_ in group:
                pts.extend(triangle)
    if not pts:
        return lambda p, n: 1.
    v = BVHTree.FromPolygons(pts, [(i, i+1, i+2) for i in range(0, len(pts), 3)], all_triangles=True)
    cache = {}

    def ao(point, n):
        key = tuple(round(a, 4) for a in (*point, *n))
        if key in cache:
            return cache[key]
        start = point + n * .012
        u = n.orthogonal().normalized()
        w = n.cross(u)
        shadow = 0
        for a, b in [(1, 1),(-1, 1),(1,-1),(-1,-1),(0,0),(2,0),(-2,0),(0,2),(0,-2)]:
            ray = (n + u*a + w*b).normalized()
            hit = v.ray_cast(start, ray, .92)
            if hit[0] is not None:
                shadow += (1.-hit[-1]/.92)**1.6
        cache[key] = max(.46, 1-shadow*.061)
        return cache[key]
    return ao


def cooked_glb(pack):
    groups = emit_primitive_groups(pack)
    source = pack['entities'][0]['id']
    ambient = occlusion(groups, source)
    binary = bytearray()
    gltf = dict(asset=dict(generator='WS · Blender content export 1', version='2.0'),
                meshes=[], materials=[], nodes=[], accessors=[], bufferViews=[],
                scene=0, scenes=[dict(nodes=[])])

    def raw(data, target=None):
        binary.extend(bytes(-len(binary) % 4))
        item = dict(buffer=0, byteOffset=len(binary), byteLength=len(data))
        if target:
            item['target'] = target
        gltf['bufferViews'].append(item)
        binary.extend(data)
        return len(gltf['bufferViews'])-1

    def attribute(values, fmt, code, kind, indices=False, norm=False, bounds=False):
        array = np.array(values, dtype=fmt)
        info = dict(bufferView=raw(array.tobytes(), 34963 if indices else 34962),
                    componentType=code, count=len(array), type=kind)
        if norm:
            info['normalized'] = True
        if bounds:
            info.update(min=array.min(axis=0).tolist(), max=array.max(axis=0).tolist())
        gltf['accessors'].append(info)
        return len(gltf['accessors'])-1

    mats = {}
    for style in sorted({category for _, category in groups}):
        rough, metallic, alpha, emission = STYLES[style]
        pbr = dict(baseColorFactor=[1.,1.,1.,alpha], roughnessFactor=rough, metallicFactor=metallic)
        if style == 'concrete':
            gltf['images'] = [dict(bufferView=raw(grain()), mimeType='image/png')]
            gltf['textures'] = [dict(source=0)]
            pbr['baseColorTexture'] = dict(index=0)
        m = dict(name=style, pbrMetallicRoughness=pbr)
        if emission:
            m['emissiveFactor'] = [round(emission*x, 4) for x in (1., .83, .54)]
        if alpha < 1:
            m.update(alphaMode='BLEND', doubleSided=True)
        mats[style] = len(gltf['materials'])
        gltf['materials'].append(m)

    def part(group, style, static):
        vertices, normals, colors, tex, indices, mapping = [], [], [], [], [], []
        keys = {}
        for points, n, color, obj, source_id in group:
            if not mapping or mapping[-1][0] != obj:
                mapping.append([obj, source_id, len(indices)//3, 0])
            mapping[-1][-1] += 1
            axis = max(range(3), key=lambda i: abs(n[i]))
            for pt in points:
                key = (*pt, *vec(n), *color)
                if key not in keys:
                    keys[key] = len(vertices)
                    vertices.append(tuple(pt))
                    normals.append(vec(n))
                    shade = ambient(pt, n) if static and style not in ('glass', 'light') else 1.
                    colors.append([max(0, min(255, round(v*shade*255))) for v in color] + [255])
                    tex.append([pt[(axis+1)%3]/2.8, pt[(axis+2)%3]/2.8])
                indices.append(keys[key])
        attrs = dict(POSITION=attribute(vertices, '<f', 5126, 'VEC3', bounds=True),
                     NORMAL=attribute(normals, '<f', 5126, 'VEC3'),
                     COLOR_0=attribute(colors, 'u1', 5121, 'VEC4', norm=True))
        if style == 'concrete':
            attrs['TEXCOORD_0'] = attribute(tex, '<f', 5126, 'VEC2')
        fmt, code = ('<H',5123) if len(vertices)<65535 else ('<I',5125)
        return dict(attributes=attrs, indices=attribute(indices, fmt, code, 'SCALAR', indices=True),
                    material=mats[style], extras=dict(wsSourceRanges=mapping))

    names = set()
    triangles = 0
    for entity in pack['entities']:
        view = entity.get('view') or {}
        if view.get('kind') not in ('node', 'model'):
            continue
        name = view.get('node', 'architecture')
        require(name not in names, 'Two transforms map to node '+name)
        names.add(name)
        model = dict(name=name, primitives=[])
        identity = entity['id']
        for (owner, style), group in sorted(groups.items()):
            if owner == identity:
                model['primitives'].append(part(group, style, owner == source))
                triangles += len(group)
        require(model['primitives'], identity + ': no visible geometry')
        gltf['scenes'][0]['nodes'].append(len(gltf['nodes']))
        gltf['nodes'].append(dict(name=name, mesh=len(gltf['meshes']), translation=entity['p'],
                                  extras=dict(wsId=identity)))
        gltf['meshes'].append(model)
    gltf['buffers'] = [dict(byteLength=len(binary))]
    binary.extend(bytes(-len(binary) % 4))
    desc = json.dumps(gltf, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')
    desc += b' '*(-len(desc)%4)
    result = (struct.pack('<4sII', b'glTF', 2, 28+len(desc)+len(binary)) +
              struct.pack('<I4s', len(desc), b'JSON') + desc +
              struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    print('Geometry', triangles, 'triangles', len(groups), 'draw groups')
    return result


def publish(destination, replace=False):
    scene = bpy.context.scene
    data = compile_pack()
    json_path = destination/'content'/'packs'/(data['id']+'.json')
    path = destination/'public'/data['models'][scene['ws_asset']]
    for p in [path, json_path]:
        require(replace or not p.exists(), f'{p} already exists. Choose a fresh export directory or --replace')
        p.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False)+'\n'
    model = bytearray(gzip.compress(cooked_glb(data), compresslevel=9, mtime=0))
    model[9] = 255
    print(len(model), 'compressed bytes,', len(data['entities']), 'logical entities')
    path.write_bytes(model)
    json_path.write_text(text, encoding='utf-8')
    return json_path, path


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:]
    publish(Path(args[0]).resolve(), '--replace' in args[1:])
