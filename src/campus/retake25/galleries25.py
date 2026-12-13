# SPDX-License-Identifier: GPL-3.0-only
"""J05 spring forecourt and J21 laboratory galleries. Apply to Wushan_Journey."""
import bpy
from math import atan2, hypot
import clocktower as ct

D = bpy.data
LABEL = '五山 · 花径与实验中心南廊 25'
ARCH = '教四 ∙ 实验中心南翼挑廊与黄栏板'
SOURCE = '华农校方 14695172-11、19891968-16。挑廊位置、栏板分段与金属构件均为估计。'


def _trees():
    # Keep the linked woody, flowering and summer-leaf states registered.
    groups = {}
    for ob in D.objects:
        if not ob.name.startswith('黄花风铃木 · ') or ob.instance_type != 'COLLECTION':
            continue
        x, y, z = ob.location
        if not (12.8 < abs(x + 491.27) < 18.8 and -285 < y < -232):
            continue
        code = ob.instance_collection.name.partition('bloom.')[2]
        if code[:2] not in ('b1', 'l1', 'f1'):
            continue
        groups.setdefault(tuple(ob.location), {})[code[0]] = ob

    changes = []
    stats = {'宫粉羊蹄甲': 0, '白花羊蹄甲': 0, '右侧黄花收冠': 0}
    # Positions are the two staggered planting lines from forest9.planting.
    for (x, y, _), states in sorted(groups.items()):
        if len(states) != 3:
            continue
        east = x > -491.27
        outer = abs(x + 491.27) > 16.
        k = round((-233.02 - y) / 2.56)
        zscale = states['b'].scale.z
        if outer:
            j = k // 2
            # Break up the pink line with occasional white and original yellow crowns.
            variant = ((0, 4, 3, 1, 4, 0, 3, 4, 0, 1) if east else
                       (4, 3, 0, 4, 1, 0, 4, 3, 1, 0))[j]
            if variant == 1:
                continue
            title = '白花羊蹄甲' if variant == 3 else '宫粉羊蹄甲'
            suffix = ' · 侧展' if (j + int(east)) % 3 == 1 else ''
            target = (1.16, 1.21, 1.145, 1.19)[(j + int(east)) % 4]
            if east and y < -260:
                target = min(target, .95 if y < -270 else 1.03)
            # Narrow the outer crowns slightly to expose windows between groups.
            scale = (.91, .90, target / zscale)
        elif east and y < -256:
            # The camera approaches on the east edge of the path. Cut only those
            # near-side crowns whose projected height competes with the right eave.
            title = '右侧黄花收冠'
            variant = 1
            suffix = states['b'].instance_collection.name.split('bloom.b1')[1]
            scale = (.82, .85, .73) if y < -280 else (.92, .93, .78 if y < -270 else .85)
        else:
            continue
        stats[title] += 1
        for part, ob in states.items():
            dest = D.collections['苗圃 · bloom.' + part + str(variant) + suffix]
            changes.append((ob, dest, tuple(a * b for a, b in zip(ob.scale, scale)), title))
    return changes, stats


def _gallery(col, wall):
    # Wall line from fenestration.south, bays and sill heights from design.py.
    a, b = 627.538, -547.061
    dx, dy = 176.947, 1.052
    pitch = (hypot(dx, dy) - .65) / 43
    mesh = ct.part(col)
    origin = mesh.local(a - wall.location.x, b - wall.location.y, atan2(dy, dx))
    width = 4 * pitch
    half = width * .5
    for start in (4, 14):
        # No projection over x=661..684 around the compass-oriented shaft.
        x = .325 + (start + 2) * pitch
        for floor in (2, 3, 4):
            p = origin.local(x, 0, 0, .28 + floor * 3.83)
            p.slab(0, -.945, width, 1.96, -.155, .073, '白檐')
            p.slab(0, -1.84, width, .171, -.205, .109, '石英')
            # The yellow fascia is separated into four precast modules. Its coping
            # and two shallow reveals catch light even in the shaded courtyard.
            for j in range(4):
                center = (j - 1.5) * pitch
                p.slab(center, -1.965, pitch - .016, .135, -.198, .562, '教四黄')
                p.slab(center, -1.969, pitch - .011, .168, .562, .601, '石英')
                p.slab(center, -2.033, pitch - .025, .027, -.186, -.129, '琉黄')
            # Open guard rails return to the wall on both ends of each balcony.
            p.slab(0, -1.94, width + .04, .063, 1.179, 1.244, '灰钢')
            p.slab(0, -1.94, width, .036, .666, .705, '灰钢')
            for j in range(65):
                u = (j / 64 - .5) * width
                w = .056 if j % 4 == 0 else .023
                p.slab(u, -1.94, w, w, .594, 1.19, '合金')
            for side in (-1, 1):
                u = side * (half - .028)
                p.slab(u, -.956, .078, 1.973, .073, .252, '白檐')
                p.slab(u, -.956, .063, 1.973, 1.179, 1.244, '灰钢')
                for j in range(1, 8):
                    p.slab(u, -j * .24, .033, .033, .25, 1.193, '合金')
            for j in range(5):
                u = (j - 2) * (pitch - .062)
                p.slab(u, -.887, .201, 1.774, -.38, -.155, '白檐')
    obj = ct.commit(mesh, ARCH, 0, 0, 0, SOURCE)
    obj.parent = wall
    obj['基面'] = wall.location.z
    return obj


def apply():
    master = D.collections['五山 · 全域共用']
    if LABEL in master.children:
        return dict(master.children[LABEL].items())
    wall = D.objects['公共基础课实验教学中心 ｜ 205381523']
    changes, stats = _trees()
    if not changes:
        raise ValueError('未找到行政楼前成组的树干、春花与绿叶实例')
    col = D.collections.new(LABEL)
    arch = _gallery(col, wall)
    for ob, dest, scale, title in changes:
        ob.instance_collection = dest
        ob.scale = scale
        ob['花径25'] = title
    stats.update({'南廊段数': 6, '挑廊面数': len(arch.data.polygons)})
    for key, value in stats.items():
        col[key] = value
    master.children.link(col)
    print('GALLERIES25', stats, flush=True)
    return stats
