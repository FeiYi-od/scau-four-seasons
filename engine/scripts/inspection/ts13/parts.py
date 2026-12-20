# SPDX-License-Identifier: GPL-3.0-only
"""Cross-check TS13's Blender source, the reduced draw table and the actual GLB.
Only immutable authoring pages ship here, never the mesh or a physics body.
"""
import gzip
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import numpy as np
from pack import axis, compact, xyz

SITE = 'ts-shop-13'
REV = '5aaecd112ef3d753dd4d32399678cfb34f0198be'


def digest(buf):
    return hashlib.sha256(buf).hexdigest()


def role(ob, mesh):
    if ob['count']:
        return 'stock'
    if mesh['stock'] and json.loads(mesh['stock'])[0] == 'ts13-display':
        return 'display-goods'
    name = ob['name']
    for key, words in (
        ('basket', ('手提篮',)), ('basket-stand', ('提篮托盘',)),
        ('seat', ('高脚座', '钢椅')), ('table', ('灰面桌',)),
        ('shelf', ('层板及卡条', '中脊与矮挡板', '黑漆钢架', '价签槽')),
        ('checkout-goods', ('待结算 · ',)), ('scanner', ('手持扫码器',)),
        ('cooler', ('柜体和制冷组件',)), ('price-label', ('台卡',)),
        ('planter', ('栽植槽',)), ('plant', ('彩叶、',)), ('umbrella', ('外摆伞',)),
        ('counter', ('工作台、传送带',)), ('screen', ('顾客屏和操作屏',)),
        ('window', ('落地窗',)), ('floor', ('深灰引导边与逐片地砖',)),
    ):
        if any(w in name for w in words):
            return key
    return {'02': 'wall', '03': 'entry', '05': 'column', '06': 'ceiling',
            '07': 'equipment', '08': 'light', '30': 'checkout', '43': 'awning'}.get(
                ob['group'].split(' / ')[1][:2], 'fixture')


def verify_draws(objects, raw):
    doc = json.loads(raw[20:20+struct.unpack_from('<I', raw, 12)[0]])
    links = {}
    for obj in objects:
        assert obj['draw']
        for draw in obj['draw']:
            links.setdefault(draw['node'], []).append(draw)
    assert len(links) == len(doc['nodes'])
    for node in doc['nodes']:
        draws = links.pop(node['name'])
        inst = node.get('extensions', {}).get('EXT_mesh_gpu_instancing')
        if inst:
            n = doc['accessors'][inst['attributes']['TRANSLATION']]['count']
            assert sorted(d['instance'] for d in draws) == list(range(n))
        else:
            count = 0
            for draw in sorted(draws, key=lambda o: o['firstFace']):
                assert draw['firstFace'] == count and draw['faces'] > 0
                count += draw['faces']
            primitive, = doc['meshes'][node['mesh']]['primitives']
            assert count*3 == doc['accessors'][primitive['indices']]['count']
    assert not links


def pages(raw, preview):
    original = json.loads((raw/'index.json').read_bytes())
    records = (preview/'source.json').read_bytes()
    source = json.loads(records)
    assert source['source'] == REV and source['site'] == SITE and source['plot'] == '205502524'
    glb = (preview/'public/models/ts13.glb.gz').read_bytes()
    assert source['export']['sha256'] == digest(glb)
    assert original['meshes'] == source['meshes'] and original['mats'] == source['mats']
    assert len(original['objects']) == len(source['objects']) == 1398
    materials = [m['name'] for m in original['mats']]
    cache, masters, rows = {}, {}, []
    start = 0
    for ob, base in zip(source['objects'], original['objects']):
        assert all(ob[field] == base[field] for field in ('name', 'parent', 'group', 'key', 'count'))
        k = ob['key']
        mesh = original['meshes'][k]
        if k not in cache:
            with np.load(raw / (str(k)+'.npz')) as arrays:
                positions = arrays['p'][np.unique(arrays['tri'])]
                assert len(arrays['tri']) == mesh['n'] and len(positions)
                indices = np.unique(arrays['mat']).tolist()
                assert 0 <= min(indices) <= max(indices) < len(materials)
                cache[k] = positions, indices
        pts, indices = cache[k]
        transform = np.array(base['matrix'])
        pivot = xyz(transform[:3, 3])
        assert np.linalg.norm(ob['p']-pivot) < 1e-5
        world = pts @ (axis @ transform[:3, :3]).T + pivot
        bounds = np.stack([world.min(axis=0), world.max(axis=0)]).round(5).tolist()
        assert np.isfinite(bounds).all()
        key = SITE+'.'+digest(ob['name'].encode())[:20]
        row = dict(id=key, name=ob['name'], type='MESH', mesh=mesh['name'], role=role(ob,mesh),
                   collection=ob['group'], parent=ob['parent'], materials=indices, bounds=bounds,
                   pivot=ob['p'], triangles=mesh['n'], rawTriangles=mesh['n'], draw=ob['draw'])
        if k not in masters:
            masters[k] = len(rows)
            row['start'] = start
            start += mesh['n']
        else:
            row.update(instanceOf=masters[k], start=rows[masters[k]]['start'])
        if 'host' in ob:
            row['host'] = ob['host']
        if row['role'] in ('display-goods','stock','checkout-goods'):
            row['units'] = ob['count'] or 1
        rows.append(row)
    assert len(set(row['id'] for row in rows)) == len(rows)
    assert len(masters) == original['report']['meshes']
    assert start == original['report']['triangles']
    assert sum(o.get('units',0) for o in rows) == original['report']['stockUnits']
    verify_draws(rows, gzip.decompress(glb))
    expanded = sum(row['triangles'] for row in rows)
    counts = dict(objects=len(rows), meshes=len(rows), instances=len(rows)-len(masters),
                  materials=len(materials), uniqueMeshes=len(masters), triangles=start,
                  expandedTriangles=expanded, rawTriangles=expanded)
    bounds = np.array([o['bounds'] for o in rows])
    page = dict(schema=1,id=SITE,materials=materials,objects=rows,glbSHA256=digest(glb))
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf,mode='wb',mtime=0,compresslevel=9) as out:
        out.write(compact(page))
    packed = buf.getvalue()
    header = dict(id=SITE,name='泰山 13 栋 · 西亚兴安校园超市西门',zone='taishan',codes=['TS-025'],
                  collection='泰山 13 · 西亚兴安 · 入口、内装和外摆',counts=counts,parcel=source['plot'],
                  retired=[],pivotSource='shop_interior.ORIGIN',pivot=[1013.32,-10.9,499.156],
                  bounds=[bounds[:,0].min(axis=0).tolist(),bounds[:,1].max(axis=0).tolist()],
                  sha256=digest(records),glbSHA256=digest(glb),revision=REV,
                  bytes=len(packed),digest=digest(packed))
    index = dict(schema=1,coordinateFrame='Three XYZ metres [east,up-datum,-north]',datum=6.13,sites=[header])
    return {SITE+'.json.gz':packed, 'index.json':compact(index)+b'\n'}


if __name__ == '__main__':
    raw, preview, dst = map(Path, sys.argv[1:])
    result = pages(raw,preview)
    dst.mkdir(parents=True,exist_ok=True)
    for name, contents in result.items():
        target=dst/name
        if target.exists():
            if target.read_bytes()!=contents:raise ValueError('Output differs: '+name)
        else:
            target.write_bytes(contents)
        print(name,len(contents),digest(contents))
