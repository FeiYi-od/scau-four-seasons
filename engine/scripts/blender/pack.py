"""Read one collection, bake a temporary GLB, and never write the source .blend."""
import gzip
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import re
import struct
import sys

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('ws_markers', Path(__file__).resolve().parents[1]/'workshop'/'export.py')
ws = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ws)
require, check, axis, vec = ws.require, ws.check_key, ws.AXIS, ws.vec
sha = lambda data: hashlib.sha256(data).hexdigest()
node_id = lambda ident: 'ws_'+sha(ident.encode())[:20]
front = Vector((0., 1., 0.))


def safe(name):
    require(isinstance(name, str) and 0 < len(name) <= 255 and not re.search(r'[/\\\x00-\x1f]', name),
            'source-name: use a name without a file path')
    return name


def inventory():
    scene = bpy.context.scene
    return dict(schema=1, file=safe(Path(bpy.data.filepath).name), system=scene.unit_settings.system,
                scale=scene.unit_settings.scale_length, collections=[
        dict(name=c.name, package=c.get('ws_package'), objects=[
            dict(name=o.name, type=o.type, parent=o.parent and o.parent.name,
                 id=o.get('ws_id'), role=o.get('ws_role'), part=o.get('ws_part'), p=vec(ws.position(o)))
            for o in sorted(c.all_objects, key=lambda x: x.name)])
        for c in scene.collection.children_recursive])


def annotate(c, objects, settings):
    """Optional JSON bindings are applied only in this unsaved background session."""
    by_name = {o.name: o for o in objects}
    require(len(by_name) == len(objects), 'ambiguous-object-name')
    require(set(settings) <= {'schema', 'collection', 'objects'} and settings['schema'] == 1, 'annotations-schema')
    def apply(item, values, fields):
        require(isinstance(values, dict), 'annotations-object')
        for key, value in values.items():
            require(key in fields, 'unknown-property: '+key)
            if key in {'ws_id', 'ws_package'}:
                require(key not in item or value == item[key], 'identity-conflict: '+item.name)
            if key in {'ws_host', 'ws_target', 'ws_spawn', 'ws_gate', 'ws_pocket', 'ws_hinge', 'ws_end'}:
                require(isinstance(value, str) and value in by_name, 'missing-link: '+str(value))
                value = by_name[value]
            item[key] = value
    apply(c, settings.get('collection', {}), {'ws_package', 'ws_map', 'ws_asset', 'ws_label', 'ws_requires', 'ws_spawn'})
    for name, values in settings.get('objects', {}).items():
        require(name in by_name, 'missing-object: '+name)
        apply(by_name[name], values, {'ws_id', 'ws_role', 'ws_label', 'ws_tags', 'ws_mass', 'ws_reach',
              'ws_height', 'ws_depth', 'ws_host', 'ws_target', 'ws_travel', 'ws_shape',
              'ws_exclude', 'ws_collision_only', 'ws_surface', 'ws_friction', 'ws_restitution', 'ws_place', 'ws_priority',
              'ws_gate', 'ws_pocket', 'ws_hinge', 'ws_end', 'ws_seconds',
              'ws_part', 'ws_max_speed', 'ws_summon', 'ws_parking', 'ws_width', 'ws_angle', 'ws_accent'})


def rotation(o):
    m = o.matrix_world.to_3x3()
    require(m.determinant() > 0, 'mirrored-or-empty: '+o.name)
    r = m.normalized()
    require(r.is_orthogonal, 'shear: '+o.name)
    return r


def yaw(r, key):
    require((r.col[2]-Vector((0., 0., 1.))).length < .00001, 'upright-required: '+key)
    return round(math.atan2(-r[0][1], r[1][1]), 6) or 0


def body_for(o, parts):
    key, role, r = o['ws_id'], o['ws_role'], rotation(o)
    proxy = o.type == 'EMPTY' and o.empty_display_type in ('CUBE', 'SPHERE')
    require(proxy or o.type in ('EMPTY', 'MESH'), 'body-type: '+key)
    hidden = o.get('ws_collision_only', False)
    require((hidden and role == 'fixed' and proxy and not parts) or (not hidden and parts), 'body-geometry: '+key)
    if parts:
        # Evaluated vertices include bevels, modifiers and child transforms.
        # Rotation is removed before measuring the oriented contact volume.
        low, high = Vector((1e10,)*3), Vector((-1e10,)*3)
        for _, mesh, matrix in parts:
            local = r.transposed().to_4x4() @ matrix
            for vertex in mesh.vertices:
                v = local @ vertex.co
                for i in range(3):
                    low[i], high[i] = min(low[i], v[i]), max(high[i], v[i])
        centre = r @ ((low+high)*.5)
        spans = high-low
    if proxy:
        half = Vector([o.matrix_world.col[i].to_3d().length*o.empty_display_size for i in range(3)])
        pos = o.matrix_world.translation
        if parts:
            delta = r.transposed() @ (centre-pos)
            require(all(abs(delta[i])+spans[i]*.5 <= half[i]+.025 for i in range(3)), 'mesh-outside-proxy: '+key)
            require(all(spans[i] >= half[i]*1.4 for i in range(3)), 'loose-proxy: '+key)
        centre, spans = pos, half*2
    size = vec((spans.x, spans.z, spans.y))
    require(min(size) >= .001, 'degenerate-body: '+key)
    shape = o.get('ws_shape', 'ball' if proxy and o.empty_display_type == 'SPHERE' else 'box')
    require(shape in ('box', 'ball'), 'body-shape: '+key)
    if role == 'panel':
        require(shape == 'box' and 'ws_mass' not in o, 'panel-box: '+key)
    body = dict(mode='kinematic' if role == 'panel' else role, shape=shape)
    if shape == 'ball':
        require(min(size) >= .98*max(size), 'not-a-sphere: '+key)
        body['radius'] = round(max(size)*.5, 6)
    else:
        body['size'] = size
    for field in ('surface', 'friction', 'restitution', 'mass'):
        if 'ws_'+field in o:
            body[field] = o['ws_'+field]
    if role == 'dynamic':
        ws.positive(body.get('mass'), 'positive-mass: '+key)
    return Matrix.Translation(centre) @ r.to_4x4(), body


def panel(o, frame, objects, link):
    """Markers stay in Blender space. Rapier rotates about a local Y axis
    inside the centred rigid frame, or translates along a world vector."""
    key = o['ws_id']
    def zone(field):
        obj = o.get('ws_'+field)
        require(obj in objects and obj.get('ws_role') == 'zone', 'panel-'+field+': '+key)
        return obj['ws_id']
    motion = dict(manual=True, gate=zone('gate'),
                  seconds=ws.positive(o.get('ws_seconds', .6), 'panel-seconds: '+key))
    if 'ws_pocket' in o:
        motion['pocket'] = zone('pocket')
    require(('ws_hinge' in o) != ('ws_end' in o), 'panel-motion: '+key)
    kind = 'hinge' if 'ws_hinge' in o else 'end'
    marker = o['ws_'+kind]
    require(marker in objects and marker.type == 'EMPTY' and 'ws_id' not in marker
            and marker.name in bpy.context.view_layer.objects, 'panel-marker: '+key)
    point = marker.matrix_world.translation
    link['marker'] = dict(kind=kind, object=safe(marker.name), p=vec(axis @ point))
    if kind == 'hinge':
        angle = o.get('ws_angle')
        require(isinstance(angle, (float, int)) and not isinstance(angle, bool)
                and .01 <= abs(angle) <= math.pi, 'panel-angle: '+key)
        pivot = vec(axis @ (frame.inverted() @ point))
        pivot[1] = 0
        motion['hinge'] = dict(pivot=pivot, angle=angle)
    else:
        require('ws_angle' not in o, 'panel-end-angle: '+key)
        motion['travel'] = vec(axis @ (point-frame.translation))
    return motion


def evaluated(o, graph):
    obj = o.evaluated_get(graph)
    mesh = bpy.data.meshes.new_from_object(obj, preserve_all_data_layers=True, depsgraph=graph)
    require(len(mesh.polygons), 'empty-mesh: '+o.name)
    for i, slot in enumerate(obj.material_slots):
        require(slot.material, 'empty-material: '+o.name)
        mesh.materials[i] = slot.material
    # Unused generated UV seams increase vertices and Blender's bevel
    # interpolation can jitter their last bit between identical exports.
    # Keep full UV precision whenever an image or a shader group needs it.
    if not any(m.node_tree and any(n.type in ('TEX_IMAGE', 'GROUP', 'UVMAP') for n in m.node_tree.nodes)
               for m in mesh.materials):
        while mesh.uv_layers:
            mesh.uv_layers.remove(mesh.uv_layers[0])
    return o, mesh, obj.matrix_world.copy()


def bake(stage, key, group, frame):
    inverse = frame.inverted()
    prepared = []
    for _, mesh, matrix in group:
        mesh.transform(inverse @ matrix)
        if matrix.to_3x3().determinant() < 0:
            mesh.flip_normals()
        item = bpy.data.objects.new('WS_part', mesh)
        stage.collection.objects.link(item)
        prepared.append(item)
    bpy.ops.object.select_all(action='DESELECT')
    for item in prepared:
        item.select_set(True)
    bpy.context.view_layer.objects.active = prepared[0]
    if len(prepared)>1:
        bpy.ops.object.join()
    item = prepared[0]
    item.name = node_id(key)
    require(item.name == node_id(key), 'node-name-conflict: '+key)
    return item


def build(collection, config):
    scene = bpy.context.scene
    require(scene.unit_settings.system == 'METRIC' and abs(scene.unit_settings.scale_length-1.) < .000001,
            'unit-mismatch: use METRIC at scale 1')
    objects = set(collection.all_objects)
    if config:
        annotate(collection, objects, config)
    package = check(collection.get('ws_package'))
    map_id = check(collection.get('ws_map', package))
    asset = check(collection.get('ws_asset', package))
    vehicles = [o for o in objects if o.get('ws_role') == 'vehicle']
    if vehicles:
        require(len(vehicles) == 1, 'one-vehicle-per-collection')
        spec = importlib.util.spec_from_file_location('ws_vehicle', Path(__file__).with_name('vehicle.py'))
        rig = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(rig)
        return rig.build(sys.modules[__name__], collection, objects, vehicles[0])
    require(not any('ws_part' in o for o in objects), 'missing-vehicle-root')
    shell = check(package+'.shell')
    title = ws.label(collection.get('ws_label', collection.name), package)
    entities = {shell:dict(id=shell, name=title, p=[0, 0, 0], view=dict(kind='model', asset=asset))}
    links = {shell:dict(role='collection', object=safe(collection.name), pieces=[])}
    bindings, parts, frames = {}, {shell:[]}, {}
    special = {'fixed', 'dynamic', 'panel', 'seat', 'anchor', 'zone'}
    for o in sorted(objects, key=lambda x: x.name):
        if 'ws_id' not in o and 'ws_role' not in o:
            continue
        key, role = check(o.get('ws_id')), o.get('ws_role')
        require(key.startswith(package+'.'), 'id-namespace: '+key)
        require(key not in links, 'duplicate-id: '+key)
        require(role in special and not o.get('ws_exclude'), 'unknown-role: '+key)
        require(o.name in bpy.context.view_layer.objects, 'inactive-marker: '+key)
        bindings[key] = o
        links[key] = dict(role=role, object=safe(o.name), pieces=[])
        if role in ('fixed', 'dynamic', 'panel'):
            parts[key] = []
        else:
            require(o.type == 'EMPTY', 'expected-empty: '+key)
        if 'ws_reach' in o:
            require(role == 'dynamic', 'grip-requires-dynamic: '+key)
        if any(field in o for field in ('ws_gate', 'ws_pocket', 'ws_hinge', 'ws_end', 'ws_seconds', 'ws_angle')):
            require(role == 'panel', 'panel-role: '+key)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    for o in sorted(objects, key=lambda x: x.name):
        if o.hide_render or o.get('ws_exclude'):
            continue
        require(o.instance_type == 'NONE', 'realize-instances: '+o.name)
        if o.type in {'LIGHT', 'EMPTY', 'CAMERA', 'LIGHT_PROBE', 'SPEAKER'}:
            continue
        require(o.type == 'MESH' and o.name in bpy.context.view_layer.objects, 'visible-mesh-required: '+o.name)
        owner = o
        while owner is not None and 'ws_id' not in owner:
            owner = owner.parent
        if owner is not None:
            require(owner in objects and owner['ws_id'] in parts, 'invalid-parent: '+o.name)
        key = owner['ws_id'] if owner else shell
        parts[key].append(evaluated(o, graph))
        links[key]['pieces'].append(safe(o.name))
    for key, o in sorted(bindings.items()):
        role = o['ws_role']
        if role == 'seat':
            continue
        if role == 'zone':
            entities[key] = ws.entity(o, asset, set(bindings.values()))
            continue
        item = entities[key] = dict(id=key, name=ws.label(o.get('ws_label', o.name), key), p=vec(ws.position(o)))
        if 'ws_tags' in o:
            item['tags'] = [check(x.strip()) for x in o['ws_tags'].split(',')]
        if role == 'anchor':
            if 'ws_target' in o:
                target = o['ws_target']
                require(target in objects, 'missing-target: '+key)
                target = ws.position(target)
            else:
                r = rotation(o)
                yaw(r, key)
                target = ws.position(o)+axis @ (r @ (front*3))
            require(math.hypot(target.x-item['p'][0], target.z-item['p'][2])>.001, 'anchor-direction: '+key)
            item['anchor'] = dict(target=vec(target), travel=bool(o.get('ws_travel', True)))
            continue
        frame, body = body_for(o, parts[key])
        item.update(p=vec(axis @ frame.translation), body=body)
        r = frame.to_3x3()
        if role == 'fixed' and (r.col[2]-Vector((0., 0., 1.))).length >= .00001:
            body['rotation'] = vec((axis @ r @ axis.transposed()).to_euler('ZYX'))
        else:
            item['yaw'] = yaw(r, key)
        frames[key] = frame
        if role == 'panel':
            item['slide'] = panel(o, frame, objects, links[key])
        if role in ('dynamic', 'panel'):
            item['view'] = dict(kind='node', asset=asset, node=node_id(key))
            if 'ws_reach' in o:
                require(0 < o['ws_reach'] <= 3, 'grip-range: '+key)
                item['grip'] = dict(reach=o['ws_reach'])
    for key, o in sorted(bindings.items()):
        if o['ws_role'] != 'seat':
            continue
        parent = o.get('ws_host', o.parent)
        ident = parent.get('ws_id') if parent in objects else None
        require(ident in frames and key.startswith(ident+'.'), 'missing-seat-host: '+key)
        host = entities[ident]
        require(host['body']['shape']=='box' and 'rotation' not in host['body']
                and 'slide' not in host, 'seat-orientation: '+key)
        inv = frames[ident].inverted()
        at = vec(axis @ (inv @ o.matrix_world.translation))
        x, h, d = host['body']['size']
        require(abs(at[1]-h/2) < .025 and abs(at[0]) < x/2 and abs(at[2]) < d/2, 'seat-surface: '+key)
        slot = dict(id=check(key[len(ident)+1:]), at=at, yaw=yaw(inv.to_3x3() @ rotation(o), key),
                    height=o.get('ws_height', h), depth=o.get('ws_depth', d))
        host.setdefault('seat', dict(slots=[]))['slots'].append(slot)
        links[key]['host'] = ident
    pack = dict(schema=1, id=package, map=map_id, title=title, entities=list(entities.values()))
    if 'ws_spawn' in collection:
        spawn = collection['ws_spawn']
        require(spawn in objects and spawn.get('ws_role') == 'anchor', 'missing-spawn')
        pack['spawn'] = spawn['ws_id']
    if collection.get('ws_requires'):
        pack['requires'] = [check(k.strip()) for k in collection['ws_requires'].split(',')]
    # Bake one identity-rooted GLB node per visual host. Staged meshes are
    # detached copies; source transforms, materials and collections survive.
    stage = bpy.data.scenes.new('WS_Export')
    bpy.context.window.scene = stage
    for key, group in sorted(parts.items()):
        if not group:
            continue
        frame = frames.get(key, Matrix.Identity(4))
        item = bake(stage, key, group, frame)
        item.matrix_world = frame
        links[key]['node'] = item.name
    require(len(stage.objects), 'empty-collection')
    bpy.context.view_layer.update()
    return dict(schema=1, blend=safe(Path(bpy.data.filepath).name), collection=safe(collection.name),
                asset=asset, definition=pack, links=links)


def export(folder, metadata):
    path = folder/'stage.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), check_existing=False, use_active_scene=True,
        export_format='GLB', export_yup=True, export_animations=False, export_skins=False,
        export_extras=False, export_morph=False, export_cameras=False, export_lights=False)
    raw = path.read_bytes()
    n = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20+n])
    # Source properties never leak into the GLB; only allow-listed links do.
    for field in ('meshes','materials','images','textures','scenes'):
        for index, row in enumerate(doc.get(field, [])):
            if 'name' in row:
                row['name'] = field+'_'+str(index)
    rig = metadata.pop('_rig', None)
    if rig:
        for node in doc['nodes']:
            info = rig.pop(node['name'])
            node['name'] = info.pop('name')
            node['extras'] = info
        require(not rig, 'missing-exported-part')
    doc['asset']['extras'] = dict(wushan=metadata)
    desc = json.dumps(doc, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
    desc += b' '*(-len(desc)%4)
    binary = raw[20+n:]
    packed = struct.pack('<4sIII4s', b'glTF', 2, 20+len(desc)+len(binary), len(desc), b'JSON')+desc+binary
    model = bytearray(gzip.compress(packed, compresslevel=9, mtime=0))
    model[9] = 255
    rel = 'models/ws_'+sha(model)[:24]+'.glb.gz'
    (folder/'model.glb.gz').write_bytes(model)
    return dict(**metadata['definition'], models={metadata['asset']:rel})


if __name__ == '__main__':
    require(bpy.app.background and bpy.data.filepath, 'Run on an existing .blend in a background process')
    out = Path(sys.argv[sys.argv.index('--')+1]).resolve()
    req = json.loads((out/'request.json').read_text())
    if req['op'] == 'list':
        result = inventory()
    else:
        selected = [c for c in bpy.context.scene.collection.children_recursive if c.name == req['collection']]
        require(len(selected) == 1, 'missing-collection: '+req['collection'])
        result = export(out, build(selected[0], req.get('annotations')))
    (out/'result.json').write_text(json.dumps(result, ensure_ascii=False, allow_nan=False, indent=2)+'\n')
