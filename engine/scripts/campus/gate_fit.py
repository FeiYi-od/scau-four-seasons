# SPDX-License-Identifier: MIT
"""Rebuild the optional gate furniture fit, never the survey or collision files."""
import argparse
import gzip
import hashlib
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from inspection.shells import read, signed_scene, unpack, VERTEX

REV = 'd6991615be2ba2b407329827e34f15ae2f6de513'
FILES = {
    'src/seasons/life10.py': 'a94c9713bb596cf5fff0c13805b4012674b339019ff3cc40af8315bdc4073744',
    'src/seasons/planting_beds.py': '34f504d839873cb73cbf4cd5de2f26ddfbdb2e2fe6af1ded7e098c03347fb3ed',
    'web/source/web/src/gate.js': '32dbc02d69b134bc908439381c357da7ab5a41bad95730012a7cc88d7c4a007f',
    'web/source/web/src/planters.js': '1329446121fb6af6d81bfcd6e99ba9361d16eeea84c30013ed202cd776a594c0',
}
FINE = 'c6c3cf264244766ad91bd12e4f47d9d3524d16d753182382b224f55cb299f00c'
OUTPUT = Path('src/view/gateFit.json')


def verify(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def pack(obj):
    return json.dumps(obj, separators=(',', ':'), allow_nan=False, ensure_ascii=False)


def source(root, survey):
    inputs = read(survey / 'inputs.json')
    verify(inputs['rev'] == REV, 'Unexpected survey revision')
    for name, stamp in FILES.items():
        verify(sha((root / name).read_bytes()) == stamp, 'Inspect upstream change to ' + name)
        if name.startswith('web/'):
            verify(inputs['sources'][name] == stamp, 'Survey decoded from a different ' + name)
    raw = np.memmap(survey / 'fine.raw', mode='r', dtype=VERTEX).reshape(-1, 3)
    verify(sha(raw) == FINE, 'Inspect upstream fine model before rebinding any accessory')
    groups = read(survey / 'groups.json')['fine']
    vertices = np.empty((len(raw), 3, 3), 'f4')
    at = 0
    for n, season, *g in groups:
        # Keep the exact Float32 order of common.get_meshes / mesh.packet.
        part = slice(at, at + n // 3)
        p = raw[part]['xyz'] * np.array(g[3:6], 'f4') + np.array(g[:3], 'f4')
        vertices[part] = p[..., [0, 2, 1]]
        vertices[part, :, 1] -= 6.13
        vertices[part, :, 2] *= -1
        at += n // 3
    verify(at == len(raw), 'Incomplete group directory')
    return groups, raw, vertices


def contacts(atlas):
    body = Path('public/campus/surface.bin.gz').read_bytes()
    verify(sha(body) == atlas['contact']['sha256'], 'Stale contact archive')
    head, raw = unpack(gzip.decompress(body))
    nx = head['width'] // head['step'] + 1
    nz = head['height'] // head['step'] + 1
    n = nx * nz
    tab = np.frombuffer(raw, 'u1', 2 * n).reshape(2, n).T.copy().view('<i2')
    g = tab.reshape(nz, nx).cumsum(1, dtype='<i2').astype(float) * .01
    wet = np.unpackbits(np.frombuffer(raw, 'u1', (n + 7) // 8, 2 * n), bitorder='little')
    gaps = np.unpackbits(np.frombuffer(raw, 'u1', ((nx-1)*(nz-1)+7)//8,
                                      2*n+(n+7)//8), bitorder='little')

    def sample(x, z):
        u, v = (x-head['x'])/head['step'], (z-head['z'])/head['step']
        i, j = math.floor(u), math.floor(v)
        verify(0 <= i < nx-1 and 0 <= j < nz-1 and
               not wet[math.floor(v+.5)*nx+math.floor(u+.5)] and not gaps[j*(nx-1)+i],
               'No plain dry support for the proposed fit')
        u -= i
        v -= j
        a, b, c, d = g[j, i], g[j, i+1], g[j+1, i], g[j+1, i+1]
        return a+u*(b-a)+v*(c-a)+max(0, u+v-1)*(a-b-c+d)
    return sample


def fragments(atlas, minimum, maximum):
    head, body = unpack(signed_scene(Path('public/campus'), atlas['geometry']))
    offset = 0
    for band, tx, tz, count, x0, y0, z0, x1, y1, z1, size, page in head['pages']:
        block = body[offset:offset+size]
        offset += size
        if x0 > maximum[0] or x1 < minimum[0] or z0 > maximum[2] or z1 < minimum[2]:
            continue
        verify(sha(block)[:16] == page, 'Stale WSP ' + page)
        chunks, data = unpack(gzip.decompress(block))
        at = 0
        for ordinal, (n, x, y, z, scale, mat) in enumerate(chunks):
            begin = at
            at += (27 if mat >= 2 else 22)*n
            if mat != 0:
                continue
            rows = np.frombuffer(data, 'u1', 22*n, begin).reshape(22, n).T.copy()
            q = rows[:, :18].copy().view('<i2').reshape(n, 3, 3)
            q[:, 1:] += q[:, :1]
            world = q*scale + [x, y, z]
            if np.any(world.max((0, 1))[[0, 2]] < minimum[[0, 2]]) or \
               np.any(world.min((0, 1))[[0, 2]] > maximum[[0, 2]]):
                continue
            yield (page, ordinal), world, rows, np.array([x, y, z], 'f4'), scale, band
        verify(at == len(data), 'Incomplete page ' + page)


class Road:
    """Intersect exact WSP triangle tops. A colour or nearest neighbour never selects a floor."""
    def __init__(self, triangles, names, contact):
        self.t = np.concatenate(triangles)
        self.names = names
        self.p = self.t[:, 0]
        self.u, self.v = self.t[:, 1]-self.p, self.t[:, 2]-self.p
        self.d = self.u[:, 0]*self.v[:, 2]-self.v[:, 0]*self.u[:, 2]
        self.contact = contact
        self.pages = set()

    def height(self, x, z):
        a, b = x-self.p[:, 0], z-self.p[:, 2]
        u = (a*self.v[:, 2]-b*self.v[:, 0])/(self.d+1.e-30)
        v = (b*self.u[:, 0]-a*self.u[:, 2])/(self.d+1.e-30)
        idx = np.flatnonzero((abs(self.d) > 1.e-10) & (u >= -1.e-6) &
                             (v >= -1.e-6) & (u+v <= 1.000001))
        verify(len(idx), f'No pavement under {x:.4f} {z:.4f}')
        y = self.p[idx, 1]+u[idx]*self.u[idx, 1]+v[idx]*self.v[idx, 1]
        verify(np.ptp(y) < .002 and max(abs(y-self.contact(x, z))) <= .025,
               f'Ambiguous or unsupported pavement under {x:.4f} {z:.4f}')
        self.pages.update(self.names[i][0] for i in idx)
        return float(y.max())


def bind(atlas, raw, vertices, ids):
    """Require one world-frame match for every source face, including RGB and kind."""
    v = vertices[ids]
    rgb = raw[ids]['rgb'].mean(1).round().astype('u1')
    k = raw[ids]['kind'][:, 0]
    mid = v.mean(1)
    minimum, maximum = v.min((0, 1)) - .2, v.max((0, 1)) + .2
    hits, visible, frames = {}, {}, {}
    road, attribution = [], []
    for key, p, rows, origin, step, band in fragments(atlas, minimum, maximum):
        mask = (rows[:, 21] == 5) & (rows[:, 18:21] == [114, 117, 117]).all(1)
        mask &= (p.max(1)[:, [0, 2]] >= minimum[[0, 2]]).all(1)
        mask &= (p.min(1)[:, [0, 2]] <= maximum[[0, 2]]).all(1)
        if mask.any():
            road.append(p[mask])
            attribution.extend((*key, int(i)) for i in np.flatnonzero(mask))
        # Bounds prune candidates only. Match the 22 packed bytes exactly.
        subset = np.flatnonzero(((mid >= p.min((0, 1)) - step) &
                                 (mid <= p.max((0, 1)) + step)).all(1))
        if not len(subset):
            continue
        q = np.rint((v[subset]-origin)/step).astype('<i2')
        q[:, 1:] -= q[:, :1]
        packed = np.column_stack((q.view('u1').reshape(-1, 18), rgb[subset], k[subset]))
        table = defaultdict(list)
        for i, row in enumerate(rows):
            table[bytes(row)].append(i)
        for pos, code in zip(subset, packed):
            found = table.get(bytes(code))
            if found:
                face = int(ids[pos])
                verify(len(found) == 1 and face not in hits, f'Ambiguous fine.raw triangle {face}')
                hits[face] = (*key, found[0])
                visible[face] = p[found[0]]
                frames[key] = [len(rows), *map(int, origin), step]
    verify(len(hits) == len(set(hits.values())) == len(ids),
           f'Out of {len(ids)} source faces only {len(set(hits.values()))} unique assignments')
    return hits, visible, frames, Road(road, attribution, contacts(atlas))


def clusters(root, groups, raw, vertices):
    body = (root / 'web/source/web/src/planters.js').read_text()
    def field(key):
        return json.loads(re.search(r'const '+key+r'=(\[.*?\]);', body, re.S)[1])
    starts, spans = field('starts'), field('spans')
    verify(len(starts) == len(spans) == 18 and [g[:2] for g in groups[-2:]] == [[38016, 0], [52488, 0]],
           'Planter or stone assembly changed')
    pots, balls = [], []
    end = len(raw) - 18*972
    for i, (start, length) in enumerate(zip(starts, spans)):
        # gate.js removes the old collars. planters.js then removes each old
        # 192-triangle pot before these original flower and shoot spans.
        foliage = start - (2313 if start < 531522 else 2706) - i*192
        vessel = end + i*972
        soil = raw[vessel+26:vessel+972:27]
        verify(np.all(soil['rgb'] == [53, 41, 34]) and
               np.all(raw[vessel:vessel+972]['kind'] == 19) and
               np.all(raw[foliage:foliage+length]['kind'] == 0), 'Unexpected pot or soil')
        pots.append((vessel, foliage, length))
    for i in range(6):
        start = end-6*2112+i*2112
        p = vertices[start:start+2112]
        area = .5*np.linalg.norm(np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0]), axis=1)
        holes = np.flatnonzero(area <= 1.e-9)
        verify(np.array_equal(holes, np.arange(2017, 2112, 2)), 'Only collapsed pole caps may be missing')
        balls.append(np.flatnonzero(area > 1.e-9)+start)
    return pots, balls


def support_profiles(root, balls, pots, visible, road, bases, vessels):
    """World-space meridians for independent contact review. Leaves stay separate."""
    from ast import literal_eval
    gate = (root / 'web/source/web/src/gate.js').read_text()
    rings = literal_eval(re.search(r'const rings=(\[.*?\]);', gate, re.S)[1])
    bodies = []
    def number(n):
        return round(float(n), 6)
    def vec(v):
        return list(map(number, v))
    for ball, item, face in [(True, i, int(a[0])) for i, a in enumerate(balls)]+[
            (False, i, p[0]) for i, p in enumerate(pots)]:
        if ball:
            cx, z, radius = rings[item]
            cz = -z
            # Second face at the pole collapses. Top vertices of the first
            # face are still present in every sector.
            section = [np.array([visible[face+j*96+t*2][0] for t in range(48)]) for j in range(22)]
            section.append(np.array([visible[face+21*96+t*2][2] for t in range(48)]))
            _, _, _, _, x, z, low, top, r, neck = bases[item]
            foot = dict(axis=[x,z], sectors=25, profile=[
                vec(v) for v in [(low, r+.008), (top-.043, r+.008), (top-.029, r+.013),
                                  (top-.015, r), (top, neck)]])
            delta = 0
        else:
            section = [np.array([visible[face+27*t+j*2][0] for t in range(36)]) for j in range(13)]
            section.append(np.array([visible[face+27*t+25][2] for t in range(36)]))
            section.append(np.array([visible[face+27*t+26][0] for t in range(36)]))
            cx, _, cz = np.array([visible[face+27*t+26][2] for t in range(36)]).mean(0)
            delta = vessels[item][3]*.0005
        profile = []
        for layer in section:
            y = layer[:, 1]+delta
            r = np.hypot(layer[:, 0]-cx, layer[:, 2]-cz)
            profile.append(vec([y.mean(), r.mean(), y.min(), y.max(), r.max()]))
        pts = np.concatenate(section)
        pts[:, 1] += delta
        a, b = pts.min(0), pts.max(0)
        pos = np.array([cx, (a[1]+b[1])*.5, cz])
        obj = dict(kind='stone' if ball else 'planter', index=item, rawFace=face,
                   count=2064 if ball else 972, lateralSectors=48 if ball else 36,
                   axisXZ=vec([cx, cz]), groundY=number(road.height(cx, cz)),
                   contactY=number(road.contact(cx, cz)), shiftY=number(delta),
                   bounds=[vec(a),vec(b)], meridian=profile)
        if ball:
            # Interpolate h=0 between the original two equator latitudes.
            pos[1] = np.interp(0, np.linspace(-.916, 1, 23), np.array(profile)[:, 0])
            obj.update(radius=radius, foot=foot)
        else:
            obj.update(soilLayer=14, lipLayer=10,
                       leaves=[pots[item][1], pots[item][2]])
        obj.update(center=vec(pos), enclosingRadius=number(np.linalg.norm(pts-pos, axis=1).max()))
        bodies.append(obj)
    return dict(units='world metres, Three XYZ +Y up, original XZ and absolute fitted Y',
                bounds='visible vessel or clipped stone, excludes leaves and plinth',
                meridian=['meanY', 'meanRadius', 'minY', 'maxY', 'maxRadius'],
                foot='[absolute Y, radius] per row, includes lower extension to the measured road',
                bodies=bodies)


def compile_fits(root, survey, atlas):
    groups, raw, vertices = source(root, survey)
    pots, balls = clusters(root, groups, raw, vertices)
    pieces = [np.r_[a:a+972, b:b+n] for a, b, n in pots]
    hits, visible, frames, road = bind(atlas, raw, vertices, np.concatenate([*pieces, *balls]))
    verify(all(f[-1] == .0005 for f in frames.values()), 'Unexpected fitting quantisation')
    pages = sorted({k[0] for k in frames})
    vessels, bases, stats = [], [], []
    for key, ids in enumerate([*pieces, *balls]):
        ball = key >= len(pots)
        coords = np.array([visible[t] for t in (ids if ball else ids[:972])])
        rim = coords[:96:2, 0] if ball else coords[::27, 0]
        x, y, z = rim.mean(0)
        road_y = np.array([road.height(a, c) for a, _, c in rim])
        gaps = rim[:, 1]-road_y
        verify(.05 < min(gaps) and max(gaps) < .10 and np.ptp(gaps) < .005,
               f'Unexpected support at {x} {z}')
        stats.append([key, round(float(x), 4), round(float(z), 4), round(float(min(gaps))*1000, 2),
                      round(float(max(gaps))*1000, 2), round((road.height(x, z)-road.contact(x, z))*1000, 2)])
        if ball:
            # The Blender order is inner to outer on each side. Reconstruct
            # the measured 25-sided granite section around the web collar.
            item = key-len(pots)
            ordinal = [2, 1, 0, 3, 4, 5][item]
            radius = .116 + .008*math.sin(15*ordinal)
            collar = max(np.hypot(rim[:, 0]-x, rim[:, 2]-z))
            verify(collar < radius+.003, 'Web opening exceeds the stone throat')
            anchor = {hits[t][:2] for t in ids}
            verify(len(anchor) == 1, 'Cannot separate a foot from its stone')
            page, chunk = anchor.pop()
            # One quantisation unit below the lowest rim support. The lower
            # stem joins the bevel to the pavement, the cap enters the ball.
            low = min(road.height(x+(radius+.008)*math.cos(a), z+(radius+.008)*math.sin(a))
                      for a in np.arange(25)*math.tau/25)
            bases.append([pages.index(page), chunk, int(ids[0]), hits[ids[0]][2],
                          *[round(float(t), 6) for t in (x, z, low-.0005, max(rim[:, 1])+.003,
                                                        radius, max(radius-.006, collar+.0015))]])
        else:
            first, shoots, n = pots[key]
            plants = np.array([visible[t] for t in ids[972:]]).reshape(-1, 3)
            verify(max(np.hypot(plants[:, 0]-x, plants[:, 2]-z)) < .66 and min(plants[:, 1]) > y+.25,
                   f'Disconnected shoot in {first}')
            runs = []
            for page, chunk, i in sorted(hits[t] for t in ids):
                p = pages.index(page)
                if runs and runs[-1][:2] == [p, chunk] and sum(runs[-1][2:]) == i:
                    runs[-1][3] += 1
                else:
                    runs.append([p, chunk, i, 1])
            delta = -math.ceil(max(gaps)/.0005)
            vessels.append([first, shoots, n, delta, *sum(runs, [])])
    index = dict(geometry=atlas['geometry']['sha256'], pages=pages, supports=sorted(road.pages),
                 frames=[[pages.index(p), c, *r] for (p, c), r in sorted(frames.items())],
                 vessels=vessels, bases=bases)
    report = dict(revision=REV, files=FILES, fine=FINE, groups=sha(pack(groups).encode()),
                  geometry=index['geometry'], contact=atlas['contact']['sha256'],
                  sha256=sha(pack(index).encode()), uniqueFaces=len(hits), rimGapMM=stats)
    report['profiles'] = support_profiles(root, balls, pots, visible, road, bases, vessels)
    return index, report


def publish(args, path, index, report):
    if args.write:
        path.write_text(pack(index)+'\n')
    else:
        verify(read(path) == index, 'Stale projection: inspect inputs before rerunning --write')
    if args.report:
        args.report.write_text(json.dumps(report, indent=2, ensure_ascii=False)+'\n')
    print(path, report['sha256'], report['uniqueFaces'], 'unique matches')


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True, help='Read-only upstream checkout')
    parser.add_argument('--survey', type=Path, default=Path('local/survey'))
    parser.add_argument('--write', action='store_true', help='Replace the generated display index only')
    parser.add_argument('--report', type=Path)
    return parser.parse_args()


if __name__ == '__main__':
    args = arguments()
    index, report = compile_fits(args.source, args.survey, read(Path('content/campus/atlas.json')))
    publish(args, OUTPUT, index, report)
