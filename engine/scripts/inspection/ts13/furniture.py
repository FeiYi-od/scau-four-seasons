#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild TS13 contacts from the signed R79 furniture poses into a new directory.

Run after the unmodified TS13 Blender export, parts.py and pack.py. No source
mesh is edited. Object IDs, world transforms and seat anchors are inherited.
"""
import argparse
import gzip
import hashlib
import io
import json
import math
from pathlib import Path

import numpy as np

MODEL = 'b30335f303c47ae3f3717d5c2697a7812a7e40128635ce59667038b3c8e3c032'
SOURCE = '916c3a2da78f4c6073bb8ee2f04dee3fc93773c993baf2fdd744a555fd6c9fd5'
REVISION = '5aaecd112ef3d753dd4d32399678cfb34f0198be'
RECIPES = {
    'shop_cafe.py': '8f0a1d55029e25046399989536d8b4b175d2c74204f25df157a399122638b4ab',
    'shop_service.py': 'e25e5cdd3ec47d35ad43e601a9cdc0f389b7b93269f4dbe4008d56893cc7c561',
    'shop_space.py': '42a25ef45e19bd6e480590dcb472465df63c2c89911366a92312c3a74550c924',
}
PACK = Path('content/packs/ts13.json')
SHOP = Path('content/authoring/shop')
PAGE = SHOP / 'ts-shop-13.json.gz'
INDEX = SHOP / 'index.json'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(data):
    return json.dumps(data, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def exact(condition, reason):
    if not condition:
        raise ValueError(reason)


def numbers(values):
    return [round(float(v), 7) for v in values]


class Frame:
    """Y-up object-local frame, in metres. Never infer placement from a chair."""
    def __init__(self, key, origin, yaw):
        self.key, self.origin, self.yaw = key, np.array(origin), yaw
        c, s = math.cos(yaw), math.sin(yaw)
        self.axes = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])

    def place(self, offset):
        return self.origin + self.axes @ offset

    def box(self, suffix, name, offset, size, material='metal', turn=0):
        return dict(id=self.key + suffix, name=name, p=numbers(self.place(offset)), yaw=round(self.yaw + turn, 7),
                    body=dict(mode='fixed', shape='box', size=numbers(size), surface=material))

    def beam(self, suffix, name, start, end, width, depth):
        """Oriented, splayed beam. Align the box's Y axis with its centreline."""
        a, b = self.place(start), self.place(end)
        length = np.linalg.norm(b - a)
        y = (b - a) / length
        z = np.cross(self.axes[:, 0], y)
        z /= np.linalg.norm(z)
        x = np.cross(y, z)
        # Invert R_x R_y R_z, the exact rotation order of kernel/math.euler.
        angles = [math.atan2(-z[1], z[2]), math.asin(z[0]), math.atan2(-y[0], x[0])]
        return dict(id=self.key + suffix, name=name, p=numbers((a + b) / 2),
                    body=dict(mode='fixed', shape='box', size=numbers([width, length, depth]),
                              surface='metal', rotation=numbers(angles)))


def table(f, name):
    # shop_cafe.py::table. Two touching laminates, then four separate beams.
    yield f.box('', name, (0, .7345, 0), (1.318, .047, .764))
    for i, x in enumerate((-1, 1)):
        for j, z in enumerate((-1, 1)):
            # The lower span includes the black foot. Split at the taper
            # change rather than blocking the full reach of a splayed leg.
            leg = '.leg' + str(2 * i + j)
            knee = (x * .555, .512, z * .295)
            yield f.beam(leg, '外摆桌 · 斜钢脚', (x * .618, .006, z * .361), knee, .040, .048)
            yield f.beam(leg + '.top', '外摆桌 · 脚肩', knee, (x * .531, .719, z * .264), .052, .070)
        yield f.box('.end' + str(i), '外摆桌 · 短梁', (x * .531, .681, 0), (.027, .05, .551))
        yield f.box('.rail' + str(i), '外摆桌 · 长梁', (0, .677, x * .27), (1.055, .047, .022))
    # The exported panes are planar. Their original 1.7 mm rim sets the thickness.
    yield f.box('.screenX', '外摆桌 · 横挡片', (0, 1.0635, 0), (1.238, .561, .0034), 'glass')
    yield f.box('.screenZ', '外摆桌 · 纵挡片', (0, 1.0635, 0), (.0034, .561, .688), 'glass')


def umbrella(f, side):
    # shop_cafe.py::umbrellas. The southern canopy is raised 115 mm above
    # the hinge. Only rigid parts carry contacts, never the fabric as a slab.
    lift = .115 if side > 0 else 0
    yield f.box('', '外摆伞 · 底盘', (0, .034, 0), (.541, .068, .526))
    yield f.box('.plate', '外摆伞 · 上座', (0, .074, 0), (.333, .026, .29))
    yield f.box('.mast', '外摆伞 · 立柱', (0, 1.393 + lift/2, 0), (.086, 2.659 + lift, .097))
    yield f.box('.crank', '外摆伞 · 调节座', (.055, 1.153, 0), (.058, .167, .098))
    yield f.beam('.axis', '外摆伞 · 曲柄', (.113, 1.166, 0), (.113, 1.032, .089), .018, .018)
    yield f.box('.grip', '外摆伞 · 摇柄', (.154, 1.032, .089), (.094, .026, .026))
    arm = 1.985 + lift * (.253 / .27)
    yield f.beam('.arm', '外摆伞 · 悬臂', (0, arm, 0), (-side * .388, 2.433 + lift, 2.393), .062, .062)
    yield f.beam('.tie', '外摆伞 · 张紧杆', (0, 2.716 + lift, 0), (-side * .385, 2.542 + lift, 2.334), .032, .032)


def stool(f, item):
    # shop_service.py::stool. SeatIndex drops exactly slot.height in gravity.
    # Keep the seat datum, yaw, foot reference and slot ID when opening the frame.
    slot, = item['seat']['slots']
    exact((slot['height'], slot['depth'], slot['yaw']) == (.739, .351, 0), f.key)
    slot['at'] = [0, .0235, 0]
    item['p'] = numbers(f.place((0, .7155, 0)))
    item['body']['size'] = [.384, .047, .348]
    yield item
    for i, a in enumerate((-1, 1)):
        for j, b in enumerate((-1, 1)):
            yield f.beam('.leg' + str(2 * i + j), '高脚座 · 斜钢脚', (.189*a, .002, .17*b),
                         (.189*a*.731, .706, .17*b*.739), .025, .025)
        yield f.box('.front' if a < 0 else '.rear', '高脚座 · 脚踏横杆', (0, .241, a*.158), (.338, .020, .020))
        yield f.box('.side' + str(i), '高脚座 · 侧踏横杆', (a*.161, .236, 0), (.0202, .0202, .322))
        yield f.beam('.post' + str(i), '高脚座 · 靠背支杆', (a*.125, .689, .121), (a*.137, .962, .152), .0202, .0202)

    def outline(t):
        return -.181 * math.cos(t), .1185 + .062 * math.sin(t)**.918

    for i in range(3):
        u, v = outline(math.pi*i/3)
        a, b = outline(math.pi*(i+1)/3)
        yield f.box('.back' + str(i), '高脚座 · 弧面靠背', ((u+a)*.5, .9525, (v+b)*.5+.005),
                    (math.hypot(u-a, v-b), .161, .022), turn=math.atan2(v-b, a-u))


def counter(f, side):
    # shop_space.py::storefront. Blender's +Y on the shop floor is local -Z.
    lo, hi = [(-10.387, -4.697), (4.541, 10.387)][side]
    w = (hi - lo) / 4
    for j in range(4):
        bay = '.bay' + str(4 * side + j)
        x = lo + (j + .5) * w
        yield f.box(bay, '窗边吧台 · 桌面', (x, 1.024, -4.951), (w-.003, .048, .453), 'wood')
        yield f.box(bay + '.lip', '窗边吧台 · 木口', (x, 1.025, -4.716), (w-.006, .031, .021), 'wood')
        for i, sign in enumerate((-1, 1)):
            u = x + sign * .42
            post = bay + '.post' + str(i)
            yield dict(id=f.key + post, name='窗边吧台 · 钢管与脚盘', p=numbers(f.place((u, .491, -4.915))),
                       body=dict(mode='fixed', surface='metal', shape='lathe', sides=14,
                                 profile=[[-.512, .081], [-.500, .081], [-.493, .052], [-.460, .032],
                                          [-.460, .028], [.512, .028]]))
            yield f.beam(post + '.brace', '窗边吧台 · 斜撑', (u, .817, -4.915), (u, 1, -4.781), .018, .019)


def counter_shields(f):
    # shop_service.py::bar. The outer rim radius is 2.3 mm.
    yield f.box('', '窗边吧台 · 隔片', (0, .3375, 0), (.0046, .675, .384), 'glass')


def replace(pack, rows, pivot):
    parts = {o['host']: o for o in rows if 'host' in o}
    fixtures = {key for key in parts if key.startswith('ts13.table')}
    exact(fixtures == {'ts13.table' + str(i) for i in range(1, 9)}, 'changed table set')
    entities, changes = [], []
    stools = {key for key in parts if key.startswith('ts13.stool')}
    exact(stools == {'ts13.stool' + str(i) for i in range(1, 12)}, 'changed stool set')
    fixtures.update(stools)
    windows = [o for o in rows if '木饰面与吧台支撑' in o['name']]
    screens = [o for o in rows if '吧台透明隔片和卡脚' in o['name']]
    exact(len(windows) == 2 and len(screens) == 14, 'changed counter geometry')
    shades = [o for o in rows if o['role'] == 'umbrella']
    exact(len(shades) == 2, 'changed umbrellas')
    for i, row in enumerate(shades):
        parts['ts13.zone' + str(40 + i)] = row
    fixtures.update(['ts13.zone40', 'ts13.zone41'])

    def append(source, contacts, shared=()):
        contacts = list(contacts)
        keys = [c['id'] for c in contacts] + list(shared)
        exact(not source.get('contacts') or source['contacts'] == keys, 'unexpected prior contacts')
        source['contacts'] = keys
        entities.extend(contacts)
        changes.append(dict(source=source['id'], draw=source['draw'], contacts=keys))

    # Permit a round-trip from the previous generation, but do not remove
    # unknown children or replace unrelated entities that happen to be near.
    previous = {key for host in fixtures
                for key in parts[host].get('contacts', []) if key != host}
    previous.update(key for row in windows + screens for key in row.get('contacts', []) if key.startswith('ts13.bar.'))
    seen = set()
    for item in pack['entities']:
        key = item['id']
        if key in previous:
            continue
        if key not in fixtures:
            entities.append(item)
            continue
        source = parts[key]
        origin = source['pivot']
        if source['role'] == 'umbrella':
            side = -1 if key == 'ts13.zone40' else 1
            f = Frame(key, [item['p'][0], origin[1], item['p'][2]], item['yaw'])
            exact(math.dist(f.place((-side * .388, 0, 2.393)), origin) < .0001, 'moved ' + key)
            append(source, umbrella(f, side))
            seen.add(key)
            continue
        if key in stools:
            exact(item['name'] == source['name'] and source['role'] == 'seat' and
                  math.dist(item['p'][::2], origin[::2]) < .0001, key)
            append(source, stool(Frame(key, origin, item['yaw']), item))
            seen.add(key)
            continue
        exact(item['name'] == source['name'] and source['role'] == 'table' and
              [d.get('faces') for d in source['draw']] == [1094, 110], key)
        exact(math.dist(item['p'][::2], origin[::2]) < .0001, 'moved ' + key)
        f = Frame(key, origin, item['yaw'])
        append(source, table(f, item['name']))
        seen.add(key)
    bar = Frame('ts13.bar', pivot, math.atan2(-21.164, .082))
    for i, row in enumerate(windows):
        exact(math.dist(pivot, row['pivot']) < .0001, row['id'])
        # Existing panes stay in place. Their Blender owner also supplied
        # the counter, so include both in the source object's contact list.
        append(row, counter(bar, i), ['ts13.front' + str(i)])
    for i, row in enumerate(screens):
        expected = bar.place(((-1 if i < 7 else 1)*(5.142 + .747*(i%7)), 1.048, -4.933))
        exact(math.dist(expected, row['pivot']) < .0001, row['id'])
        append(row, counter_shields(Frame('ts13.bar.screen' + str(i), row['pivot'], bar.yaw)))
    ids = {e['id'] for e in entities}
    exact(seen == fixtures and len(ids) == len(entities) and
          all(k in ids for o in changes for k in o['contacts']), 'missing or duplicate contact')
    pack['entities'] = entities
    return changes


def stage(root, target, upstream=None):
    if upstream:
        for file, sha in RECIPES.items():
            exact(digest((upstream / 'src/districts/taishan' / file).read_bytes()) == sha, 'review ' + file)
    pack = json.loads((root / PACK).read_bytes())
    index = json.loads((root / INDEX).read_bytes())
    info, = index['sites']
    raw = (root / PAGE).read_bytes()
    exact(info['digest'] == digest(raw) and info['bytes'] == len(raw), 'stale part page')
    page = json.loads(gzip.decompress(raw))
    exact(page['id'] == info['id'] == 'ts-shop-13' and info['sha256'] == SOURCE and
          info['revision'] == REVISION, 'stale TS13 geometry')
    model = (root / 'public/models/ts13.glb.gz').read_bytes()
    exact(pack['models']['ts13'] == 'models/ts13.glb.gz' and
          digest(model) == MODEL == info['glbSHA256'] == page['glbSHA256'], 'review TS13 model')
    changes = replace(pack, page['objects'], info['pivot'])
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode='wb', mtime=0, compresslevel=9) as out:
        out.write(encode(page))
    packed = buf.getvalue()
    info.update(bytes=len(packed), digest=digest(packed))
    proof = dict(schema=1, revision=REVISION, source=SOURCE, model=MODEL, recipes=RECIPES, groups=changes)
    target.mkdir(parents=True)
    (target / PACK.parent).mkdir(parents=True)
    (target / SHOP).mkdir(parents=True)
    for path, data in [(PACK, encode(pack) + b'\n'), (PAGE, packed), (INDEX, encode(index) + b'\n'),
                       ('proof.json', encode(proof) + b'\n')]:
        (target / path).write_bytes(data)
    print(len(changes), 'source groups,', sum(len(c['contacts']) for c in changes), 'contacts')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target', type=Path)
    parser.add_argument('--root', type=Path, default=Path('.'))
    parser.add_argument('--upstream', type=Path)
    args = parser.parse_args()
    stage(args.root, args.target, args.upstream)
