# SPDX-License-Identifier: GPL-3.0-only
"""Shared checks for assembly and an independent, fresh load of the saved file."""
import hashlib
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'facade78'))
import fleet_audit

D = bpy.data
TOUR = '00 · R79 五山四区合景'
RECORD = 'R79 · 装配记录.json'
ZONES = {'south': '南区', 'center': '中心区', 'taishan': '泰山', 'qilin_south': '启林南'}


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def fleet(scene):
    snap = fleet_audit.snapshot()
    assert snap['counts'] == {'小蓝': 115, '小黄': 110}
    # A copied collection can share the same object; compare actual instances.
    for name, data in snap['fleet'].items():
        data[1] = name in scene.objects
    return dict(total=len(snap['fleet']), visible=snap['counts'], fingerprint=digest(snap))


def original(scene):
    obs = sorted((o.name, o.data.name if o.data else '', o.hide_render, o.hide_viewport)
                 for o in scene.objects)
    markers = sorted((m.frame, m.name, m.camera.name if m.camera else '') for m in scene.timeline_markers)
    return dict(objects=len(obs), markers=len(markers), fingerprint=digest([obs, markers]))


def verify(record):
    scene = bpy.context.scene
    assert scene.name == TOUR and len(scene.objects) == record['objects']
    assert set(record['originals']) | {TOUR} == set(D.scenes.keys())
    for name, expected in record['originals'].items():
        assert original(D.scenes[name]) == expected, name
    assert fleet(scene) == record['fleet'], 'R57 fleet changed'
    assert not D.libraries
    assert not [im.name for im in D.images if im.source == 'FILE' and not im.packed_file]
    assert scene.frame_current == record['first'] and scene.camera.get('R79') == record['shots'][0]['id']
    markers = {m.frame: m.camera for m in scene.timeline_markers if m.frame >= record['first']}
    assert len(markers) == len(record['shots'])
    for shot in record['shots']:
        camera = markers[shot['frame']]
        assert camera.name in scene.objects and camera.get('R79') == shot['id']
        assert abs(camera.data.lens - shot['lens']) < .001
    for zone, info in record['zones'].items():
        group = D.collections[info['collection']]
        assert group in scene.collection.children_recursive
        assert len(group.all_objects) == info['objects'] > 0
        for name in info['hidden'] + info.get('touched', []):
            assert name not in scene.objects and name in D.scenes[record['base']].objects, name
    for name, new in record['replacements'].items():
        assert scene.objects[new].data != D.objects[name].data
    for name, i, xyz in record['zones']['qilin_south']['transplants']:
        obj = scene.objects[record['replacements'][name]]
        assert (obj.matrix_world @ obj.data.vertices[i].co - Vector(xyz)).length < .001
    print('R79 VERIFIED', scene.name, len(scene.objects), len(markers), record['fleet'], flush=True)


if __name__ == '__main__':
    data = json.loads(D.texts[RECORD].as_string())
    verify(data)
    for zone in ZONES:
        shot = next(s for s in data['shots'] if s['zone'] == zone)
        bpy.context.scene.frame_set(shot['frame'])
        assert bpy.context.scene.camera['R79'] == shot['id']
        print('CAMERA', zone, shot['frame'], shot['id'], flush=True)
    # The extended campus also has Xiyuan. The public R78 base only has
    # the other eight replacements, so do not credit Xiyuan on that input.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from check import PREVIOUS
    scene = bpy.context.scene
    prev = {}
    for code, key in PREVIOUS.items():
        if code == 'HS-052':
            if data['base'] == '00 · R78 四区现场巡看':
                continue
            pivot = scene.objects[key]
            assert not any(o.name.endswith(' ｜ 317102401') and not o.hide_render for o in scene.objects)
        else:
            pivot = scene.objects['R78 / ' + key]
            assert pivot['site'] == key
        count = sum(o.type == 'MESH' and not o.hide_render for o in pivot.children_recursive)
        assert count > 0, key
        prev[code] = [pivot.name, count]
    print('PRIOR_MODELS', json.dumps(prev, ensure_ascii=False), flush=True)
