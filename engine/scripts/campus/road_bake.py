# SPDX-License-Identifier: MIT
"""Recompile and verify a single source-derived road support change in isolation.
Reads either the signed original or the resulting delivery. Never writes over
the checkout or the decoded survey. See docs/road-support.md.
"""
import argparse
import gzip
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from common import DATUM, DEST, SOURCE, STEP, X, Z, field
from gate_fit import fragments, sha, unpack
from navigation import compile_navigation, corridor_costs, encode, local_cost
from road_support import WAY, records, require, restored
from surface import compile_surface

GEOMETRY = 'e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'
ORIGINAL = {
    'contact': '5eef05d2a5a129de6d4809e5c743e7e10c6c1e30af70f24986aa3af212692fa2',
    'navigation': '3f9f96f59172fcfa408262e44ee0b538ad86aace02042c1255b692900bfe70ad',
    'finishes': '6cda57ee76248cbd495689fca6d654603dd7ec0c293c383c6975a602ce866d6c',
}


def read(path):
    return json.loads(path.read_bytes())


def archive(ref):
    data = (Path('public') / ref['path']).read_bytes()
    require(sha(data) == ref['sha256'] and len(data) == ref['bytes'],
            'Stale atlas entry ' + ref['path'])
    return data


def visible(atlas):
    """Require the actual top face of the signed render pack, not a nearby road."""
    rows = records()
    points = np.array([[r['x'], 0, r['z']] for r in rows])
    hits = [[] for r in rows]
    for (page, part), faces, ink, _, _, _ in fragments(atlas, points.min(0), points.max(0)):
        lo, hi = faces.min(1), faces.max(1)
        for p, found in zip(points, hits):
            near = (lo[:, 0] <= p[0]) & (hi[:, 0] >= p[0]) & (lo[:, 2] <= p[2]) & (hi[:, 2] >= p[2])
            for i in np.flatnonzero(near):
                a, b, c = faces[i]
                u, v = b-a, c-a
                n = np.cross(u, v)
                if n[1] <= 1e-7:
                    continue
                m, l = np.cross(p-a, v)[1]/n[1], np.cross(u, p-a)[1]/n[1]
                if min(m, l, 1-m-l) < -1e-6:
                    continue
                y = float(a[1]+m*u[1]+l*v[1])
                found.append((y, n[1]/np.linalg.norm(n), ink[i, 18:].tobytes().hex(), page, part, int(i)))
    result = []
    for row, found in zip(rows, hits):
        require(found, 'No visible road shoulder')
        y, up, rgb_kind, page, part, face = max(found)
        require(up > .97 and rgb_kind == 'b5ad9900' and abs((DATUM+y)*1000-row['after']) < 6,
                'The highest face is not the expected road shoulder')
        result.append(dict(**row, surface=[page, part, face], visibleY=round(y, 6)))
    return result


def compare_surfaces(before, after):
    h, data, prior = before
    header, revised, arrays = after
    require(h == header and sha(data) == ORIGINAL['contact'], 'Full surface reproduction failed')
    require(all(np.array_equal(arrays[k], prior[k]) for k in arrays if k != 'grid'),
            'Non-terrain arrays changed')
    rows = records()
    cells = {((r['z']-Z)//STEP, (r['x']-X)//STEP) for r in rows}
    require(set(zip(*np.where(prior['grid'] != arrays['grid']))) == cells and
            all(not arrays['wet'][j, i] and not arrays['omit'][j-1:j+1, i-1:i+1].all() for j, i in cells),
            'Unexpected terrain footprint')
    old = unpack(gzip.decompress(data))[1]
    new = unpack(gzip.decompress(revised))[1]
    offset = len(old) - 18*sum(r[3] for r in h['pages'])
    require(new[2*arrays['grid'].size:offset] == old[2*arrays['grid'].size:offset],
            'Water, cuts or trees changed')
    changed = []
    for tx, tz, kind, count, *_ in h['pages']:
        end = offset + 18*count
        a, b = old[offset:end], new[offset:end]
        offset = end
        if a == b:
            continue
        def xyz(blob):
            return np.frombuffer(blob, 'u1').reshape(18, count).T.copy().view('<i2').reshape(count, 3, 3)
        p, q = xyz(a), xyz(b)
        require(kind == 'land' and np.array_equal(p[:, :, [0, 2]], q[:, :, [0, 2]]),
                'Changed a non-terrain page or footprint')
        faces = np.flatnonzero((p != q).any((1, 2))).tolist()
        changed.append(dict(page=[tx, tz, kind], faces=faces, before=sha(a), after=sha(b)))
    require(len(changed) == 1 and len(changed[0]['faces']) == 12, 'Unexpected edge triangulation')
    return changed


def navigation(data, before, after, current_is_old):
    """Bind only the verified neighbourhood. Other areas have separately
    authored cost revisions, e.g. parking aisles and vehicle projections."""
    h, raw = unpack(gzip.decompress(data))
    old = compile_navigation(field(), before)
    new = compile_navigation(restored(field(), after['grid']), after)
    cost, area = local_cost(old, new)
    require(old[0] == h, 'Navigation metadata changed')
    current = np.frombuffer(raw, 'u1', cost.size).reshape(cost.shape)
    require(corridor_costs(current) == raw[cost.size:], 'Invalid portal costs')
    expected = old[1] if current_is_old else cost
    require(np.array_equal(current[area], expected[area]), 'Stale road cells')
    original = np.where(area, old[1], current)
    require(sha(encode(h, original)) == ORIGINAL['navigation'], 'Unverified navigation baseline')
    revised = np.where(area, cost, current)
    j, i = np.where(original != revised)
    opened = ((original & 63) == 0) & ((revised & 63) > 0)
    delta = dict(cells=len(j), opened=int(opened.sum()),
                 bounds=[int(i.min()+X), int(j.min()+Z), int(i.max()+X), int(j.max()+Z)],
                 portals=sum(a != b for a, b in zip(corridor_costs(original), corridor_costs(revised))),
                 preservedOutside=int(np.sum((old[1] != new[1]) & ~area)),
                 preexisting=int(np.sum(old[1] != original)))
    return encode(h, revised), delta


def rebind(out, old, new, bounds):
    from shapely import box, LineString, Point
    area = box(*bounds)
    families = ('stock', 'commuter', 'coach-parked', 'street-parked', 'links')
    paths = [Path('content/vehicles')/(k+'.json') for k in families] + [SOURCE/'gate-profiles.json']
    checked = {}
    for path in paths:
        doc = read(path)
        require(doc.get('geometry', GEOMETRY) == GEOMETRY, 'Unverified geometry: ' + str(path))
        if path.stem == 'links':
            refs = {'contact': 'contact', 'navigation': 'navigation'}
            routes = list(doc['links'].values())
        elif path.stem == 'gate-profiles':
            refs = {'contact': 'contact'}
            routes = [[unit['center']] for unit in doc['profiles']]
        else:
            refs = {'fittedContact': 'contact'}
            routes = [[u['p'], u['approach'], u['entry'], *u.get('roadPath', [])] for u in doc['units']]
        distances = []
        for route in routes:
            xz = [(x, z) for x, _, z in route]
            distances.append(area.distance(LineString(xz) if len(xz) > 1 else Point(*xz[0])))
        require(min(distances) > 20, 'Re-survey nearby access before re-signing ' + str(path))
        checked[path.stem] = dict(count=len(routes), nearest=round(min(distances), 2))
        data = path.read_bytes()
        for key, group in refs.items():
            digest = old[group]['sha256']
            require(doc[key] == digest and data.count(digest.encode()) == 1, 'Stale ' + str(path))
            data = data.replace(digest.encode(), new[group]['sha256'].encode())
        (out/path).parent.mkdir(exist_ok=True, parents=True)
        (out/path).write_bytes(data)
    return checked


def compare_finishes(prior, revised, bounds):
    def layers(blob):
        header, data = unpack(gzip.decompress(blob))
        at = 0
        result = []
        for item in header['charts']:
            c = dict(item)
            m, n = c['rows']//16, c['cols']//16
            blocks = c.pop('blocks')
            index = np.frombuffer(data, '<u4', m*n, at)
            at += m*n*4
            ink = np.frombuffer(data, 'u1', blocks*64, at).reshape(blocks, 64)
            at += blocks*64
            a = ink[index].reshape(m, n, 16, 4).transpose(0, 2, 1, 3)
            result.append((c, a.reshape(m*16, n*4)))
        require(at == len(data), 'Invalid finish layout')
        return result

    count = 0
    for (h, a), (g, b) in zip(layers(prior), layers(revised), strict=True):
        require(h == g, 'Finish coverage changed')
        j, t = np.where(a != b)
        for bit in range(4):
            old, new = (a[j, t] >> (2*bit)) & 3, (b[j, t] >> (2*bit)) & 3
            for k in np.flatnonzero(old != new):
                x = h['x'] + (4*t[k]+bit+.5)*h['step']
                z = h['z'] + (j[k]+.5)*h['step']
                require(bounds[0] < x < bounds[2] and bounds[1] < z < bounds[3] and
                        h['palette'][old[k]] == 'solid' and h['palette'][new[k]] == 'stone',
                        'Unrelated sound surface changed')
                count += 1
    require(count == 68, 'Review finish coverage')
    return dict(solidToStone=count)


def bake(out):
    require(not out.exists(), 'Choose an unused export directory')
    manifest = SOURCE / 'atlas.json'
    atlas = read(manifest)
    require(atlas['geometry']['sha256'] == GEOMETRY, 'Review the new render pack')
    current = {k: archive(atlas[k]) for k in ORIGINAL}
    base = sha(current['contact']) == ORIGINAL['contact']
    require(all((sha(v) == ORIGINAL[k]) == base for k, v in current.items()), 'Mixed release inputs')
    proof = dict(way=WAY, records=visible(atlas), geometry=GEOMETRY)
    before = compile_surface(field('under'))
    after = compile_surface(restored(field('under')))
    proof['changed'] = compare_surfaces(before, after)
    nav, proof['road'] = navigation(current['navigation'], before[2], after[2], base)
    volumes = dict(contact=after[1], navigation=nav)
    with tempfile.TemporaryDirectory() as workspace:
        root = Path(workspace)
        (root/DEST).mkdir(parents=True)
        (root/SOURCE).mkdir(parents=True)
        new = atlas.copy()
        for key, data in volumes.items():
            ref = atlas[key]
            (root/'public'/ref['path']).write_bytes(data)
            new[key] = dict(ref, bytes=len(data), sha256=sha(data))
        (root/manifest).write_text(json.dumps(new, ensure_ascii=False, indent=2)+'\n')
        # Authenticate and reuse an identical finish chart across zlib versions.
        (root/'public'/atlas['finishes']['path']).write_bytes(current['finishes'])
        for path in DEST.glob('scene.*.wsp'):
            (root/path).symlink_to(path.resolve())
        subprocess.run([Path('node_modules/.bin/tsx').absolute(),
                        Path('scripts/campus/finishes.ts').absolute(), '--write'], cwd=root, check=True)
        new = read(root/manifest)
        finishes = (root/'public'/new['finishes']['path']).read_bytes()
        # The independent finish compiler uses gzip; compare the semantic
        # payload too, including the geometry and contact signatures it binds.
        header, _ = unpack(gzip.decompress(finishes))
        require(sha(finishes) == new['finishes']['sha256'] and
                header['contact'] == sha(after[1]) and header['geometry'] == GEOMETRY,
                'Finish chart is not bound to the corrected support')
        if base:
            proof['sound'] = compare_finishes(current['finishes'], finishes, proof['road']['bounds'])
        proof['binding'] = rebind(root, atlas, new, proof['road']['bounds'])
        proof['original'] = ORIGINAL
        proof['result'] = {k: new[k]['sha256'] for k in ORIGINAL}
        files = [path.relative_to(root) for path in root.rglob('*') if path.is_file() and not path.is_symlink()]
        if not base:
            require(all(path.read_bytes() == (root/path).read_bytes() for path in files),
                    'Current delivery is not exactly reproducible')
        proof['files'] = sorted(map(str, files))
        out.mkdir(parents=True)
        for path in files:
            (out/path).parent.mkdir(parents=True, exist_ok=True)
            (out/path).write_bytes((root/path).read_bytes())
        (out/'proof.json').write_text(json.dumps(proof, indent=2)+'\n')
    print(json.dumps(proof['road']), proof['result'])


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--output', type=Path, required=True)
    bake(cli.parse_args().output)
