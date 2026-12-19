# SPDX-License-Identifier: GPL-3.0-only
"""Use only the new dorm buildings. Leave the 33/34 context and campus terrain in place."""
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent.parent / 'qilin_south'
BLOCKS = {
    32: ('1159609637', ['south32_mid', 'courtyard_core', 'east_bridge']),
    36: ('1159609640', ['hero2007_west', 'north36_mid', 'west_bridge_detail']),
    35: ('1159609635', ['south35_mid', 'west_gap_bridge', 'aerial247_cluster']),
}


def transplant(objects):
    # Some later campus assemblies have pruned the point clouds. Resolve by
    # world position, never assume the original array indices survived.
    clouds, moves, used = {}, [], set()
    for block in BLOCKS:
        for zone, name, _, xy, dest in json.loads((HERE / f'trees{block}.json').read_text()):
            assert zone == 'qilin_south'
            if name not in clouds:
                candidates = []
                for ob in objects:
                    if ob.type != 'MESH' or ob.hide_render:
                        continue
                    if ob.name != name and not ob.name.endswith(' · ' + name):
                        continue
                    coords = np.empty(len(ob.data.vertices) * 3, np.float32)
                    ob.data.vertices.foreach_get('co', coords)
                    mat = np.asarray(ob.matrix_world)
                    loc = coords.reshape(-1, 3) @ mat[:3, :3].T + mat[:3, 3]
                    candidates.append((ob, loc))
                clouds[name] = candidates
            hits = [(ob, int(i)) for ob, pts in clouds[name]
                    for i in np.flatnonzero(np.linalg.norm(pts[:, :2] - xy, axis=1) < .05)]
            if len(hits) != 1:
                raise RuntimeError(('Cannot identify planting', block, name, xy, hits))
            ob, index = hits[0]
            assert (ob.name, index) not in used
            used.add((ob.name, index))
            moves.append([ob.name, index, dest])
    for name in sorted({m[0] for m in moves}):
        ob = objects[name]
        ob.data = ob.data.copy()
        for key, i, dest in moves:
            if name == key:
                ob.data.vertices[i].co = ob.matrix_world.inverted() @ Vector(dest)
        ob.data.update()
    return moves


def install(parent):
    objects = bpy.context.scene.objects
    hidden, views, checks = [], [], {}
    moves = transplant(objects)
    for n, (parcel, shots) in BLOCKS.items():
        old = [o for o in objects if o.type == 'MESH' and not o.hide_render
               and o.name.endswith(' ｜ ' + parcel)]
        assert len(old) == 3, (n, old)
        hidden.extend(o.name for o in old)
        spec = spec_from_file_location(f'q{n}_scene', HERE / f'dorm{n}_scene.py')
        sc = module_from_spec(spec)
        spec.loader.exec_module(sc)
        gen = sc._load(f'q{n}_shell', HERE / f'dorm{n}.py')
        furn = sc._load(f'q{n}_furnish', HERE / f'dorm{n}_furnish.py')
        mc = sc.MeshCollector()
        mc.district = 'qilin_south'
        gen.build(mc)
        sid = f'qilin-south-{n}'
        assert mc.sites[sid]['pad'] == parcel
        pack, root = sc.install_site(parent, mc.sites[sid], sc.PADS[sid])
        branches = furn.build(pack, sid)
        extra = [gen.Local(None, gen.B36).depth] if n == 36 else []
        margins, counts = getattr(sc, f'verify_furnish{n}')(branches, root, *extra)
        checks[sid] = dict(clearances=margins, counts=counts, pad=sc.PADS[sid])
        for key in shots:
            eye, target, lens, _, _, label = sc.CAMERAS[key]
            views.append([f'q{n}_{key}', f'启南{n} · {label}', eye, target, lens])
    return dict(sites=list(checks), views=views, checks=checks, hidden=hidden,
                touched=sorted({m[0] for m in moves}), transplants=moves)
