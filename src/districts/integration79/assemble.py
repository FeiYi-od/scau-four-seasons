# SPDX-License-Identifier: GPL-3.0-only
"""Build a new R79 tour from a loaded R78 campus. See README.md."""
import importlib
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from audit import D, RECORD, TOUR, ZONES, fleet, original, verify


def group(parent, name):
    col = D.collections.new(name)
    parent.children.link(col)
    return col


def detach(root, changes):
    # Keep instancing and shared meshes. Only fork paths with changed leaves.
    memo = {}

    def visit(col, top=False):
        if col in memo:
            return memo[col]
        children = [(c, visit(c)) for c in col.children]
        children = [(c, n) for c, n in children if c != n]
        items = [(o, changes[o]) for o in col.objects if o in changes]
        target = col
        if children or items:
            if not top:
                target = col.copy()
                target.name = 'R79 · ' + col.name
            for c, replacement in children:
                target.children.unlink(c)
                target.children.link(replacement)
            for o, replacement in items:
                target.objects.unlink(o)
                if replacement is not None:
                    target.objects.link(replacement)
        memo[col] = target
        return target

    visit(root, top=True)


def isolate(scene, parent, record, previous):
    hidden = [name for r in record['zones'].values() for name in r['hidden']]
    edited = [name for r in record['zones'].values() for name in r.get('touched', [])]
    assert len(set(hidden + edited)) == len(hidden + edited)
    changes = {}
    for name in hidden + edited:
        ob = scene.objects[name]
        mesh, render, viewport = previous[name]
        if name in edited:
            assert ob.data != mesh, name
            new = ob.copy()
            new.name = 'R79 · ' + name
            changes[ob] = new
            record['replacements'][name] = new.name
            ob.data = mesh
        else:
            changes[ob] = None
        ob.hide_render, ob.hide_viewport = render, viewport
    detach(scene.collection, changes)
    scene.collection.children.link(parent)


def cameras(scene, parent, record):
    group_cams = group(parent, 'R79 · 巡看机位')
    # Keep the earlier still markers and their exposure/sky curves intact.
    tree = scene.world.node_tree
    for block in [scene, tree]:
        if block.animation_data and block.animation_data.action:
            block.animation_data.action = block.animation_data.action.copy()
    mapping = tree.nodes['Mapping'].inputs['Rotation']
    cloud = tree.nodes['五山 · 云层'].inputs[0]
    settings = {'center': (278., .25, 1.53), 'south': (212., .28, 1.60),
                'taishan': (255., .16, 1.52), 'qilin_south': (155., .44, 1.75)}
    frame = record['first']
    for zone, result in record['zones'].items():
        az, overcast, ev = settings[zone]
        for key, title, pos, target, lens in result['views']:
            cam = D.cameras.new(f'R79 {frame} · {title}')
            cam.sensor_width, cam.lens, cam.clip_start, cam.clip_end = 36., lens, .055, 14000.
            obj = D.objects.new(cam.name, cam)
            group_cams.objects.link(obj)
            obj.location = pos
            obj.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
            obj['R79'] = key
            scene.timeline_markers.new(cam.name, frame=frame).camera = obj
            scene.view_settings.exposure = ev
            scene.keyframe_insert(data_path='view_settings.exposure', frame=frame)
            mapping.default_value.z = math.radians(az - 124.98047)
            mapping.keyframe_insert(data_path='default_value', index=2, frame=frame)
            cloud.default_value = overcast
            cloud.keyframe_insert(data_path='default_value', frame=frame)
            record['shots'].append(dict(frame=frame, id=key, label=title, lens=lens, zone=zone))
            frame += 1
    assert len({s['id'] for s in record['shots']}) == len(record['shots'])
    scene.frame_end = frame - 1
    scene.use_preview_range = False
    scene.frame_set(record['first'])


def main(out):
    if out.suffix != '.blend' or out.exists() or out.with_suffix('.json').exists():
        raise ValueError('Choose an unused .blend filename')
    if TOUR in D.scenes or RECORD in D.texts:
        raise ValueError('R79 is already installed')
    base = bpy.context.scene
    assert base.name in ('00 · 五山全校 · 三座新楼与综合体育馆', '00 · R78 四区现场巡看')
    report = dict(base=base.name, originals={s.name: original(s) for s in D.scenes},
                  fleet=fleet(base), zones={}, replacements={}, shots=[],
                  first=max(m.frame for m in base.timeline_markers) + 1)
    previous = {o.name: (o.data, o.hide_render, o.hide_viewport) for o in base.objects}
    scene = base.copy()
    scene.name = TOUR
    scene.use_fake_user = True
    scene.world = base.world.copy()
    scene.world.name = 'R79 · 巡看天光'
    bpy.context.window.scene = scene
    parent = group(scene.collection, 'R79 · 四区新增与替换')
    for zone, label in ZONES.items():
        print('BEGIN', zone, flush=True)
        col = group(parent, f'R79 · {label}')
        paths = sys.path[:]
        module = importlib.import_module(zone.split('_')[0] + '79')
        result = module.install(col)
        sys.path[:] = paths
        result.update(collection=col.name, objects=len(col.all_objects))
        print('INSTALLED', zone, result['sites'], result['objects'], flush=True)
        report['zones'][zone] = result
    scene.collection.children.unlink(parent)
    isolate(scene, parent, report, previous)
    cameras(scene, parent, report)
    report['objects'] = len(scene.objects)
    verify(report)
    data = json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False)
    text = D.texts.new(RECORD)
    text.use_fake_user = True
    text.write(data)
    out.parent.mkdir(parents=True, exist_ok=True)
    result = bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True)
    assert 'FINISHED' in result
    out.with_suffix('.json').write_text(data + '\n', encoding='utf-8')


if __name__ == '__main__':
    main(Path(sys.argv[sys.argv.index('--') + 1]).resolve())
