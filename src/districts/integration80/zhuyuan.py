# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild the south range in a new, editable survey scene of the R79 file."""
from pathlib import Path
import json
import math
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'facade78'))
import assemble as facade
from package import gather, module

D = bpy.data
BASE = '00 · R79 五山四区合景'
TOUR = '00 · R80 五山 · 竹园南门'
OLD = 'R78 / 竹园宾馆 · 接待厅和南排客房'
NEW = 'R80 / 竹园宾馆 · 南排与临街门厅'
NOTE = 'R80 · 竹园南门装配记录.json'
SOURCE = 'center-zhuyuan'
# This particular R79 tour uses the green seasonal carrier. Do not modify
# dormant seasonal carriers in other scenes or change copies on disk.
MOVE = (-211., -264., 6.1723)
ORIGINAL = (-213.12181, -294.76514, 6.57141)


def substitute(scene, old, new, replace):
    """Clone just the ancestry of replaced objects and one collection."""
    cache = {old: new}

    def walk(col, root=False):
        if col in cache:
            return cache[col]
        sub = [(c, walk(c)) for c in col.children]
        sub = [(a, b) for a, b in sub if a != b]
        pairs = [(ob, replace[ob]) for ob in col.objects if ob in replace]
        branch = col
        if pairs or sub:
            if not root:
                branch = col.copy()
                branch.name = 'R80 · ' + col.name
            for before, after in sub:
                branch.children.unlink(before)
                branch.children.link(after)
            for before, after in pairs:
                branch.objects.unlink(before)
                branch.objects.link(after)
        cache[col] = branch
        return branch

    walk(scene.collection, root=True)


def tree_copy(scene):
    before = scene.objects['全域 · flame3 绿']
    index, = (v.index for v in before.data.vertices
              if (before.matrix_world @ v.co - Vector(ORIGINAL)).length < .025)
    after = before.copy()
    after.name = 'R80 · ' + before.name
    after.data = before.data.copy()
    after.data.vertices[index].co = after.matrix_world.inverted() @ Vector(MOVE)
    after.data.update()
    return before, after, index


def rebuild():
    base = D.scenes[BASE]
    if TOUR in D.scenes or NEW in D.collections:
        raise ValueError('Rebuild from the original R79 file')
    old = D.collections[OLD]
    assert D.collections[OLD] in base.collection.children_recursive
    scene = base.copy()
    scene.name = TOUR
    scene.use_fake_user = True
    scene.world = base.world.copy()
    scene.world.name = 'R80 · 竹园巡看天光'
    tree = scene.world.node_tree
    for data in (scene, tree):
        if data.animation_data and data.animation_data.action:
            data.animation_data.action = data.animation_data.action.copy()

    model, records, *_, cameras = gather(['center'])
    loader = D.collections.new('R80 · 临时装配')
    pack = facade.install(loader, model.sites[SOURCE], records[SOURCE],
                          module(HERE.parent / 'center/materials.py').dress, True)
    pack.name = NEW
    lawn = next(o for o in pack.objects if o.get('part') == '院前 · 起坡草地')
    lawn.data.materials[0] = D.materials['五山 / lawn']
    for f in lawn.data.polygons:
        f.use_smooth = True
    before, after, index = tree_copy(base)
    changed = {before: after}
    views = []
    mapping = tree.nodes['Mapping'].inputs['Rotation']
    cloud = tree.nodes['五山 · 云层'].inputs[0]
    for mark in scene.timeline_markers:
        cam = mark.camera
        key = cam.get('R78_view') if cam else None
        view = cameras.get(key)
        if not view or not view[1].startswith('竹园 · ') or mark.frame == 8:
            continue
        _, label, eye, target, lens, ev = view
        obj = cam.copy()
        obj.data = cam.data.copy()
        obj.name = f'R80 {mark.frame:03} · {label}'
        obj.data.name = obj.name
        obj.location = eye
        obj.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z','Y').to_euler()
        obj.data.lens = lens
        obj['R78_exposure'] = ev
        changed[cam] = obj
        mark.camera = obj
        mark.name = obj.name
        views.append(mark.frame)
        mapping.default_value.z = math.radians(161. - 124.98047)
        mapping.keyframe_insert(data_path='default_value', index=2, frame=mark.frame)
        cloud.default_value = .28
        cloud.keyframe_insert(data_path='default_value', frame=mark.frame)
        scene.view_settings.exposure = ev
        scene.keyframe_insert(data_path='view_settings.exposure', frame=mark.frame)
    assert len(views) == 22
    # The final four shots stay in the saved scene for checking the joinery.
    hotel=module(HERE.parent / 'center/model.py')
    def local(point):
        x,y,z=hotel.Local(None).point(*point)
        return (x,y,z+hotel.PAD_Z)
    extra = [
        ('鄱阳路东侧看南门',(-200.1,-306.4,8.53),(-215,-286.25,11.81),27.,1.15),
        ('候客茶几与木作',local((-1.901,1.727,.974)),local((-3.958,2.91,.498)),34.,1.44),
        ('首层走廊门锁',local((5.924,-1.47,1.247)),local((6.39,-.411,1.21)),33.,1.93),
        ('玻璃挑棚梁端',local((2.203,12.651,5.56)),local((1.737,11.14,4.99)),46.,1.00)]
    group=facade.child(scene.collection,'R80 · 竹园补充机位')
    for number,(label,eye,target,lens,ev) in enumerate(extra,288):
        obj=facade.camera(group,'zy80-'+str(number),('center',label,eye,target,lens,ev),number)
        obj.name='R80 '+str(number)+' · '+label
        mark=scene.timeline_markers.new(obj.name,frame=number)
        mark.camera=obj
        mapping.default_value.z=math.radians(161.-124.98047)
        mapping.keyframe_insert(data_path='default_value',index=2,frame=number)
        cloud.default_value=.28
        cloud.keyframe_insert(data_path='default_value',frame=number)
        scene.view_settings.exposure=ev
        scene.keyframe_insert(data_path='view_settings.exposure',frame=number)
    scene.frame_end = 291
    scene.use_preview_range = False
    facade.step_keys(scene)
    facade.step_keys(tree)
    substitute(scene, old, pack, changed)
    D.collections.remove(loader)
    bpy.context.window.scene = scene
    scene.frame_set(1)
    bpy.context.view_layer.update()
    report = dict(base=BASE, active=TOUR, retained=len(base.objects), objects=len(scene.objects),
                  assembly=pack.name, hotel_objects=len(pack.all_objects), cameras=sorted(views),
                  tree=dict(source=before.name, target=after.name, index=index, origin=ORIGINAL, moved=MOVE),
                  fit='门厅、两跑石阶和前场按校图、照片比例及 R74.4 坡面拟合，非测量标高。北院、湖畔翼和客房未重新定位。',
                  pending='未回写旧版、四季分场和网页。')
    note = D.texts.new(NOTE)
    note.use_fake_user = True
    note.write(json.dumps(report, ensure_ascii=False, indent=2))
    validate()
    return report


def validate():
    info = json.loads(D.texts[NOTE].as_string())
    scene, base = D.scenes[TOUR], D.scenes[BASE]
    assert len(base.objects) == info['retained'] and len(scene.objects) == info['objects']
    assert D.collections[NEW] in scene.collection.children_recursive and D.collections[OLD] not in scene.collection.children_recursive
    assert D.collections[OLD] in base.collection.children_recursive and D.collections[NEW] not in base.collection.children_recursive
    assert not set(D.collections[OLD].all_objects).intersection(scene.objects)
    assert len(D.collections[NEW].all_objects) == info['hotel_objects']
    assert len(base.timeline_markers) == 287 and len(scene.timeline_markers) == 291
    assert len([o for o in D.collections[NEW].objects if o.type=='LIGHT']) == 23
    assert scene.frame_end == 291
    previous = {m.frame: m.camera for m in base.timeline_markers}
    current = {m.frame: m.camera for m in scene.timeline_markers}
    assert sorted(i for i in previous if current[i] != previous[i]) == info['cameras']
    assert all(cam.name in scene.objects for cam in current.values() if cam)
    assert current[1].location.y < -300 < previous[1].location.y
    assert (current[1].rotation_euler.to_matrix() @ Vector((0,0,-1))).y > .9
    assert current[8] == previous[8] and current[263] == previous[263]
    assert current[125] == previous[125] and current[212] == previous[212]
    for key, point, group in [('source', ORIGINAL, base), ('target', MOVE, scene)]:
        ob = group.objects[info['tree'][key]]
        pos = ob.matrix_world @ ob.data.vertices[info['tree']['index']].co
        assert (pos - Vector(point)).length < .02
    assert scene.camera == current[1] and scene.frame_current == 1
    print('VERIFIED', info, flush=True)


if __name__ == '__main__':
    arg, = sys.argv[sys.argv.index('--')+1:]
    if arg == 'verify':
        assert bpy.context.scene.name == TOUR
        validate()
    else:
        path = Path(arg).expanduser().resolve()
        if path.exists() or path.suffix != '.blend':
            raise ValueError('Choose a new output .blend file')
        report = rebuild()
        path.parent.mkdir(exist_ok=True, parents=True)
        assert 'FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
