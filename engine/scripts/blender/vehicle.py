"""Bake a single rigid two-wheel assembly. The artist's file stays read-only."""
from pathlib import Path
import re

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

NODES = dict(frame='Frame', front='FrontWheel', rear='RearWheel', steering='Steering',
             seat='VehicleSeat', grip='VehicleGrip', foot='VehicleFoot', headlamp='VehicleHeadlamp',
             stop='VehicleStop', speed='VehicleSpeed', trip='VehicleTrip',
             **{'brake-left': 'VehicleBrakeLeft', 'brake-right': 'VehicleBrakeRight'})
FORK = {'front', 'grip', 'headlamp', 'speed', 'trip', 'brake-left', 'brake-right'}
EMPTY = {'seat', 'grip', 'foot', 'speed', 'trip'}
REQUIRED = {'frame', 'front', 'rear', 'steering', 'seat', 'grip', 'foot'}


def contact_check(portions, markers, require):
    # Local bounds cannot tell whether the dashboard sits behind its case or
    # whether a grip marker floats over an empty gap. Probe evaluated faces.
    def tree(pieces):
        points, faces = [], []
        for _, mesh, matrix in pieces:
            first = len(points)
            points.extend(matrix @ v.co for v in mesh.vertices)
            faces.extend([first+i for i in p.vertices] for p in mesh.polygons)
        return BVHTree.FromPolygons(points, faces)
    body, fork = tree(portions['frame']), tree(portions['steering'])
    for role, source, tolerance in [('seat',body,.025), ('foot',body,.045), ('grip',fork,.047)]:
        nearest = source.find_nearest(markers[role].matrix_world.translation,tolerance)
        require(nearest[0] is not None, 'unreachable-marker: '+role)
    for role in ('speed', 'trip'):
        if role not in markers:
            continue
        screen = markers[role].matrix_world
        centre, normal = screen.translation, screen.to_3x3().normalized().col[2]
        eye = markers['seat'].matrix_world.translation+Vector((0,0,.72))
        toward = eye-centre
        require(toward.normalized().dot(normal)>.12, 'display-facing: '+role)
        hit = fork.ray_cast(eye,-toward.normalized(),toward.length-.00025)
        require(hit[0] is None, 'display-obstructed: '+role)


def build(ctx, collection, objects, root):
    check, require, vec, safe, axis = ctx.check, ctx.require, ctx.vec, ctx.safe, ctx.axis
    package = check(collection.get('ws_package'))
    asset = check(collection.get('ws_asset', package))
    key = check(root.get('ws_id'))
    require(key.startswith(package+'.'), 'id-namespace: '+key)
    require(root.type == 'EMPTY' and 'ws_part' not in root, 'vehicle-root: '+key)
    require('ws_spawn' not in collection, 'vehicle-is-an-extension')
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    markers = {'frame': root}
    for o in sorted(objects, key=lambda obj: obj.name):
        if o == root:
            continue
        require('ws_id' not in o and 'ws_role' not in o, 'vehicle-collection: '+o.name)
        if 'ws_part' not in o:
            continue
        part = o['ws_part']
        require(o.type == 'EMPTY' and part in NODES and part not in markers, 'vehicle-part: '+str(part))
        markers[part] = o
    require(REQUIRED <= markers.keys(), 'missing-vehicle-part: '+','.join(sorted(REQUIRED-markers.keys())))
    require('trip' not in markers or 'speed' in markers, 'trip-needs-speed')
    body_rotation = ctx.rotation(root)
    heading = ctx.yaw(body_rotation, key)
    origin = Matrix.Translation(root.matrix_world.translation) @ body_rotation.to_4x4()
    inv = origin.inverted()
    offsets, frames = {}, {}
    for part, o in markers.items():
        require(o.name in bpy.context.view_layer.objects and not o.get('ws_exclude'), 'inactive-marker: '+part)
        if o != root:
            parent = markers['steering'] if part in FORK else root
            require(o.parent == parent, 'vehicle-parent: '+part)
        pos = inv @ o.matrix_world.translation
        offsets[part] = axis @ pos
        r = body_rotation.transposed() @ ctx.rotation(o)
        # Canonical wheel/fork axes are driven by the simulator. Preserve
        # rest rotations for optical axes, screen normals and lever hinges.
        if part == 'steering':
            direction = axis @ r.col[2]
            require(direction.y > .5, 'steering-axis: +Z points up the head tube')
        if part in {'speed', 'trip'}:
            r = r @ axis
        elif part in REQUIRED:
            r = Matrix.Identity(3)
        frames[part] = Matrix.Translation(pos) @ r.to_4x4()

    portions = {part: [] for part in markers}
    low, high = Vector((1e10,)*3), Vector((-1e10,)*3)
    wheel_limits = {}
    for o in sorted(objects, key=lambda obj: obj.name):
        if o.hide_render or o.get('ws_exclude'):
            continue
        require(o.instance_type == 'NONE', 'realize-instances: '+o.name)
        if o.type in {'LIGHT', 'EMPTY', 'CAMERA', 'LIGHT_PROBE', 'SPEAKER'}:
            continue
        require(o.type == 'MESH' and o.name in bpy.context.view_layer.objects, 'vehicle-mesh: '+o.name)
        parent = o.parent
        while parent in objects and parent != root and 'ws_part' not in parent:
            parent = parent.parent
        require(parent in markers.values(), 'unbound-vehicle-mesh: '+o.name)
        part = 'frame' if parent == root else parent['ws_part']
        require(part not in EMPTY, 'vehicle-marker-must-be-empty: '+part)
        item = ctx.evaluated(o, graph)
        portions[part].append(item)
        local = inv @ item[2]
        for vertex in item[1].vertices:
            p = axis @ (local @ vertex.co)
            for i in range(3):
                low[i], high[i] = min(low[i], p[i]), max(high[i], p[i])
            if part in ('front', 'rear'):
                delta = p-offsets[part]
                limits = wheel_limits.setdefault(part, [-1.]*4)
                for i, n in enumerate((delta.y, -delta.y, delta.z, -delta.z)):
                    limits[i] = max(limits[i], n)
    for part, pieces in portions.items():
        require(pieces or part in EMPTY, 'empty-vehicle-mesh: '+part)
    front, rear = offsets['front'], offsets['rear']
    radius = front.y
    require(front.z < 0 < rear.z and max(abs(front.x), abs(rear.x)) < .003 and
            abs(front.y-rear.y) < .002, 'axle-alignment: local +Y forward, Z up')
    require(.025 <= radius and all(abs(v-radius) < .003 for a in wheel_limits.values() for v in a),
            'tyre-contact: pivot must be at wheel centre, tyres tangent to root plane')
    seat, grip, foot = offsets['seat'], offsets['grip'], offsets['foot']
    require(abs(seat.x)<.005 and grip.x>0 and foot.x>0 and grip.y>seat.y>foot.y>0 and
            grip.z<seat.z, 'rider-markers: use right grip and right foot')
    contact_check(portions, markers, require)
    size = vec((2*max(-low.x, high.x), high.y, 2*max(-low.z, high.z)))
    require(min(size)>.025 and low.y>=-.003, 'vehicle-bounds')
    offset = Vector((0, high.y*.5+.02, 0))
    label = ctx.ws.label(root.get('ws_label', root.name), key)
    ride = dict(frontHub=vec(front), rearHub=vec(rear), wheelRadius=round(radius, 6),
                wheelbase=round(rear.z-front.z, 6), steeringPivot=vec(offsets['steering']),
                steeringAxis=vec(direction), seat=vec(seat), grip=vec(grip), foot=vec(foot),
                offset=vec(offset), maxSpeed=root.get('ws_max_speed', 6.), summon=bool(root.get('ws_summon', True)),
                parking=[check(s.strip()) for s in root.get('ws_parking', '').split(',') if s.strip()])
    vehicle = dict(id=key, name=label, yaw=heading, p=vec(axis @ origin.translation+offset), ride=ride,
                   view=dict(kind='vehicle', asset=asset, offset=vec(-offset)),
                   body=dict(mode='kinematic', shape='box', size=size))
    pack = dict(schema=1, id=package, map=check(collection.get('ws_map')), entities=[vehicle],
                title=ctx.ws.label(collection.get('ws_label', collection.name), package))
    if collection.get('ws_requires'):
        pack['requires'] = [check(s.strip()) for s in collection['ws_requires'].split(',')]

    links, staged, extras = {}, {}, {}
    stage = bpy.data.scenes.new('WS_Vehicle')
    bpy.context.window.scene = stage
    for part in ['frame', 'steering']+sorted(markers.keys()-{'frame', 'steering'}):
        o, pieces = markers[part], portions[part]
        ident = key if o == root else check(key+'.'+part)
        if pieces:
            obj = ctx.bake(stage, ident, pieces, origin @ frames[part])
        else:
            obj = bpy.data.objects.new(ctx.node_id(ident), None)
            stage.collection.objects.link(obj)
        staged[part] = obj
        if part != 'frame':
            host = 'steering' if part in FORK else 'frame'
            obj.parent = staged[host]
            obj.matrix_basis = frames[host].inverted() @ frames[part]
        links[ident] = dict(role='vehicle' if o == root else 'part', object=safe(o.name), node=NODES[part],
                            pieces=[safe(source.name) for source, _, _ in pieces])
        if o != root:
            links[ident]['host'] = key
        props = extras[obj.name] = dict(name=NODES[part], ws_part=part)
        if part in ('speed', 'trip'):
            props.update(ws_width=o.get('ws_width'), ws_height=o.get('ws_height'))
            require(all(isinstance(v, (float, int)) and .015<=v<=.6 for v in (props['ws_width'], props['ws_height'])),
                    'display-dimensions: '+part)
            if part == 'speed':
                props['ws_accent'] = o.get('ws_accent', '#76efe0')
                require(re.fullmatch(r'#[0-9a-fA-F]{6}', props['ws_accent']), 'display-accent')
        if part.startswith('brake-'):
            props['ws_angle'] = o.get('ws_angle', .24 if part == 'brake-left' else -.24)
            require(.01<=abs(props['ws_angle'])<=1.4, 'brake-angle: '+part)
    bpy.context.view_layer.update()
    return dict(schema=1, blend=safe(Path(bpy.data.filepath).name), collection=safe(collection.name),
                asset=asset, definition=pack, links=links, _rig=extras)
