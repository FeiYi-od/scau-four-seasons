# SPDX-License-Identifier: MIT
"""YS-006. Keep the dorm rigid; join the forecourt and bike sheds to the signed terrain."""
from hashlib import sha256
import importlib.util
import json
import re

import numpy as np
from scipy.spatial.transform import Rotation

from common import sample
from mesh import Exterior, linear, triangles
from detail import leaves, trim, SOURCE as DETAIL

MODULE = 'src/districts/yanshan/dorm8.py'
SOURCE = 'a5681deb123d5267f566cb512597240ecc1210ff25d27509118d147a406f0148'
LETTERS = 'd9a9ff0c280e1ce1aa36e00b3f0dbcf42af588905d274c5d0e582c9811b34662'
BASE = 6.66
AXES = [[1, 0, 0], [0, 0, -1], [0, 1, 0]]
# The slope between the raised residential pad and the north street is
# considerably steeper at the east end. Give the detached steel shelters
# their own profile. No upper floors or signs inherit this adjustment.
BAYS = [-109.76, -104., -98., -90., -86., -80., -74., -68., -62., -55.86]
FACES = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
         (2, 3, 7, 6), (3, 0, 4, 7)]


def module(path):
    spec = importlib.util.spec_from_file_location('exterior_' + path.stem, path)
    obj = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj


def panel(x0, x1, y0, y1, lo, hi):
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return triangles([(x, y, z(x, y)) for z in [lo, hi] for x, y in corners], FACES)


def split(points):
    """Subdivide a long rectangular beam or pavement on the existing bay lines."""
    p = np.asarray(points, float)
    if len(p) != 8:
        raise ValueError('Expected a single rectangular part')
    a, b = p[:, 0].min(), p[:, 0].max()
    cuts = [a] + [x for x in BAYS if a+.005 < x < b-.005] + [b]
    out = []
    for x0, x1 in zip(cuts, cuts[1:]):
        block = p.copy()
        block[:, 0] = np.where(p[:, 0] < (a+b)/2, x0, x1)
        out.append(triangles(block, FACES))
    return np.concatenate(out)


class Courtyard:
    def __init__(self, survey):
        self.grid = survey.grid
        self.front = sample(BAYS, -617.15, self.grid) + .10
        self.back = sample(BAYS, -622.35, self.grid) + .083
        # Maintain positive clearance over the old return landing.
        self.front[3:6] += .145

    def grade(self, x, y):
        t = np.clip((y-617.15)/5.2, 0, 1)
        return ((1-t)*np.interp(x, BAYS, self.front) + t*np.interp(x, BAYS, self.back)) - BASE

    def bike(self, t, center):
        # A bike is an independent rigid part. Align the entire assembly
        # to the slab normal at its axle pair, never warp the wheels.
        x, y = center
        h = self.grade(x, y)
        a = (self.grade(x+.2, y)-self.grade(x-.2, y))/.4
        b = (self.grade(x, y+.2)-self.grade(x, y-.2))/.4
        axis = np.array([b, -a, 0])
        tilt = Rotation.from_rotvec(axis*np.arctan(np.linalg.norm(axis))/np.linalg.norm(axis))
        return (t-[x, y, 0]) @ tilt.as_matrix().T + [x, y, h+.005]

    def fit(self, name, part, bikes):
        p = np.array(part['verts'])
        t = triangles(p, part['faces'])
        if '首层地坪' in name or '散水' in name or name == '西北小院铺地':
            # Only the buried skirt descends into the rear bank. The
            # original 1.30 m pad otherwise ends in daylight at the east.
            t[:, :, 2] = np.where(t[:, :, 2] < -.1, -3., t[:, :, 2])
        if name.startswith('小院餐椅'):
            t[:, :, 0] += np.sign(t[:, :, 0]+115.6)*.15
        if name == '东北绿篱':
            # Each clump is a separate eight-sided, sixteen-vertex solid.
            for c in p.reshape(-1, 16, 3):
                x, y = c[:, :2].mean(0)
                c[:, 2] += sample(x, -y, self.grid)-BASE
            t = triangles(p, part['faces'])
        elif name.startswith(('内排电动车', '外排电动车')):
            tag = re.match(r'.排电动车\d+', name).group()
            t = self.bike(t, bikes[tag])
        elif name.startswith(('北内', '北外', '北车棚铺装', '北车棚黄线')):
            if name in ('北车棚铺装', '北车棚黄线内', '北车棚黄线外', '北内棚顶', '北外棚顶'):
                t = split(p)
            elif name in ('北内棚檩', '北外棚檩'):
                t = np.concatenate([split(section) for section in p.reshape(-1, 8, 3)])
            if name.startswith('北外棚'):
                # Keep the two existing north-side lamp posts, whose nearest
                # edges are at 621.80 m, outside the outer eave and purlins.
                t[:, :, 1] -= np.clip((t[:, :, 1]-620.48)/1.7, 0, 1)*.62
            t[:, :, 2] += self.grade(t[:, :, 0], t[:, :, 1])
        return t

    def connections(self, model, shift):
        def edge(x, y):
            return sample(x, -y, self.grid)-BASE+.075

        def pad(x, y):
            return .025

        def lower(x, y):
            return -2.1

        # The western café court and public path sit at different heights.
        # Four panels turn the existing approach into an accessible apron.
        parts = []
        for a, b in zip([608.29, 610, 612, 614], [610, 612, 614, 616.53]):
            def ramp(x, y):
                return pad(x, y) if x > -118 else edge(x, y)
            parts.append(panel(-120.85, -117.50, a, b, lower, ramp))
        # Close the northern edge with real steps returning to the sidewalk.
        for i in range(5):
            def stair(x, y):
                return .025 - .144*(i+1)
            parts.append(panel(-117.50, -110, 616.53+i*.33, 616.53+(i+1)*.33, lower, stair))
        # End of the clear aisle, both directions. The short aprons do not
        # extend to the traffic lane; their lower ends follow the local bank.
        for a, b, x0 in [(-111.9, BAYS[0], BAYS[0]), (BAYS[-1], -53.8, BAYS[-1])]:
            def lip(x, y):
                return self.grade(x, y)+.005 if x == x0 else edge(x, y)
            parts.append(panel(a, b, 619.03, 620.38, lower, lip))
        t = np.concatenate(parts) - shift
        _, normal, _ = model.add('apron', '咖啡小院接坡、北阶与车棚两端坡口', t, 'flags',
            linear('#d6cec1'), 'engine/scripts/inspection/exteriors/yanshan.py', 'stone', 'floor')
        model.contact('apron', t[normal[:, 2] > .70])


def finish(name, code):
    if '字' in name or '门牌' in name:
        return 'mark'
    if '玻璃' in name or '门扇' in name or '二层门' in name:
        return 'glass'
    if '树冠' in name or '绿篱' in name:
        return 'leaf'
    if code in ('#bc7c6d', '#a86a5c'):
        return 'tile'
    if '铺地' in name or '铺装' in name or '散水' in name:
        return 'flags'
    if '挂衣' in name:
        return 'fabric'
    if code in ('#6e4c35', '#594435'):
        return 'wood'
    if re.search('栏杆|扶手|立柱|防盗|檩|棚柱|棚顶|空调|电动车|灭火器', name):
        return 'steel'
    return 'wall'


def dorm(repo, survey):
    source = repo / MODULE
    if (sha256(source.read_bytes()).hexdigest() != SOURCE or
            sha256(source.with_name('dorm8_letters.json').read_bytes()).hexdigest() != LETTERS):
        raise ValueError('Review changed YS-006 source or sign outlines')
    mod = module(source)
    scene = module(repo/'src/districts/scene.py')
    collector = scene.MeshCollector()
    collector.district = 'yanshan'
    mod.build(collector)
    site = collector.sites['yanshan-dorm-8']
    record = json.loads((repo/'src/campus/terrain74/inputs/terrain74/survey_pad.json').read_bytes())[site['pad']]
    if abs(record[-1]-6.13-BASE) > .001 or not np.allclose(record[1:3], site['xy'], atol=.001, rtol=0):
        raise ValueError('Recheck YS-006 surveyed pad')
    x, y = site['xy']
    model = Exterior('ys8', site['id'], [x, BASE, -y], AXES,
        'long45343 / PR 43 / MIT | Noto Sans SC / OFL 1.1 | Map © OpenStreetMap contributors')
    shift = np.array([x, y, 0])
    court = Courtyard(survey)
    bikes = {p['name'][:-1]: np.mean(p['verts'], axis=0)[:2] for p in site['parts']
             if re.fullmatch(r'.排电动车\d+轮', p['name'])}
    if len(bikes) != 32 or len(site['parts']) != 1298:
        raise ValueError('Recheck YS-006 source solids')
    for i, part in enumerate(site['parts']):
        name, code = part['name'], part['material']
        if name.startswith(('东北角树', '西南角树', '小院树')):
            # SiteCuts re-homes three existing seasonal trees at the exact
            # authored root centres, including the ring bench in the patio.
            continue
        t = court.fit(name, part, bikes) - shift
        style = finish(name, code)
        role = 'sign' if style == 'mark' else 'seat' if name in ('小院餐椅面', '小院木树凳') else None
        if re.search(r'楼板9$|梯间顶板|棚顶', name):
            role = 'roof'
        if '绿篱' in name:
            model.add(f'p{i}.leaves', name+'枝叶', leaves(t, i), 'leaf',
                      linear('#75954c'), DETAIL, 'leaf', 'plant')
        if name in ('小院餐椅面', '小院木树凳'):
            ring = name == '小院木树凳'
            tag = 'bench' if ring else 'chair'
            for j, chair in enumerate(t.reshape(-1, 12, 3, 3), 1):
                key, _, _ = model.add(f'p{i}.{tag}{j}', name, chair, style, linear(code), MODULE, code, role)
                p = model.world(chair)
                center = p.mean((0, 1))
                center[1] = p[:, :, 1].max()
                if ring:
                    yaw = np.arctan2(-112.40-center[0], -612.20-center[2])
                else:
                    yaw = -np.pi/2 if center[0] < -115.6 else np.pi/2
                model.seats.append((center, key, yaw, tag, j))
            continue
        _, normal, area = model.add(f'p{i}', name, t, style, linear(code), MODULE, code, role)
        up = normal[:, 2] > .68
        if name in ('北车棚铺装', '西北小院铺地') or '散水' in name:
            kind = 'shed' if name == '北车棚铺装' else 'patio'
            model.contact(kind, t[up])
        elif re.search(r'楼板9$|梯间顶板|棚顶|雨棚条', name):
            model.contact('roof', t[up])
        elif name.startswith(('西翼楼板', '主体楼板', '东阶一楼板')):
            # Preserve public-facing ledges without adding interiors to the
            # exterior-only contribution or reviving a save in a sealed room.
            for side in ('south', 'north'):
                if side == 'south' and name.startswith('东阶一'):
                    continue
                plate = t[up].copy()
                v = plate[:, :, 1]
                if side == 'north':
                    v[:] = np.maximum(v, v.max()-mod.BAL)
                else:
                    v[:] = np.minimum(v, v.min()+mod.BAL)
                model.contact('balcony', plate)
        elif name == '小院圆桌面':
            model.contact('furniture', t[up])
            model.contact('shell', t[abs(normal[:, 2]) < .6])
            continue
        if name.startswith(('北面', '北翼', '南面')) and re.search('后墙左|栏沿', name):
            # Replace the connected rear wall (incl. doors and glass) and
            # entire railing by one continuous collision per floor and side.
            u, v, h = t.min((0, 1))
            U, V, H = t.max((0, 1))
            rail = '栏沿' in name
            if not rail:
                U = {'北翼': -110., '南面': -56.85-mod.WT, '北面': -55.62-mod.WT}[name[:2]]-x
            H = h+mod.RAIL_H if rail else H
            box = panel(u, U, v, V, lambda a, b: h, lambda a, b: H)
            model.contact('shell', box[4:])
            continue
        if name.startswith(('北面', '北翼', '南面')) and re.search(
                '后墙中|后墙右|门上过梁|窗上过梁|窗下墙|门扇|窗玻璃|竖杆|空调', name):
            continue
        if ('电动车' in name and not name.endswith(('车壳', '前盾', '底盘')) or
                re.search('门牌|字|横带|白柱|板边|餐椅|凳腿|晾衣|挂衣|充电|黄线|柱帽|压顶|楼板[1-8]', name)):
            continue
        vertical = (abs(normal[:, 2]) < .6) & (np.ptp(t[:, :, 2], axis=1) > .155) & (area > .016)
        if vertical.any():
            model.contact('shell', t[vertical])
    trim(model, site, shift, panel)
    court.connections(model, shift)
    return model
