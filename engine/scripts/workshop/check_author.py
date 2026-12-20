"""Background acceptance of the Blender UI workflow on a second, independent map.

Run with --factory-startup --background --disable-autoexec --python-exit-code 1.
Pass an optional fresh export root after -- to retain the sample map.
"""
import gzip
import json
import math
from pathlib import Path
import struct
import sys
import tempfile

import bpy


def checks(root):
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError('Run in a fresh background process without any source .blend')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ctx = bpy.context
    scene = ctx.scene
    # Exercise Run Script itself, including Blender's synthetic __file__ and re-registration.
    area = next(a for a in ctx.screen.areas if a.type == 'VIEW_3D')
    area.type = 'TEXT_EDITOR'
    area.spaces.active.text = bpy.data.texts.load(str(Path(__file__).resolve().with_name('author.py')))
    with ctx.temp_override(area=area):
        assert bpy.ops.text.run_script() == {'FINISHED'}
        assert bpy.ops.text.run_script() == {'FINISHED'}
    area.type = 'VIEW_3D'

    panel = ctx.window_manager.wushan_author
    panel.package = 'rivermill'
    panel.title = '河口装配厂'
    assert bpy.ops.wushan.create_map() == {'FINISHED'}
    mat = bpy.data.materials.new('Matt steel')
    mat.diffuse_color = (.35, .74, .56, 1.)
    mat['ws_surface'] = 'paint'

    def place(key, kind, pos):
        scene.cursor.location = pos
        panel.suffix = panel.label = key
        panel.kind = kind
        assert bpy.ops.wushan.place() == {'FINISHED'}
        return ctx.active_object

    def bind(key, kind, pos, scale):
        bpy.ops.mesh.primitive_cube_add(size=2., location=pos)
        ob = ctx.active_object
        ob.scale = scale
        ob.data.materials.append(mat)
        ctx.view_layer.update()
        before = ob.matrix_world.copy()
        panel.suffix = panel.label = key
        panel.binding = kind
        assert bpy.ops.wushan.bind() == {'FINISHED'}
        for i in range(4):
            for j in range(4):
                assert abs(ob.matrix_world[i][j]-before[i][j]) < 1e-5
        return ctx.active_object

    first = place('start', 'anchor', (1, -4, 0))
    entry = place('entry', 'anchor', (2, -3, 0))
    assert scene['ws_spawn'] == first
    assert bpy.ops.wushan.choose_start() == {'FINISHED'}
    assert scene['ws_spawn'] == entry
    bind('base', 'fixed', (0, 0, -.125), (5.5, 5.5, .125))
    door = bind('gate', 'slider', (0, 1, 1.22), (.73, .05, 1.22))
    assert door['ws_end'].location.x > 1.45
    place('in', 'place', (0, 2, 0))
    place('drop', 'zone', (-1, 3, 0))
    place('bench', 'bench', (1, 2, 0))
    crate = place('crate', 'crate', (-1, -1, 0))
    crate.rotation_euler.z = math.pi*.5
    place('ball', 'ball', (3, -2, 0))
    place('solid', 'solid', (4, 3, 0))
    scene['ws_spawn'].name = 'Renamed Landing'
    assert bpy.ops.wushan.compile(save=False) == {'FINISHED'}

    # A duplicate must be refused before either output is created.
    dup = entry.copy()
    scene.collection.objects.link(dup)
    panel.destination = str(root)
    try:
        bpy.ops.wushan.compile(save=True)
        raise AssertionError('Duplicate ID was accepted')
    except RuntimeError as error:
        assert 'duplicate ID' in str(error)
    bpy.data.objects.remove(dup, do_unlink=True)
    assert bpy.ops.wushan.compile(save=True) == {'FINISHED'}
    data = json.loads((root/'content/packs/rivermill.json').read_text(encoding='utf-8'))
    entities = {e['id']: e for e in data['entities']}
    assert data['spawn'] == 'rivermill.entry'
    assert entities['rivermill.entry']['p'] == [2, 0, 3]
    assert entities['rivermill.gate']['slide']['travel'] == [1.52, 0, 0]
    assert entities['rivermill.in']['tags'] == ['interior']
    assert entities['rivermill.bench']['body']['size'] == [2.1, .48, .41]
    assert abs(entities['rivermill.crate']['yaw'] - math.pi*.5) < 1e-5
    assert entities['rivermill.ball']['body']['radius'] == .122

    model = root/'public/models/rivermill.glb.gz'
    compressed = model.read_bytes()
    raw = gzip.decompress(compressed)
    length, = struct.unpack_from('<I', raw, 12)
    gltf = json.loads(raw[20:20+length])
    node = next(n for n in gltf['nodes'] if n['extras']['wsId'] == 'rivermill.gate')
    assert node['translation'] == entities['rivermill.gate']['p']
    assert node['name'] == entities['rivermill.gate']['view']['node']
    try:
        bpy.ops.wushan.compile(save=True)
        raise AssertionError('Overwrote existing content')
    except RuntimeError as error:
        assert 'already exists' in str(error)
    assert compressed == model.read_bytes()
    print('PASS: independent map, transforms, gate links, persistent IDs and overwrite guards')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if args:
        checks(Path(args[0]).resolve())
    else:
        with tempfile.TemporaryDirectory(prefix='ws-author-') as tmp:
            checks(Path(tmp))
