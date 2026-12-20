# SPDX-License-Identifier: MIT
"""Recover parked fleet identities across the upstream rewrite and signed WSP.

Run as python -m scripts.inspection.stock. This is a read-only audit of the
pinned export, not a geometric proximity search or a map recompilation.
"""
import argparse
from collections import Counter, defaultdict
from pathlib import Path
import hashlib
import json
import math
import subprocess

import numpy as np

from ..campus import common
from .parts.basis import paint
from .shells import VERTEX, read, signed_scene, scene_frames, unpack

TAG = 'urban_near'
ORIGIN = 'web/source/web/src/parking.json'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def runs(values):
    a = np.sort(np.asarray(values, dtype='i4'))
    require(len(a) and np.all(np.diff(a) > 0), 'Empty or overlapping span')
    return [(int(group[0]), len(group)) for group in np.split(a, np.flatnonzero(np.diff(a) != 1) + 1)]


def owners(records, count):
    """Input spans address the *unassembled* web stream, in triangles."""
    owner = np.full(count, -1, 'i4')
    for key, row in records.items():
        require(key.isdigit() and key == '%03d' % int(key) and row['kind'] in ('blue', 'yellow'), key)
        for at, n in row['triangles']:
            require(n > 0 and at >= 0 and at+n <= count and (owner[at:at+n] == -1).all(),
                    'Bad upstream face interval on ' + key)
            owner[at:at+n] = int(key)
    return owner


def raw(survey,tag=TAG):
    return np.memmap(survey / (tag + '.raw'), dtype=VERTEX, mode='r').reshape(-1, 3)


def track(survey, records):
    # Grade and pavement edits add cells and delete faces in *other*
    # buckets. A global prefix from parking.json becomes wrong after the
    # first cut. Recover by source cell and within-cell ordinal, proving
    # that horizontal coordinates, face order and material still agree.
    start = survey / 'unassembled'
    groups = read(start / 'groups.json')[TAG]
    final = read(survey / 'groups.json')[TAG]
    a, b = raw(start), raw(survey)
    original = owners(records, len(a))
    current = np.full(len(b), -1, 'i4')
    first = second = 0
    require(len(final) >= len(groups), 'Missing source cells')
    for i, (old, new) in enumerate(zip(groups, final)):
        n, m = old[0] // 3, new[0] // 3
        block = original[first:first+n]
        if (block >= 0).any():
            require(n == m and old[1] == new[1] == 0 and old[2:4] == new[2:4] and old[5:7] == new[5:7],
                    'Vehicle cell geometry changed: %d' % i)
            u, v = a[first:first+n][block >= 0], b[second:second+m][block >= 0]
            require(np.array_equal(u['xyz'][..., :2], v['xyz'][..., :2]) and
                    np.array_equal(u['rgb'], v['rgb']) and np.array_equal(u['kind'], v['kind']),
                    'Vehicle face order or material changed: %d' % i)
            current[second:second+m] = block
        first += n
        second += m
    require(first == len(a) and (original >= 0).sum() == (current >= 0).sum(), 'Bad source stream length')
    return current, original


def local(p, row):
    x, y, heading = row['pose']
    a = -math.radians(heading)
    dx, dz = p[..., 0]-x, p[..., 2]+y
    return np.stack([math.cos(a)*dx-math.sin(a)*dz, p[..., 1], math.sin(a)*dx+math.cos(a)*dz], axis=-1)


def decode(survey, records):
    current, original = track(survey, records)
    common.SURVEY = survey
    p = np.concatenate([v for v, *_ in common.get_meshes(TAG)])
    require(len(p) == len(current), 'Unexpected seasonal geometry in parking')
    index = np.flatnonzero(current >= 0)
    owner = current[index]
    # An old global index can still land on a plausible nearby rack.
    # Count only outliers, not every incorrect triangle.
    wrong = 0
    for code in np.unique(owner):
        old = np.flatnonzero(original == code)
        before = local(p[old], records['%03d' % code])
        wrong += int(np.any((abs(before[..., 0]) > .51) | (abs(before[..., 2]) > .99), axis=1).sum())
    p = p[index]
    data = raw(survey)[index]
    rgb, kind = data['rgb'][:, 0], data['kind'][:, 0]
    require((kind == 0).all() and (data['rgb'] == rgb[:, None]).all(), 'Unexpected stock material')
    # Reuse precisely the input and Float32 transforms of campus/mesh.py.
    x, y, z = p.mean(1).T
    crop = common.replaced(x, z)
    cross = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
    area = .5*np.sqrt((cross*cross).sum(1))
    keep = (area > 1.e-9) & ~crop
    require((abs(x) < 1600).all() and (z > -1152).all() and (z < 832).all(), 'Outside campus atlas')
    common.adjust(p)
    return p, rgb, owner, keep, crop, dict(raw=len(p), removed=int(crop.sum()),
        degenerate=int((~keep & ~crop).sum()), retained=int(keep.sum()), naiveOutliers=wrong)


def match_chunk(q, rgb, kind, request, ink, owner, channel=0):
    """Consume a colour + ordered-face key only at exact multiplicity.

    Repeated identical paint in the same vehicle is harmless when the whole
    count agrees. Never let one source strip another owner's coincident face.
    """
    keys = paint(q, rgb[:, 0], kind)
    order = np.argsort(keys, kind='stable')
    req = paint(request, ink, channel)
    lo = np.searchsorted(keys[order], req)
    hi = np.searchsorted(keys[order], req, side='right')
    src = np.flatnonzero(hi > lo)
    duplicates = src[hi[src]-lo[src] > 1]
    for first in np.unique(lo[duplicates]):
        same = src[lo[src] == first]
        require(len(same) == hi[same[0]] - first and len(np.unique(owner[same])) == 1, 'Ambiguous WSP assignment')
        lo[same] += np.arange(len(same))
    dest = order[lo[src]]
    require(len(np.unique(dest)) == len(dest), 'Two sources share one WSP triangle')
    return src, dest


def signed(p, colors, owner, atlas, channels=None):
    blob = signed_scene(Path('public/campus'), atlas['geometry'])
    rows = unpack(blob)[0]['pages']
    pages = {'/'.join(map(str, r[:3])): r[11] for r in rows}
    centre = p.mean(1)
    east = np.argsort(centre[:, 0])
    xs = centre[east, 0]
    matches = np.zeros(len(owner), 'u1')
    spans = defaultdict(list)
    levels = Counter()
    for key, q, origin, step, rgb, kind in scene_frames(blob):
        lo = origin + q.min((0, 1))*step - .006
        hi = origin + q.max((0, 1))*step + .006
        active = east[np.searchsorted(xs, lo[0]):np.searchsorted(xs, hi[0], side='right')]
        if not len(active):
            continue
        active = active[((centre[active] >= lo) & (centre[active] <= hi)).all(1)]
        if not len(active):
            continue
        request = np.rint((p[active] - origin.astype('f4')) / np.float32(step[0]))
        fit = np.max(np.abs(request), axis=(1, 2)) <= 32767
        active = active[fit]
        channel = 0 if channels is None else channels[active]
        source, target = match_chunk(q, rgb, kind, request[fit], colors[active], owner[active], channel)
        src = active[source]
        if not len(src):
            continue
        matches[src] += 1
        address, chunk = key.rsplit('/', 1)
        stamp = pages[address]
        levels[int(key[0])] += len(src)
        for code in np.unique(owner[src]):
            for index, n in runs(target[owner[src] == code]):
                spans[int(code)].append([stamp, int(chunk), index, n])
    if not (matches == 1).all():
        bad = matches != 1
        raise ValueError(('WSP must match uniquely', Counter(matches.tolist()), Counter(owner[bad].tolist())))
    return spans, dict(levels)

def obstacles(survey, assigned, tag=TAG):
    """Re-run only the vertical edge encoding in upstream contact.js.

    Compare all 13 Float32 fields to the capture before projecting to the
    signed centimetre grid. A nearby wall with the same paint cannot match.
    """
    index = read(survey / 'kinds.json').index(tag)
    measured = np.fromfile(survey / 'obstacles.f32', '<f4').reshape(-1, 13)
    measured = measured[measured[:, 8] == index]
    lookup = defaultdict(list)
    for i, row in enumerate(measured):
        lookup[row.tobytes()].append(i)
    all_faces = raw(survey,tag)
    offset, hits, candidates = 0, {}, 0
    for n, _, x, y, z, sx, sy, sz, *_ in read(survey / 'groups.json')[tag]:
        ids = np.arange(offset, offset+n//3)
        offset += n//3
        ids = ids[(assigned[ids] >= 0) & (abs(all_faces['normal'][ids, 0, 2]) <= 26)]
        v = all_faces['xyz'][ids]*[sx, sy, sz]+[x, y, z]
        for i, tri in zip(ids, v):
            lo, hi = tri[:, 2].min(), tri[:, 2].max()
            if hi-lo < .39:
                continue
            candidates += 1
            (a,b,c), (d,e,f), (g,h,j) = tri
            r,s,t = (a-d)**2+(b-e)**2, (a-g)**2+(b-h)**2, (d-g)**2+(e-h)**2
            length = max(r,s,t)
            near = s <= t if length == r else r <= t if length == s else r <= s
            if length != r:
                # Choose the longest projected edge as in contact.js.
                (a,b,c),(d,e,f),(_,_,j) = tri[[0,2,1] if length == s else [1,2,0]]
            dx,dy = d-a,e-b
            z0,z1,z2,z3 = (min(c,j),max(c,j),f,f) if near else (c,c,min(f,j),max(f,j))
            row = np.array([a,b,dx,dy,lo,hi,.012,1/(dx*dx+dy*dy or 1),index,z0,z1,z2-z0,z3-z1], '<f4')
            for key in lookup.get(row.tobytes(), ()):
                require(key not in hits or hits[key] == assigned[i], 'Ambiguous contact ownership')
                hits[key] = int(assigned[i])
    return measured, hits, candidates


def collision(survey, records, atlas):
    return contact_rows(survey,track(survey, records)[0],atlas,TAG)


def contact_rows(survey, assigned, atlas, tag, previously_removed=()):
    from gzip import decompress
    measured, hits, candidates = obstacles(survey,assigned,tag)
    # A second independent fleet can share a tile with an earlier one.
    # Apply confirmed source exclusions *before* assigning page ordinals.
    excluded = set(previously_removed)
    require(len(excluded)==len(previously_removed) and not excluded.intersection(hits)
            and all(0 <= i < len(measured) for i in excluded), 'Invalid earlier exclusions')
    x,y,dx,dy,_,_,_,_,_,a,b,c,d = measured.T
    bottom = np.stack([x,y,a],1)
    high = np.where(((b-a)>.0001)[:,None],np.stack([x,y,b],1),np.stack([x+dx,y+dy,b+d],1))
    end = np.stack([x+dx,y+dy,a+c],1)
    p = common.adjust(common.orient(np.stack([bottom,high,end],1)))
    keep = ~common.replaced(x+dx*.5,-y-dy*.5)
    if excluded:
        keep[list(excluded)] = False
    blob = (Path('public') / atlas['contact']['path']).read_bytes()
    require(digest(blob) == atlas['contact']['sha256'], 'Damaged contact stream')
    header, data = unpack(decompress(blob))
    cursor = len(data) - 18*sum(row[3] for row in header['pages'])
    tile = header['tile']
    cells = np.floor(p.mean(axis=1)[:,[0,2]] / tile).astype('i4')
    result = defaultdict(list)
    hashes = {}
    by_key = defaultdict(list)
    for idx, key in hits.items():
        by_key[key].append(idx)
    streams = {}
    for x,z,kind,n,*_ in header['pages']:
        start, cursor = cursor, cursor+18*n
        if kind == 'wall-'+tag:
            streams[x,z] = bytes(data[start:cursor])
    # A later run can target a tree where the stock contact patch has
    # already shipped. Reconstruct and verify the original and the filtered
    # page, never infer identity from the new ordinals after removal.
    source_cells = defaultdict(list)
    for idx in np.flatnonzero(keep):
        source_cells[tuple(map(int,cells[idx]))].append(idx)
    tested = 0
    for (x,z), indices in sorted(source_cells.items()):
        local = np.array(indices)
        values = np.rint((p[local]-[x*tile,0,z*tile])*100)
        normal = np.cross(values[:,1]-values[:,0],values[:,2]-values[:,0])
        sel = (normal*normal).sum(1)>.001
        local, values = local[sel], values[sel].astype('<i2')
        if not len(local):
            continue
        raw = values.view('u1').reshape(-1,18).T
        original = raw.tobytes()
        cleaned = raw[:,[i not in hits for i in local]].tobytes()
        require(streams.pop((x,z),b'') in (original,cleaned), 'Contact page changed: %d/%d' % (x,z))
        tested += len(local)
        for face, source in enumerate(local):
            if source in hits:
                result[hits[source]].append([x,z,face])
                hashes[f'{x}/{z}'] = digest(original)
    require(not streams, 'Unmatched contact page in '+tag)
    return result,by_key,dict(inputs=candidates, projected=len(hits), tested=tested, units=len(result),
                       faces=sum(map(len,result.values())), pageSha256=hashes, obstaclesSha256=digest(measured.tobytes()))


def catalog(records, spans, contacts, obstacles, p, owner, keep, crop):
    units, omitted = [], []
    for key, rec in sorted(records.items()):
        k = int(key)
        selected = owner == k
        require(selected.any(), 'Empty stock geometry: '+key)
        if crop[selected].all():
            require(k not in spans and k not in contacts, 'Uncleared replacement: '+key)
            omitted.append(dict(key=key, reason='replaced', faces=int(selected.sum())))
            continue
        require(not crop[selected].any(), 'Partially replaced: '+key)
        q = local(p[selected], rec)
        vmin = q.min((0, 1))
        vmax = q.max((0, 1))
        width, height, length = (round(float(x), 5) for x in vmax-vmin)
        require(max(abs(vmin[0]), abs(vmax[0])) <= .51 and max(abs(vmin[2]), abs(vmax[2])) <= .99,
                'Unexpected original model space: '+key)
        x, y, heading = rec['pose']
        # The baked rack has already been laid over the old sloped terrain.
        # Estimate that pitch from the two tyre soles, not a handlebar or
        # the sunken prop stand. Preserve it for the display correction.
        flat = q.reshape(-1, 3)
        wheels = []
        for direction in (-1, 1):
            band = flat[flat[:,2]*direction > .35]
            low = band[:,1].min()
            wheels.append((band[band[:,1] < low+.004,2].mean(),low))
        (front, yf), (rear, yr) = wheels
        source_pitch = math.atan2(yf-yr,rear-front)
        axis = yr + rear*math.tan(source_pitch)
        expected = int(keep[selected].sum())
        require(expected > 0 and expected == sum(n for *_, n in spans[k]), 'Missing WSP stock: '+key)
        units.append(dict(id='fleet.stock.'+key, key=key, asset=rec['kind'], name=rec['label'],
                          p=[x, round(float(vmin[1]), 5), -y], yaw=round(-math.radians(heading), 9),
                          bakedPitch=round(source_pitch,8),bakedAxis=round(float(axis),6),
                          width=width,height=height,length=length,sourceFaces=int(selected.sum()),
                          faces=expected,spans=spans[k],contacts=contacts.get(k, []),
                          obstacles=obstacles.get(k, [])))
    return units, omitted


def build(upstream, survey):
    atlas = read(Path('content/campus/atlas.json'))
    rev = atlas['source']
    body = subprocess.check_output(['git','-C',str(upstream),'show',rev+':'+ORIGIN])
    records = json.loads(body)
    p, rgb, owner, keep, crop, report = decode(survey, records)
    spans, levels = signed(p[keep], rgb[keep], owner[keep], atlas)
    contacts, obstacles, checks = collision(survey, records, atlas)
    units, omitted = catalog(records, spans, contacts, obstacles, p, owner, keep, crop)
    report.update(levels=levels, contacts=checks, units=len(units), upstreamUnits=len(records),
                  spans=sum(len(unit['spans']) for unit in units), omitted=omitted)
    return dict(schema=1,revision=rev,source=ORIGIN,parkingSha256=digest(body),
                geometry=atlas['geometry']['sha256'],contact=atlas['contact']['sha256'],
                rawSha256=digest((survey / TAG).with_suffix('.raw').read_bytes()),
                summary=report,units=units)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ('upstream', 'survey', 'output'):
        parser.add_argument('--'+field, type=Path, required=True)
    args = parser.parse_args()
    built = build(args.upstream, args.survey)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    with args.output.open('xb') as f:
        # Keep one diffable row per unit rather than expanding all spans.
        rows = built.pop('units')
        f.write(common.compact(built)[:-1]+b',"units":[\n')
        f.write(b',\n'.join(common.compact(r) for r in rows)+b'\n]}\n')
    print(json.dumps({k:v for k,v in built['summary'].items() if k != 'contacts'}))
