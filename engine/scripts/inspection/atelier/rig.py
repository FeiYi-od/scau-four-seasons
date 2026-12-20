# SPDX-License-Identifier: MIT
"""Optional dressed actor, executed only inside the exporter's offline Blender."""
import json
import math
import bpy
import numpy as np
from mathutils import Vector, Quaternion


def trim_uv(tris):
    # Tailor.stitch emits an indexed loft followed by two independent cap fans.
    left = np.maximum.accumulate(tris.max(1))[:-1]
    right = np.minimum.accumulate(tris.min(1)[::-1])[::-1][1:]
    pieces = np.split(tris, np.flatnonzero(left < right) + 1)
    cols = math.ceil(math.sqrt(3 * (len(pieces) - 1)))
    rows = math.ceil((len(pieces) - 1) / cols)
    result = []
    for i, part in enumerate(pieces):
        if i % 3 == 0:
            n = part[0, 1] - part[0, 0]
            m = len(part) // (2*n)
            cell = np.arange(m*n)
            start = np.stack((cell//n, cell%n), axis=1)
            uv = start[:, None, :] + [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]]
            uv = uv.reshape(-1,2) / [m,n]
        else:
            theta = (part.ravel()-part.min()) * math.tau / (len(part)+2)
            if i % 3 == 2:
                theta = -theta
            uv = np.stack((np.cos(theta), np.sin(theta)), axis=1)*.5+.5
        if i == 0:
            uv = [.01,.39]+uv*[.98,.6]
        else:
            uv = [.012,.009]+(.08+.84*uv+[(i-1)%cols,(i-1)//cols])*[.976/cols,.37/rows]
        result.append(uv)
    return np.vstack(result)


def unwrap(row, head_uv):
    tris = np.array(row['triangles']).reshape(-1,3)
    if row.get('slot'):
        return trim_uv(tris)
    if row['name'] == 'Body':
        # Reuse the nonoverlapping body charts. The sealed fingertips have
        # zero-area UVs in the source, so give those triangles a separate strip.
        uv = np.array(row['uv'])[tris]
        a,b,c = uv.transpose(1,0,2)
        ab,ac = b-a,c-a
        tiny = np.abs(ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0]) < 1e-10
        uv = [.01,.99]+uv*[.98,-.90]
        idx = np.arange(tiny.sum())
        cell = np.stack((idx%38, idx//38),axis=1)
        uv[tiny] = [.01,.009]+(cell[:,None,:]+[[.08,.08],[.92,.08],[.08,.92]])*[.98/38,.07/max(1,math.ceil(len(idx)/38))]
        return uv.reshape(-1,2)
    # Keep the editable face charts stable and append the runtime zipper
    # between differently sampled rings as one continuous UV island.
    n, split = len(row['regions']),row['baseCount']
    base = dict(row,points=row['points'][:3*n],triangles=row['triangles'][:split],tags=row['tags'][:n])
    uv = head_uv(base)
    uv[:,1] = .082+.916*uv[:,1]
    zipper = tris[split//3:]
    m, k = n-zipper.min(),len(row['points'])//3-n
    boundary = axes(row['points'])[n:]
    edges = np.linalg.norm(np.roll(boundary,-1,axis=0)-boundary,axis=1)
    along = np.r_[0, np.cumsum(edges)/edges.sum()]
    j = l = 0
    band = []
    for a,b,c in zipper:
        if a != n-m+j%m or b != n+l%k:
            raise ValueError('Neck boundary ordering changed')
        band.extend([(j/m,.05),(along[l],.031)])
        if c < n:
            j += 1
            band.append((j/m,.05))
        else:
            l += 1
            band.append((along[l],.031))
    strip = np.array(band)
    strip[:,0] = .01+.98*strip[:,0]
    return np.vstack([uv,strip])


def axes(values):
    return np.array(values).reshape(-1,3)[:,[0,2,1]] * [1,-1,1]


def separate_fingers(data):
    # The CC0 source combines the left ring and little fingers. Mirror the
    # right-hand assignment on the actual vertices, independent of body scale.
    rig = data['rig']
    bones = rig['bones']
    if 'littleL' in bones:
        return
    body = next(row for row in data['meshes'] if row['name']=='Body')
    p = data['settings']['appearance']
    pos = axes(body['points'])/[p['build'],p['build'],p['height']/176]
    ids = np.array(body['joint']).reshape(-1,4)
    w = np.array(body['weight']).reshape(-1,4)

    def influence(*names):
        return (w*np.isin(ids,[bones.index(k) for k in names])).sum(1)

    ring = influence('fingersR','tipsR')
    little = influence('littleR','littleTipR')
    right = ring+little > .02
    left = influence('fingersL','tipsL') > 0
    delta = pos[left,None]*[-1,1,1]-pos[None,right]
    nearest = np.argmin((delta*delta).sum(2),axis=1)
    small = np.zeros(len(pos),dtype=bool)
    small[left] = (little[right] > ring[right])[nearest]
    for shared,split in [('fingersL','littleL'),('tipsL','littleTipL')]:
        ids[small[:,None] & (ids==bones.index(shared))] = len(bones)
        bones.append(split)
        rig['landmarks'].append(rig['landmarks'][bones.index(shared)])
    body['joint'] = ids.ravel().tolist()


def skeleton(data):
    rig = data['rig']
    bones = rig['bones']
    joint = {k:Vector(v) for k,v in zip(bones,axes(rig['landmarks'])*.001,strict=True)}
    body = next(row for row in data['meshes'] if row['name']=='Body')
    points = axes(body['points'])*.001
    ids = np.array(body['joint']).reshape(-1,4)
    weights = np.array(body['weight']).reshape(-1,4)

    def centroid(k):
        w = ((ids == bones.index(k))*weights).sum(1)
        return Vector(np.average(points,axis=0,weights=w))

    # Translate the game's coincident bend/twist helpers to a normal FK chain.
    # The visible controls are deliberately symmetric .L/.R Blender bones.
    arm = bpy.data.armatures.new('Campus')
    actor = bpy.data.objects.new('Rig',arm)
    bpy.context.scene.collection.objects.link(actor)
    bpy.context.view_layer.objects.active = actor
    actor.select_set(True)
    actor.show_in_front = True
    arm.display_type = 'STICK'
    bpy.ops.object.mode_set(mode='EDIT')
    links = {}
    def bone(name,parent,head,tail,source=None):
        b = arm.edit_bones.new(name)
        b.head,b.tail = head,tail
        if parent:
            b.parent = arm.edit_bones[parent]
            b.use_connect = (b.head-b.parent.tail).length < .00001
        if source is not False:
            links[source or name] = [(name,1.)]
        return name

    h = data['settings']['appearance']['height']/176
    up = Vector((0,0,h))
    bone('root',None,(0,0,0),.14*up,False)
    bone('hip','root',joint['hip'],joint['hip']+.09*up)
    bone('spine','hip',joint['spine'],joint['thorax'])
    bone('thorax','spine',joint['thorax'],joint['neck'])
    bone('neck','thorax',joint['neck'],joint['head'])
    bone('head','neck',joint['head'],joint['head']+.18*up)
    for side in 'LR':
        def p(key):
            return joint[key+side]
        def limb(name,parent,head,tail,key):
            return bone(name+'.'+side,parent,head,tail,key+side)

        clavicle = limb('clavicle','thorax',joint['neck']-.064*up,p('arm'),'shoulder')
        upper = limb('upper_arm',clavicle,p('arm'),p('elbow'),'arm')
        lower = limb('forearm',upper,p('elbow'),p('wrist'),'sleeve')
        hand = limb('hand',lower,p('wrist'),p('fingers'),'hand')
        thigh = limb('thigh','hip',p('thigh'),p('knee'),'thigh')
        shin = limb('shin',thigh,p('knee'),p('foot'),'shin')
        limb('foot',shin,p('foot'),p('foot')+h*Vector((.018 if side=='L' else -.018,-.153,-.075)),'foot')
        links['shoulder'+side] = [(clavicle,.26),(upper,.74)]
        links['elbow'+side] = [(upper,.5),(lower,.5)]
        links['knee'+side] = [(thigh,.5),(shin,.5)]
        links['wrist'+side] = [(lower,.72),(hand,.28)]
        # The source shares bind origins for finger groups; locate each
        # digit on the dressed hand by its own actual weighted vertices.
        for digit,keys in [('thumb',['thumb','thumbBase','thumbPad']),
                           ('index',['pull','hook','indexPad']),
                           ('middle',['middle','middleTip']),
                           ('ring',['fingers','tips']),('little',['little','littleTip'])]:
            if keys[0]+side not in bones:
                continue
            centers = [centroid(k+side) for k in keys]
            joints = [centers[0]+up*.021] + [(a+b)*.5 for a,b in zip(centers,centers[1:])]
            joints.append(centers[-1]+(centers[-1]-centers[-2]).normalized()*.012*h)
            parent = hand
            for i,key in enumerate(keys):
                parent = limb(f'{digit}.{i+1:02}',parent,joints[i],joints[i+1],key)
    bpy.ops.object.mode_set(mode='OBJECT')
    return actor,links


def bind(ob,row,actor,sources,links):
    ob.parent = actor
    ob.modifiers.new('Skin','ARMATURE').object = actor
    if row.get('rigid'):
        target, = links[row['rigid']]
        ob.vertex_groups.new(name=target[0]).add(list(range(len(ob.data.vertices))),1.,'REPLACE')
        return
    groups = {}
    for i in range(len(ob.data.vertices)):
        w = {}
        for k in range(4*i,4*i+4):
            value = row['weight'][k]
            if value <= 0:
                continue
            for name,ratio in sources[row['joint'][k]]:
                w[name] = w.get(name,0.)+ratio*value
        keep = sorted(w.items(),key=lambda p:-p[1])[:4]
        if not keep:
            raise ValueError(f'No active bone for {ob.name}[{i}]')
        total = sum(v for _,v in keep)
        for name,value in keep:
            if name not in groups:
                groups[name] = ob.vertex_groups.new(name=name)
            groups[name].add([i],value/total,'REPLACE')


def pose(actor,name,rotation):
    bone = actor.pose.bones[name]
    base = bone.bone.matrix_local.to_quaternion()
    bone.rotation_quaternion = base.inverted() @ rotation @ base
    return bone


def demo(actor):
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.frame_start,scene.frame_end = 1,73
    # Bend toward the viewer. Build rotations in bind space so a narrower
    # shoulder or longer arm does not invert the palm.
    def direction(name):
        b = actor.data.bones[name]
        return (b.tail_local-b.head_local).normalized()

    x,y,z = (1,0,0),(0,1,0),(0,0,1)
    arm = direction('upper_arm.R').rotation_difference(Vector((-.139,-.145,-.133)).normalized())
    arm = arm @ Quaternion(direction('upper_arm.R'),.31)
    palm = Quaternion(z,1.37) @ Quaternion(y,3.12)
    target = palm.inverted() @ Vector((-.056,-.114,.21)).normalized()
    fore = palm @ direction('forearm.R').rotation_difference(target)
    neutral = Quaternion()
    frames = [(1,0,0,0),(15,.83,.08,0),(33,1,1,.14),(40,.96,1,-.19),
              (47,.96,1,.15),(54,.9,.98,-.12),(63,.46,.46,0),(73,0,0,0)]
    for frame,turn,reach,wave in frames:
        targets = {
            'thorax':Quaternion(z,-turn*.09),
            'neck':Quaternion(z,-turn*.08),
            'head':Quaternion(z,-turn*.17) @ Quaternion(y,turn*.08),
            'upper_arm.R':neutral.slerp(arm,reach),
            'forearm.R':neutral.slerp(arm.inverted() @ fore,reach),
            'hand.R':neutral.slerp(fore.inverted() @ Quaternion(y,wave) @ palm,reach),
            'upper_arm.L':Quaternion(x,.07*turn),
            'forearm.L':Quaternion(x,-.23*turn),
        }
        for i,digit in enumerate(['index','middle','ring','little']):
            targets[digit+'.01.R'] = Quaternion(x,reach*(i-1.5)*.095)
            targets[digit+'.02.R'] = Quaternion(y,.285*reach)
        targets['thumb.01.R'] = Quaternion(x,-.27*reach)
        for name,rotation in targets.items():
            pose(actor,name,rotation).keyframe_insert(data_path='rotation_quaternion',frame=frame)
    for frame,label in [(1,'Rest'),(15,'Look'),(33,'Raise'),(47,'Wave'),(73,'Return')]:
        scene.timeline_markers.new(label,frame=frame)
    actor.animation_data.action.name = 'Turn and wave'
    scene.frame_set(1)


def assemble(data):
    separate_fingers(data)
    actor,links = skeleton(data)
    sources = [links.get(k) for k in data['rig']['bones']]
    actor['wushanOutfit'] = data['rig']['style']
    actor['wushanPortrait'] = bpy.data.objects['Face']['wushanPortrait']
    for row in data['meshes']:
        bind(bpy.data.objects[row['name']],row,actor,sources,links)
    if data['demo']:
        demo(actor)


def evaluated(meshes):
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    points = {}
    for name,mesh in meshes.items():
        obj = mesh.evaluated_get(graph)
        co = np.empty(len(obj.data.vertices)*3,dtype='f')
        obj.data.vertices.foreach_get('co',co)
        matrix = np.array(obj.matrix_world)
        points[name] = co.reshape(-1,3) @ matrix[:3,:3].T + matrix[:3,3]
    return points


def inspect(data,meshes,editable,root):
    scene = bpy.context.scene
    actor, = [ob for ob in scene.objects if ob.type=='ARMATURE']
    if len(actor.pose.bones)!=44 or actor.get('wushanOutfit')!=data['rig']['style']:
        raise ValueError('Unexpected armature or lost outfit')
    if any(ob.find_armature()!=actor for ob in meshes.values()):
        raise ValueError('Unbound mesh')
    def distance(a,b):
        return float(np.linalg.norm(a-b,axis=1).max())
    extra = {}
    if data['demo']:
        scene.frame_set(1)
        start = evaluated(meshes)
        scene.frame_set(49)
        moved = evaluated(meshes)
        scene.frame_set(73)
        end = evaluated(meshes)
        extra['demoArmM'] = round(distance(start['Body'],moved['Body']),4)
        reset = max(distance(start[k],end[k]) for k in meshes)
        extra['returnMm'] = round(reset*1000,5)
        if extra['demoArmM']<.15 or reset>.0001:
            raise ValueError('Broken sample action')
    actor.animation_data_clear()
    for bone in actor.pose.bones:
        bone.matrix_basis.identity()
    rest = evaluated(meshes)
    # Both shoes share the body material. Verify the upper and sole on
    # each foot after reloading, including UV-split interchange vertices.
    p = data['settings']['appearance']
    foot = rest['Body']
    for side in [-1,1]:
        shoe = foot[(side*foot[:,0]>.025) & (foot[:,2]<.13*p['height']/176)]
        if (len(shoe)<80 or np.ptp(shoe[:,1])<.17*p['build'] or
                abs(shoe[:,2].min())>.001 or np.ptp(shoe[:,2])<.055):
            raise ValueError('Missing shoe surface')
    # Blender's glTF importer splits UV boundaries. Check *all* duplicates
    # at each shared bind-space coordinate, not just original vertex IDs.
    face = next(row for row in data['meshes'] if row['name']=='Face')
    seam = axes(face['points'])[np.array(data['rig']['seam'])[:,0]]*.001
    pairs = []
    for point in seam:
        f,b = [np.flatnonzero(np.linalg.norm(rest[name]-point,axis=1)<.000002)
               for name in ('Face','Body')]
        if not len(f) or not len(b):
            raise ValueError('Missing bind-pose seam')
        pairs.extend((i,j) for i in f for j in b)
    pose(actor,'thorax',Quaternion((0,0,1),.09))
    pose(actor,'neck',Quaternion((0,0,1),.22))
    head = pose(actor,'head',Quaternion((0,0,1),.56))
    pose(actor,'upper_arm.R',Quaternion((0,1,0),.79))
    # Exercise every possible attachment, including the separate thigh
    # pockets of 'travel' which should NOT move during the arm-only demo.
    pose(actor,'forearm.L',Quaternion((1,0,0),-.4))
    pose(actor,'thigh.L',Quaternion((1,0,0),.27))
    pose(actor,'thigh.R',Quaternion((1,0,0),-.21))
    active = evaluated(meshes)
    travel_by_slot = {slot:round(distance(rest[key],active[key])*1000,4)
                      for slot,key in data['rig']['slots'].items()}
    if any(mm<.5 for mm in travel_by_slot.values()):
        raise ValueError(f'Frozen clothing: {travel_by_slot}')
    extra['trimMotionMm'] = travel_by_slot
    indices = np.array(pairs)
    gap = distance(active['Face'][indices[:,0]],active['Body'][indices[:,1]])
    world = actor.matrix_world
    delta = np.array(world @ head.matrix @ head.bone.matrix_local.inverted() @ world.inverted())
    hair = rest['Hair'] @ delta[:3,:3].T + delta[:3,3]
    drift = distance(active['Hair'],hair)
    travel = distance(active['Body'],rest['Body'])
    # The three portrait edits must still work on the *posed* head. Verify
    # each separately and then switch it off to check the original returns.
    keys = meshes['Face'].data.shape_keys.key_blocks
    for name in ('Blink','Speak','Smile'):
        keys[name].value = 1.
        face = evaluated({'Face':meshes['Face']})['Face']
        if distance(face,active['Face']) < .0001 or distance(face[indices[:,0]],active['Body'][indices[:,1]]) > .00002:
            raise ValueError('Invalid expression under rotation: '+name)
        keys[name].value = 0.
    if distance(evaluated({'Face':meshes['Face']})['Face'],active['Face']) > .000002:
        raise ValueError('Failed to restore neutral expression')
    if max(gap,drift)>.00002 or distance(rest['Hair'],active['Hair'])<.03 or travel<.10:
        raise ValueError(f'Skin deformation failed: neck={gap}, hair={drift}, arm={travel}')
    report = root/'report.json'
    results = json.loads(report.read_text()) if report.exists() else {}
    results.update(style=data['rig']['style'],slots=data['rig']['slots'],bones=len(actor.pose.bones),neckPairs=len(seam))
    results['blend' if editable else 'glb'] = dict(
        seamMm=round(gap*1000,5),hairMm=round(drift*1000,5),armM=round(travel,4),**extra)
    report.write_text(json.dumps(results))
