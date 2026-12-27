# SPDX-License-Identifier: MIT
"""Qilin South, west straight. Metres east, north and up from the motto wall."""
from math import cos, sin

import numpy as np
from inspection.exteriors.mesh import Exterior, linear

import inscription

SITE = 'qilin-south-stand'
ASSET = 'qilinstand'
SOURCE = 'engine/scripts/inspection/qilinstand/stand.py'
ORIGIN = [1021.35, -17.04, -153.58]
# Bearing of the long side of pitch 875393857, as in campus/fields.py.
A = .00654886
AXES = [[cos(A), 0, -sin(A)], [-sin(A), 0, -cos(A)], [0, 1, 0]]
HALF, END, DEPTH, HEIGHT = 6.6, 20., 2.52, 1.20
AISLE = 1.36


def panel(a, b, c, d):
    return np.array([[a, b, c], [a, c, d]], float)


def tube(p, q, radius, sides=8, cap=False):
    axis = np.subtract(q, p)
    axis = axis / np.linalg.norm(axis)
    right = np.cross(axis, [1, 0, 0] if abs(axis[0]) < .9 else [0, 1, 0])
    right /= np.linalg.norm(right)
    theta = np.arange(sides)[:, None] * (2*np.pi/sides)
    offsets = radius * (np.cos(theta)*right + np.sin(theta)*np.cross(axis, right))
    a, b = offsets+p, offsets+q
    c, d = np.roll(a, -1, axis=0), np.roll(b, -1, axis=0)
    faces = [np.stack(t, axis=1) for t in [(a, c, d), (a, d, b)]]
    if cap:
        faces.extend([np.stack([np.broadcast_to(p, a.shape), c, a], axis=1),
                      np.stack([np.broadcast_to(q, b.shape), b, d], axis=1)])
    return np.concatenate(faces)


class WestStand(Exterior):
    def emit(self, style, batch):
        super().emit(style, batch)
        # The narrow clipped shoulders must survive triangle thinning at
        # middle distance, or the grass will open up along the end walls.
        if style in ('slab', 'flags'):
            self.gl['nodes'][-1]['extras']['keepSurface'] = True


def stand():
    m = WestStand(ASSET, SITE, ORIGIN, AXES, 'FeiYi-od / Wushan · Qilin South')
    def part(key, label, color, faces, style='step', role=None):
        m.add(key, label, faces, style, linear(color), SOURCE, color, role)

    def block(key, label, color, xa, xb, ya, yb, z, bottom, *, style='step', role='stair',
              sides=(0, 1, 2, 3), solid=False):
        # Open underside. Only the exposed returns are built at shared risers.
        corners = [(xa, ya), (xb, ya), (xb, yb), (xa, yb)]
        top = panel(*[(x, y, z) for x, y in corners])
        walls = []
        for i in sides:
            a, b = corners[i], corners[(i+1) % 4]
            walls.append(panel((*a, bottom), (*b, bottom), (*b, z), (*a, z)))
        part(key, label, color, np.concatenate([top, *walls]), style, role)
        m.contact('steps', top)
        if solid:
            m.contact('wall', np.concatenate(walls))

    # The pale strip sits just outside the track. Its eastern edge meets the
    # existing outer white line, never the running lanes.
    block('apron', '跑道外沿 · 过道', '#d1c9b8', 0, 1.26, -END, END, 0, -.52,
          style='flags', role='floor')
    block('plinth', '主席台 · 紫红面墙', '#c65390', -DEPTH, 0, -HALF, HALF,
          HEIGHT-.035, -.52, sides=(0, 1, 2), solid=True, role='wall')
    block('deck', '主席台 · 蓝色台面', '#5984b8', -DEPTH, 0, -HALF, HALF, HEIGHT,
          HEIGHT-.035, sides=(0, 1, 2), role='floor')
    inscription.build(lambda key, name, ink, tri: m.add(
        key, name, tri, 'mark', linear(ink), SOURCE.replace('stand.py', 'inscription.py'), ink, 'sign'))

    for sign, tag, title in [(-1, 's', '南'), (1, 'n', '北')]:
        for flight, y0, y1, count, kind in [('stair', HALF, HALF+AISLE, 9, '侧梯'),
                                            ('bank', HALF+AISLE, END, 3, '看台')]:
            low, high = sorted([sign*y0, sign*y1])
            for i in range(count):
                xa, xb = -DEPTH*(i+1)/count, -DEPTH*i/count
                h = HEIGHT*(i+1)/count
                # The tall seat risers stand beside three short stairs each.
                sides = [1]
                if flight == 'bank':
                    sides.append(0 if sign < 0 else 2)
                block(f'{tag}.{flight}.{i+1}', f'{title}侧 · 蓝色{kind} {i+1}', '#507baf',
                      xa, xb, low, high, h, -.52 if not i else HEIGHT*i/count,
                      sides=sides, solid=flight == 'bank')
                if flight == 'bank':
                    # Exposed outer cheek and only the two visible returns at the aisle.
                    faces = []
                    ya = sign*(HALF+AISLE)
                    for k in range(2):
                        a, b = xb-k*DEPTH/9, xb-(k+1)*DEPTH/9
                        h0 = h - HEIGHT*(2-k)/9
                        faces.append(panel((a, ya, h0), (a, ya, h), (b, ya, h), (b, ya, h0)))
                    if i:
                        y = sign*END
                        faces.append(panel((xa, y, -.52), (xb, y, -.52),
                                           (xb, y, h-.4), (xa, y, h-.4)))
                    part(f'{tag}.return.{i}', title+'侧 · 看台侧壁', '#486f9c', np.concatenate(faces))
                    m.contact('wall', np.concatenate(faces))
    block('back', '靠路挡土墙', '#596c72', -2.71, -DEPTH, -END, END, 2.29, -.54,
          style='tile', role='wall', solid=True)
    rails(m, part)
    boundary(m, part)
    return m


def handrail(front, reach, turn, end, top):
    """One tangent tube from the south foot, across the front, to the north foot."""
    theta = np.arange(16)[:, None]*(2*np.pi/16)
    u, v = .029*np.cos(theta), .029*np.sin(theta)

    def half(sign):
        # The first radial vector turns in plan. After that the second
        # rotates down, so both circular elbows share their tangent frames.
        rings = []
        for a in np.linspace(0, np.pi/2, 13):
            c, s = cos(a), sin(a)
            centre = (front-turn+turn*c, sign*(reach+turn*s), top)
            rings.append(centre + u*[c, sign*s, 0] + v*[0, 0, -1])
        y, drop = sign*(reach+turn), .088
        for a in np.linspace(0, np.pi/2, 9):
            c, s = cos(a), sin(a)
            centre = (end+drop-drop*s, y, top-drop+drop*c)
            rings.append(centre + u*[0, sign, 0] + v*[s, 0, -c])
        rings.append((end, y, HEIGHT+.06) + u*[0, sign, 0] + v*[1, 0, 0])
        return rings

    points = np.array(half(-1)[::-1]+half(1))
    other = np.roll(points, -1, axis=1)
    a, b = points[:-1], points[1:]
    c, d = other[:-1], other[1:]
    return np.concatenate([np.stack(t, axis=2).reshape(-1, 3, 3)
                           for t in [(a, c, d), (a, d, b)]])


def rails(model, part):
    front, reach, turn = -.127, HALF-.298, .152
    end, top = -1.33, HEIGHT+1.096
    part('handrail', '主席台 · 一体圆弧扶手', '#bfcccf',
         handrail(front, reach, turn, end, top), 'steel', 'rail')

    def barrier(a, b):
        model.contact('rail', panel((*a, HEIGHT), (*b, HEIGHT), (*b, top+.029), (*a, top+.029)))

    def run(key, a, b, count):
        bays = np.linspace(a, b, count+1)
        steel = []

        def at(p, z):
            return (*p, z+HEIGHT)

        for i, p in enumerate(bays):
            for low, high, radius in [(0, .012, .068), (.012, .065, .054), (.065, .078, .043)]:
                steel.append(tube(at(p, low), at(p, high), radius, 12, cap=True))
            # The top tube itself forms the last vertical of each return.
            if count > 1 or i == 0:
                steel.append(tube(at(p, .074), (*p, top), .025, 12))
        for z, r in [(.92, .016), (.129, .018)]:
            steel.append(tube(at(a, z), at(b, z), r, 12))
        for start, finish in zip(bays, bays[1:]):
            for p in np.linspace(start, finish, 13)[1:-1]:
                steel.append(tube(at(p, .129), at(p, .92), .009, 8))
        part(key, '主席台 · 不锈钢护栏', '#bfcccf', np.concatenate(steel), 'steel', 'rail')
        barrier(a, b)

    run('guard', (front, -reach), (front, reach), 8)
    for sign, tag in [(-1, 's'), (1, 'n')]:
        y = sign*(reach+turn)
        side = (front-turn-.057, y)
        # Four chords per elbow keep the player barrier within 3 mm of
        # the centreline. Stop it at the foot, leaving the landing clear.
        last = (front, sign*reach)
        for a in np.linspace(0, np.pi/2, 5)[1:]:
            point = (front-turn+turn*cos(a), sign*(reach+turn*sin(a)))
            barrier(last, point)
            last = point
        barrier(last, side)
        run(tag+'.arm', side, (end, y), 1)


def boundary(model, part):
    # Slender diamond fence behind the banks. Double-sided ribbon faces
    # belong to one draw group and one coarse contact, independent of pitch.
    x, low, high = -2.60, 2.29, 3.29
    posts = [tube((x, y, low), (x, y, high), .032) for y in np.linspace(-END, END, 17)]
    for h in (low+.025, high):
        posts.append(tube((x, -END, h), (x, END, h), .024))
    part('posts', '场边 · 绿围网骨架', '#296056', np.concatenate(posts), 'steel', 'rail')
    model.contact('rail', panel((x, -END, low), (x, END, low), (x, END, high), (x, -END, high)))
    wires = []
    for slope in (-1, 1):
        for y in np.arange(-END-.95, END, .105):
            a, b = max(y, -END), min(y+.975, END)
            if b-a < .005:
                continue
            z = low+.025 if slope > 0 else high
            dy = .0025
            wires.append(panel((x, a-dy, z+slope*(a-y)), (x, a+dy, z+slope*(a-y)),
                               (x, b+dy, z+slope*(b-y)), (x, b-dy, z+slope*(b-y))))
    part('mesh', '场边 · 斜菱形网丝', '#345d50', np.concatenate(wires), 'steel', 'rail')
