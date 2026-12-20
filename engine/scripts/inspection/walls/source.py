# SPDX-License-Identifier: MIT
"""Match wall-sized opposing panels in Blender extracts to shipped DS01 faces.

Run at repository root. No author scripts, maps or exported datasets are
changed. A .npz extract and the pinned, committed web packets are required.
"""
from collections import Counter, defaultdict
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import re
import struct
import subprocess
import numpy as np

DATUM = 6.13
MIN_WIDTH, MIN_HEIGHT = 1.10, 2.00
MIN_THICK, MAX_THICK = .071, .50


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read(root, rev, path):
    return subprocess.check_output(['git', '-C', str(root), 'show', rev+':'+path])


def packets(root, rev):
    record = {}
    def payload(tag):
        path = 'web/source/web/'+tag+'.gz'
        raw = read(root, rev, path)
        record[path] = sha(raw)
        return gzip.decompress(raw)

    def decode(tag, header_only=False):
        raw = payload(tag)
        if raw[:4] != b'DS01':
            raise ValueError('Invalid DS01 file '+tag)
        n = 8+struct.unpack_from('<I', raw, 4)[0]
        groups = json.loads(raw[8:n])
        if header_only:
            return groups[0][2:8]
        b = np.frombuffer(raw, dtype='u1', offset=n).reshape(14, -1).T.copy()
        if len(b) != sum(row[0] for row in groups):
            raise ValueError('Truncated '+tag)
        return groups, b.reshape(-1, 3, 14)
    return record, decode, json.loads(payload('site-nav'))['sites']


def shipped(groups, cells, frame):
    """Index unique, correctly wound, solid-colour triangles by all their vertices."""
    table, k = {}, 0
    for group, row in enumerate(groups):
        n = row[0]//3
        b, k = cells[k:k+n], k+n
        if row[1] or row[2:8] != frame:
            continue
        keep = np.all(b[:, :, 9] == 0, axis=1)
        keep &= (b[:, :, 6:9] == b[:, :1, 6:9]).all(axis=(1, 2))
        xyz = b[:, :, :6].view('<i2')
        keep &= np.ptp(xyz[:, :, 2].astype(float), axis=1)*frame[-1] > MIN_HEIGHT-.005
        for face in np.flatnonzero(keep):
            key = xyz[face].tobytes()+b[face, 0, 6:9].tobytes()
            table[key] = (group, int(face)) if key not in table else None
    return table


def rectangle(points):
    """Return corner codes and a rectangular domain only for a full right triangle."""
    uv = np.round(points[:, :2], 4)
    corners = sorted(set(map(tuple, uv)))
    heights = sorted(set(np.round(points[:, 2], 4)))
    if len(corners) != 2 or len(heights) != 2:
        return None
    a, b = corners
    if np.linalg.norm(np.subtract(b, a)) < MIN_WIDTH or heights[1]-heights[0] < MIN_HEIGHT:
        return None
    code = {2*int(tuple(v) == b)+int(round(h, 4) == heights[1])
            for v, h in zip(uv, points[:, 2])}
    if len(code) != 3:
        return None
    return (a, b, *heights), code


def panels(triangles):
    """Two unique triangles, same winding and ink, sharing the diagonal."""
    boxes = defaultdict(list)
    for points, color, meta in triangles:
        sample = rectangle(points)
        if sample is not None:
            key, corners = sample
            normal = np.cross(points[1]-points[0], points[2]-points[0])[:2]
            boxes[(key, color)].append((corners, normal, meta))
    for ((a, b, low, high), color), pair in boxes.items():
        if len(pair) != 2:
            continue
        (v, x, m), (w, y, n) = pair
        if v & w not in ({0, 3}, {1, 2}) or x@y <= 0:
            continue
        yield dict(a=np.array(a), b=np.array(b), low=low, high=high, ink=color,
                   normal=x/np.linalg.norm(x), faces=[m, n])


def thickness(left, right):
    if left['normal']@right['normal'] > -.9999:
        return None
    if any(abs(left[k]-right[k]) > .003 for k in ('low', 'high')):
        return None
    a, b = left['a'], left['b']
    c, d = right['a'], right['b']
    if np.dot(b-a, d-c) < 0:
        c, d = d, c
    n = left['normal']
    u = (b-a)/np.linalg.norm(b-a)
    off = np.stack((c-a, d-b))
    gap = float(abs((off@n).mean()))
    if not MIN_THICK <= gap <= MAX_THICK:
        return None
    if np.max(np.abs(off@u)) > .006 or np.ptp(off@n) > .003:
        return None
    return (a+c)/2, (b+d)/2, gap


def pairs(rects):
    # Reject double skins with ambiguous partners rather than picking the closest.
    links = defaultdict(list)
    for i, left in enumerate(rects):
        for j in range(i+1, len(rects)):
            other = rects[j]
            if left['ink'] != other['ink']:
                continue
            result = thickness(left, other)
            if result is not None:
                links[i].append((j, result))
                links[j].append((i, result))
    for i, options in links.items():
        j, data = options[0]
        if i < j and len(options) == len(links[j]) == 1:
            yield rects[i], rects[j], *data


def frame_matrix(placement):
    theta, h = placement['angle'], placement['scale']
    c, s = np.cos(theta)*h, np.sin(theta)*h
    return np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])


def collect(directory, site, groups, cells, frame):
    k = site['id']
    index = shipped(groups, cells, frame)
    matrix = frame_matrix(site['placement'])
    loc = np.array(site['placement']['translation'])
    base, step = np.array(frame[:3]), np.array(frame[3:])
    table = directory/(k+'.json')
    data = directory/(k+'.npz')
    counts, cache, found = Counter(), {}, []
    with np.load(data, allow_pickle=False) as arrays:
        for obj, (name, group, mesh, pose) in enumerate(json.loads(table.read_text())):
            counts['objects'] += 1
            if mesh not in cache:
                key = str(mesh)
                cache[mesh] = arrays['p'+key], arrays['c'+key], arrays['k'+key]
            source, rgb, kind = cache[mesh]
            counts['triangles'] += len(source)
            transform = np.array(pose)
            local = source@transform[:3, :3].T+transform[:3, 3]
            span = np.ptp(local, axis=1)
            tall = (span[:, 2] >= MIN_HEIGHT) & (np.linalg.norm(span[:, :2], axis=1)*site['placement']['scale'] >= MIN_WIDTH)
            ids = np.flatnonzero(tall & (kind == 0))
            counts['opaqueTall'] += len(ids)
            counts['nonOpaqueTall'] += int(np.count_nonzero(tall))-len(ids)
            if not len(ids):
                continue
            points = local[ids]@matrix+loc
            quant = np.rint((points-base)/step).astype('<i2')
            matches = []
            for p, q, i in zip(points, quant, ids):
                ref = index.get(q.tobytes()+rgb[i].tobytes())
                if ref is None:
                    continue
                # Form rectangles in the original unquantised ENU frame,
                # retain the actual shipped vertices for final-page checks.
                xyz = ((q*step+base)[:, [0, 2, 1]]*[1, 1, -1]-[0, DATUM, 0]).round(7)
                matches.append((p, rgb[i].tobytes(), [int(i), *ref, *xyz.ravel().tolist()]))
            counts['sameDS01'] += len(matches)
            rects = list(panels(matches))
            counts['rectangles'] += len(rects)
            for left, right, a, b, thick in pairs(rects):
                found.append(dict(obj=obj, node=name, family=group, mesh=mesh,
                    a=(a*[1, -1]).tolist(), b=(b*[1, -1]).tolist(),
                    thickness=round(thick, 5), bottom=round(left['low']-DATUM, 5),
                    top=round(left['high']-DATUM, 5), color=left['ink'].hex(),
                    faces=left['faces']+right['faces']))
    counts['pairs'] = len(found)
    return dict(id=k, counts=counts, panels=found, files={f.name:sha(f.read_bytes()) for f in [table, data]})


def navigation(layout, site):
    """Name a compiled record only if every local coordinate still agrees."""
    if layout['placement'] != site['placement']:
        raise ValueError('Site placement changed')
    def names(rows, convert, packet):
        def key(row):
            return json.dumps(row, separators=(',', ':'))
        index = {}
        for row in rows:
            k = key(convert(row))
            index[k] = None if k in index else row['id']
        return [[index.get(key(q)), *q] for q in packet]
    floor = names(layout['floors'], lambda f:[f['z'], f['poly'], f.get('holes', [])], site['floors'])
    walls = names(layout['walls'], lambda w:[*w['a'], *w['b'], w['bottom'], w['top'], w.get('radius', 0)], site['walls'])
    return dict(placement=site['placement'], floors=floor, walls=walls)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--upstream', type=Path, required=True)
    parser.add_argument('--meshes', type=Path, required=True)
    parser.add_argument('--out', type=Path, default=Path('local/inspection/walls'))
    args = parser.parse_args()
    rev = json.loads(Path('content/campus/atlas.json').read_text())['source']
    if not re.fullmatch('[a-f0-9]{40}', rev):
        raise ValueError('Pinned full SHA required')
    files, decode, sites = packets(args.upstream, rev)
    groups, cells = decode('site-base')
    report = dict(source=rev, sourceFiles=files, sites=[])
    for site in sites:
        key = site['id']
        if key not in ('xy', 'hs', 'js'):
            continue
        result = collect(args.meshes, site, groups, cells, decode('site-'+key, True))
        path = 'tools/site-geometry/layouts/'+key+'.json'
        blob = read(args.upstream, rev, path)
        files[path] = sha(blob)
        result['nav'] = navigation(json.loads(blob), site)
        print(key, result['counts'], flush=True)
        report['sites'].append(result)
    args.out.mkdir(exist_ok=True, parents=True)
    (args.out/'source.json').write_text(json.dumps(report, ensure_ascii=False, separators=(',', ':'))+'\n')


if __name__ == '__main__':
    main()
