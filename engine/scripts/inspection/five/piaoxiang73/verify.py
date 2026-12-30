# SPDX-License-Identifier: GPL-3.0-only
"""Independent asset, source identity and local street section checks."""
import argparse
from hashlib import sha256
import gzip
import json
from pathlib import Path
import struct

import numpy as np


def project(xz, triangles):
    """Upper envelope over a short section, skipping vertical triangles."""
    lo = triangles.min(1)
    hi = triangles.max(1)
    a, b, c = triangles.transpose(1, 0, 2)
    b, c = b-a, c-a
    det = b[:, 0]*c[:, 2]-b[:, 2]*c[:, 0]
    out = np.full(len(xz), -np.inf)
    left, top = xz.min(0)
    right, bottom = xz.max(0)
    visible = (hi[:, 0] >= left) & (lo[:, 0] <= right) & (hi[:, 2] >= top) & (lo[:, 2] <= bottom)
    for i in np.flatnonzero(visible & (abs(det) > 1e-7)):
        ids = np.flatnonzero((xz[:, 0] >= lo[i, 0]) & (xz[:, 0] <= hi[i, 0]) &
                             (xz[:, 1] >= lo[i, 2]) & (xz[:, 1] <= hi[i, 2]))
        dx, dz = xz[ids, 0]-a[i, 0], xz[ids, 1]-a[i, 2]
        u = (dx*c[i, 2]-dz*c[i, 0])/det[i]
        v = (dz*b[i, 0]-dx*b[i, 2])/det[i]
        inside = (u >= -1e-6) & (v >= -1e-6) & (u+v <= 1.000001)
        out[ids] = np.maximum(out[ids], np.where(inside, a[i, 1]+u*b[i, 1]+v*c[i, 1], -np.inf))
    return out


def verify_asset(blob, site):
    assert blob[4:8] == bytes(4)
    raw = gzip.decompress(blob)
    magic, version, length, size, kind = struct.unpack_from('<4sIII4s', raw)
    assert (magic, version, length, kind) == (b'glTF', 2, len(raw), b'JSON')
    doc = json.loads(raw[20:20+size])
    assert len(doc['nodes']) == 8 and len(doc['images']) == 5
    assert all('uri' not in r for r in doc['images']+doc['buffers'])
    data = memoryview(raw)[28+size:]

    def array(index, components):
        field = doc['accessors'][index]
        view = doc['bufferViews'][field['bufferView']]
        dtype = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[field['componentType']]
        return np.frombuffer(data, dtype, field['count']*components, view['byteOffset']).reshape(-1, components)

    objects, names, triangles = set(), set(), 0
    t_pieces = set()
    for node in doc['nodes']:
        part, = doc['meshes'][node['mesh']]['primitives']
        xyz = array(part['attributes']['POSITION'], 3)
        elements = array(part['indices'], 1)
        assert elements.max() < len(xyz) and np.isfinite(xyz).all()
        assert node['name'] not in names and 'matrix' not in node and 'children' not in node
        names.add(node['name'])
        first = 0
        for start, count, uid in node['extras']['sourceSpans']:
            assert start == first and count > 0 and uid not in objects
            family = uid.split('.')[1]
            if family in ('c05','c06','c07','c08','c09','d01','d04'):
                v = xyz[elements[3*start:3*(start+count)].reshape(-1)].reshape(-1, 3, 3)+site['p']
                t_pieces.add(family)
                if family.startswith('c'):
                    assert v[:, :, 0].min() >= 1393.60, uid
                elif family == 'd01':
                    assert np.all((v[:, :, 2].max(1) < 335.86) | (v[:, :, 2].min(1) > 338.70)), uid
                else:
                    assert v[:, :, 2].min() > 339.50, uid
            first += count
            objects.add(uid)
        assert first*3 == len(elements)
        triangles += first
        if node['name'] == 'piaoxiang73_signs':
            labels = node['extras']['sourceNames']
            assert all(any(mark in label for label in labels) for mark in
                       ['NG_C06_L', 'NG_C06_R', 'NG_D06', 'NG_D07', 'NG_D02_B', 'NG_E03'])
    assert t_pieces == {'c05','c06','c07','c08','c09','d01','d04'}
    assert triangles == 194899 and len(objects) == 229
    # Keep the whole old west approach and both arms of the T clear,
    # including StreetWalls' 52 cm reach around the rounded metre cells.
    w = np.array(site['walls']).reshape(-1, 3, 3)[:, :, [0, 2]]
    for x0,z0,x1,z1 in [(1392.97,335.76,1393,339.76),(1385.45,337.76,1393,338)]:
        gap = np.maximum(w.min(1)-[x1,z1], [x0,z0]-w.max(1)).clip(min=0)
        margin = np.linalg.norm(gap, axis=1).min()
        assert margin > .52, margin
        print('T', x0, z0, x1, z1, 'minimum wall clearance m', round(margin, 3))
    assert site['road'][-1] == site['entry'] and len(site['trees']) == 6
    assert sum(n for item in site['render'] for _, n in item['drop']) == 96
    print('GLB', len(blob), sha256(blob).hexdigest(), len(objects), 'sources', triangles, 'triangles')


def verify_survey(folder, site, decks):
    # capture.ts --authoring includes planted and road-aware ground geometry.
    raw = np.fromfile(folder/'visible.bin', dtype=[('face', '<u4'), ('rgba', '4u1'), ('xyz', '<f4', (3, 3))])
    lamps = {(r['page'], r['chunk']): r for r in site['render']}
    terrain = []
    for page, chunk, band, first, total, length in json.loads((folder/'visible.json').read_bytes()):
        part, raw = raw[:length], raw[length:]
        lamp = lamps.pop((page, chunk), None)
        if lamp is not None:
            assert (lamp['fragment'], lamp['faces']) == (first, total)
            # A changed street light must not accidentally retire paving.
            assert np.all(np.isin(part['rgba'][:, 3], [0, 30]))
            assert np.all(abs(part['xyz'][:, :, 0]-1396) < 1.1)
            assert np.all(np.minimum(abs(part['xyz'][:, :, 2]-327), abs(part['xyz'][:, :, 2]-356)) < .25)
            continue
        terrain.extend(part['xyz'][np.isin(part['rgba'][:, 3], [0, 4, 5, 9])])
    assert not len(raw)
    terrain = np.array(terrain, dtype=float)
    for title, samples in [('west', np.mgrid[1388.20:1389.5:.022, 351.6:354.7:.022]),
                           ('road', np.mgrid[1391.19:1404.40:.25, 319.:377.55:.25])]:
        points = samples.reshape(2, -1).T
        y = project(points, decks)
        old = project(points, terrain)
        valid = np.isfinite(y) & np.isfinite(old)
        delta = y[valid]-old[valid]
        assert len(delta) > 7000 and delta.min() > .006, (title, len(delta), delta.min(),
                                                          points[valid][np.argmin(delta)])
        print(title, len(delta), 'overlap probes, least clearance m', round(delta.min(), 4))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--survey', type=Path)
    parser.add_argument('--model', type=Path, default=Path('public/models/piaoxiang73.glb.gz'))
    parser.add_argument('--site', type=Path, default=Path(__file__).with_name('site.json'))
    args = parser.parse_args()
    site = json.loads(args.site.read_bytes())
    verify_asset(args.model.read_bytes(), site)
    faces = np.array(site['support']).reshape(-1, 3, 3)
    assert np.all(np.cross(faces[:, 1]-faces[:, 0], faces[:, 2]-faces[:, 0])[:, 1] > 0)
    decks = faces[faces[:, :, 1].mean(1) < -17.5]
    for x in (1392.42, 1399.42, 1403.3):
        points = np.column_stack([np.full(620, x), np.linspace(318.9, 377.65, 620)])
        y = project(points, decks)
        assert np.isfinite(y).all() and np.max(abs(np.diff(y))) < .065
    for index, *_, x, y, z in site['trees'][1:]:
        soil, = project(np.array([[x, z]])*.01, decks)
        assert abs(soil-y*.01) < .009, (index, soil)
    if args.survey:
        verify_survey(args.survey, site, decks)
    print('OK: three continuous sections and five signed B05 roots')


if __name__ == '__main__':
    main()
