# SPDX-License-Identifier: GPL-3.0-only
"""Install three reviewed centre buildings into the R78 shared layer."""
from contextlib import contextmanager
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import sys

import bpy


_DISTRICTS = Path(__file__).resolve().parents[1]
_CENTER = _DISTRICTS / 'center'
_SITES = (
    ('lakeside', '竹园东翼', (1, 4)),
    ('gymnasium', '田家炳体育馆', (5, 2)),
    ('archives', '档案馆', (5, 1)),
)


@contextmanager
def _sources():
    # Local preview scripts also run as Blender entry points with short imports.
    files = {'scene': _DISTRICTS / 'scene.py',
             'surfaces': _DISTRICTS / 'facade78' / 'surfaces.py'}
    for key in ('model', 'materials', *(item[0] for item in _SITES),
                *(item[0] + '_scene' for item in _SITES)):
        files[key] = _CENTER / (key + '.py')
    saved = {k: sys.modules[k] for k in files if k in sys.modules}
    path, no_cache = sys.path[:], sys.dont_write_bytecode
    try:
        sys.dont_write_bytecode = True
        loaded = {}
        for name, file in files.items():
            spec = spec_from_file_location(name, file)
            module = loaded[name] = sys.modules[name] = module_from_spec(spec)
            spec.loader.exec_module(module)
        yield loaded
    finally:
        for name in files:
            sys.modules.pop(name, None)
        sys.modules.update(saved)
        sys.path[:] = path
        sys.dont_write_bytecode = no_cache


def install(parent):
    scene = bpy.context.scene
    sites, views, retire, counts = [], [], [], {}
    with _sources() as sources:
        planned = []
        for name, title, choices in _SITES:
            manifest = json.loads((_CENTER / (name + '.json')).read_text(encoding='utf-8'))
            meta, = manifest['sites']
            module, preview = sources[name], sources[name + '_scene']
            collector = sources['scene'].MeshCollector()
            collector.district = 'center'
            module.build(collector)
            site, = collector.sites.values()
            if site['id'] != meta['id'] or site['pad'] != module.PAD_ID:
                raise ValueError(f"Unexpected site or pad: {site['id']}")
            for key in meta['replaceNames']:
                obj = scene.objects.get(key)
                if obj is None or obj.type != 'MESH':
                    raise ValueError(f'Missing R78 shell: {key}')
                retire.append(obj)
            planned.append((module, preview, site, name, title, choices))

        for module, preview, site, name, title, choices in planned:
            options = {} if name == 'archives' else {'grouped': True}
            col, root, meshes = preview.build_site_into_collection(
                parent, site, module.PAD_Z, **options)
            preview.add_interior_lights(col, root)
            sites.append(site['id'])
            counts[site['id']] = len(meshes)
            cameras = preview.camera_specs()
            # R78 street trees obscure the original distant entrance views.
            # Move into the south forecourt and onto the west entrance axis.
            if name == 'gymnasium':
                cameras[2] = ('south_portal', '南入口门厅与雨棚',
                              (-91.4, -305.7, 12.48), (-93.72, -299.35, 13.23), 21.0, None)
            if name == 'archives':
                cameras[1] = ('west_portal', '西入口门框与门廊',
                              preview.local_to_world(-27.7, 0.25, 1.42),
                              preview.local_to_world(-21.1, 0.25, 3.15), 21.0, None)
            for index in choices:
                key, label, eye, target, lens, _ = cameras[index]
                views.append([name + '_' + key, title + ' · ' + label.split('（')[0],
                              list(eye), list(target), lens])

    for obj in retire:
        obj.hide_render = obj.hide_viewport = True
    return dict(sites=sites, hidden=[obj.name for obj in retire], views=views, mesh_counts=counts)
