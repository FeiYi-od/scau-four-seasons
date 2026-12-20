# SPDX-License-Identifier: MIT
"""Turn a shape edit in a Wushan .blend into one new skinned jacket.
Run Blender in the background, with auto-execution disabled. The original
topology, UVs, atlas, weights and bind pose are authoritative. The .blend
does not have to contain any other character or the original source path.
"""
from copy import deepcopy
import argparse
import json
from pathlib import Path
import re
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from surface import Glb, Writer, ensure, save
from wardrobe import fingerprint, read_body, seams


def rings(indices):
    """Face ordering can change, index orientation and membership cannot."""
    tri = np.asarray(indices, dtype=np.int64)
    p = tri.argmin(axis=1)
    ordered = tri[np.arange(len(tri))[:, None], (p[:, None] + np.arange(3)) % 3]
    return ordered[np.lexsort(ordered.T)]


def read_edit(source, obj):
    mesh = obj.data
    count = len(mesh.vertices)
    ensure(count == len(source.attr('POSITION')), '顶点数量已变化，需要重新制作裁片')
    ident = mesh.attributes.get('wushan_index')
    ensure(ident and ident.domain == 'POINT' and ident.data_type == 'INT', '缺少原始顶点编号 wushan_index')
    indices = np.empty(count, dtype=np.int32)
    ident.data.foreach_get('value', indices)
    ensure(np.array_equal(np.sort(indices), np.arange(count)), '原始顶点编号重复或丢失')
    ensure(not mesh.shape_keys and all(m.type == 'ARMATURE' for m in obj.modifiers),
           '请在副本中完成形状编辑，仅保留骨架修改器')
    ensure(np.allclose(np.asarray(obj.matrix_world), np.eye(4), rtol=0, atol=1e-5),
           '对象变换已改变，请在编辑模式下调整服装')
    loop = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get('vertex_index', loop)
    tri = source.indices()
    ensure(len(mesh.polygons) == len(tri) and len(loop) == 3 * len(tri)
           and all(p.loop_total == 3 for p in mesh.polygons)
           and np.array_equal(rings(tri), rings(indices[loop].reshape(-1, 3))),
           '拓扑或三角面朝向有变化，不可沿用原有权重')
    uv = mesh.uv_layers.active
    ensure(uv, '缺少原始 UV')
    values = np.empty(len(loop) * 2, dtype=np.float32)
    uv.uv.foreach_get('vector', values)
    values = values.reshape(-1, 2)
    values[:, 1] = 1 - values[:, 1]
    ensure(np.allclose(values, source.attr('TEXCOORD_0')[indices[loop]], rtol=0, atol=2e-6),
           '版型回填不接受 UV 变化，请保留原始贴图坐标')
    raw = np.empty(count * 3, dtype=np.float32)
    mesh.vertices.foreach_get('co', raw)
    coords = np.empty((count, 3), dtype=np.float32)
    coords[indices] = raw.reshape(-1, 3)[:, [0, 2, 1]]
    coords[:, 2] *= -1
    return coords


def normals(vertices, tri):
    a, b, c = vertices[tri].transpose(1, 0, 2)
    face = np.cross(b-a, c-a)
    out = np.zeros_like(vertices)
    for i in range(3):
        np.add.at(out, tri[:, i], face)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-18), face


def rebuild(source, name, positions):
    ensure(re.fullmatch('[a-z][a-z0-9_-]{0,47}', name), '新外衣代号不正确')
    meta = deepcopy(source.doc['asset']['extras']['wushan'])
    ensure(meta['fit'] == 'campus-a1' and meta['part'] in ('outer', 'body')
           and name not in (meta['actor'], meta['actor'] + '-home', meta['outfit']), '请使用新的外衣代号')
    names, rest = source.bones()
    data, tri = read_body(source, names), source.indices()
    ensure(fingerprint(data, tri) == meta['identity']['outer'], '源外衣与登记指纹不一致')
    before = data['vertices']
    after = np.asarray(positions, dtype=np.float32).astype(np.float64)
    ensure(after.shape == before.shape and np.isfinite(after).all(), '无效顶点')
    distance = np.linalg.norm(after-before, axis=1)
    moved = distance > 1e-6
    ensure(moved.any(), '未发现版型变化，无需新增服装')
    after[~moved] = before[~moved]
    # Artists edit in metres. Retain the exact float32 bits at every unedited
    # vertex. Coincident UV splits must still coincide in the returned mesh.
    _, original, group = np.unique(before, axis=0, return_index=True, return_inverse=True)
    gap = np.linalg.norm(after - after[original[group.reshape(-1)]], axis=1)
    ensure(gap.max() < 2e-6, 'UV 分缝处打开了缺口，请同时选中重叠顶点')
    after = after[original[group.reshape(-1)]]
    edge = seams(data, tri)
    ensure(len(edge) == meta['seamEdges'] == meta['matchedEdges'], '源服装接缝不完整')
    data['vertices'] = after
    ensure(seams(data, tri) == edge, '领口、袖口或下摆的接缝已被移动')
    # Transport custom shading normals by the minimum rotation of the
    # surrounding faces so untouched embroidery and hard folds stay intact.
    old, f = normals(before, tri)
    new, h = normals(after, tri)
    edited = moved[tri].any(axis=1)
    ensure(np.all((f[edited] * h[edited]).sum(axis=1) > 0),
           '编辑导致局部翻面或退化，请检查修改区域')
    cross = np.cross(old, new)
    cosine = (old * new).sum(axis=1)
    active = (np.linalg.norm(cross, axis=1) > 1e-9) & (cosine > -.999)
    n, c = data['normals'][active], cross[active]
    tilt = np.cross(c, n)
    data['normals'][active] = n + tilt + np.cross(c, tilt) / (1+cosine[active, None])
    writer = Writer()
    writer.bind(source, rest)
    writer.layer('outer', data, writer.material(source), tri)
    meta.update(part='outer', outfit=name, editedFrom=source.sha)
    meta['identity']['outer'] = fingerprint(data, tri)
    writer.doc['asset']['extras'] = {'wushan': meta}
    result = dict(actor=meta['actor'], layer=name, head=meta['identity']['head'],
                  moved=int(moved.sum()), peakMillimetres=round(float(1000*distance.max()), 4),
                  matchedEdges=len(edge), source=source.sha)
    return writer.pack(), result


def main(args):
    import bpy
    flags = argparse.ArgumentParser(description=__doc__)
    flags.add_argument('source', type=Path, help='original body or outer GLB from the pieces directory')
    flags.add_argument('output', type=Path, help='new outfit-id.glb, without an existing file')
    args = flags.parse_args(args)
    ensure(not args.output.exists() and args.output.suffix == '.glb', '请指定未使用的 GLB 路径')
    source = Glb(args.source, piece='outer')
    found = [obj for obj in bpy.data.objects if obj.type == 'MESH' and obj.get('wushan_slot') == 'outer'
             and obj.get('source_sha256') == source.sha]
    ensure(len(found) == 1, '请使用创建工程时的同一份 4K 原始裁片，并只保留一个待改外衣对象')
    payload, report = rebuild(source, args.output.stem, read_edit(source, found[0]))
    save(args.output, payload)
    print(json.dumps(report, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--')+1:])
