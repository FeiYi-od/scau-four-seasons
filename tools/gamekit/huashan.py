# SPDX-License-Identifier: MIT
"""Build Huashan against the pinned public Wushan atlas. X east, Z south, in metres."""
from __future__ import annotations

from array import array
from math import ceil, dist, floor, hypot
from itertools import pairwise

from runtime import Release, ROOT
from road_preview import _read, install, read_navigation
import huashan_dorms, huashan_sport, huashan_north, huashan_south, huashan_colleges

BRIDGE = "613986242.0"
ACTIVITY = "860508656.0"
MODELS = (huashan_sport, huashan_dorms, huashan_north, huashan_south, huashan_colleges)

# Old stair walls left hard blocks across three mapped paths. Only reopen
# their intersections with the road corridor, preserving all other flags.
CLEARED_ROAD = {
    "614119191.0": ((-1327, -1322, -231, -230), (-1081, -1078, -282, -279)),
    "693341422.0": ((-1402, -1399, -130, -129),),
}


def tree_moves():
    """Signed placement format: tree index, source XYZ, target XYZ (cm).

    Only the positions change, retaining the original species, trunk and crown.
    """
    from build import read
    data = read(ROOT, "game/roads/huashan-trees.json")
    if data["schema"] != 1:
        raise ValueError("华山树木位置版本不符")
    last = -1
    for row in data["moves"]:
        index,x,y,z,u,h,v = row
        if (not all(type(x) is int for x in row) or not last < index < 16537
                or not (-150000 < u < -58000 and -76000 < v < 12500)
                or abs(h-y)>200 or not 0 < hypot(u-x,v-z) <= 1000):
            raise ValueError(f"无效的华山树位 {index}")
        last = index
    return data["moves"]


def footprints():
    """The game-only checkout includes just the source polygons used here."""
    from build import read
    geo = read(ROOT, "game/roads/footprints.json")
    required = {"buildings": [key for module in MODELS for key in module.IDS],
                "sport": [*huashan_sport.COURTS, 316797587, 693294863, 693383728,
                          693383729, 922693988, 922693989]}
    for group, keys in required.items():
        if sorted(row["id"] for row in geo[group]) != sorted(keys):
            raise ValueError(f"华山轮廓编号不完整 {group}")
        for row in geo[group]:
            if len(row["xy"]) < 4 or any(not (-1510 < x < -830 and -140 < y < 620)
                                       for x, y in row["xy"]):
                raise ValueError(f"华山轮廓越界 {row['id']}")
    return geo


def check(plan):
    ways = {f"{way}.0" for way in plan["ways"]}
    if (plan["district"] != "huashan" or len(ways) != 114 or len(plan["ways"]) != len(ways)
            or not set(plan["detours"]) <= ways or BRIDGE in plan["detours"]):
        raise ValueError("华山路段范围不匹配")
    for key, points in [*plan["detours"].items(), *plan["approaches"].values()]:
        if key not in ways or not 2 <= len(points) <= 128:
            raise ValueError(f"无效华山道路 {key}")
        for point in points:
            if type(point) is int and 0 <= point < 128:
                continue
            if not (isinstance(point, list) and len(point) == 2
                    and -1490 < point[0] < -580 and -720 < point[1] < 120):
                raise ValueError(f"华山坐标越界 {point}")
    for name, (_, path) in plan["approaches"].items():
        if any(type(p) is int for p in path) or (name.startswith("d") and len(path) != 2):
            raise ValueError(f"无效入口线 {name}")
    known = set(ways)
    for key, lamps in plan["lampsEN"].items():
        if key not in ways or not 1 <= len(lamps) <= 30 or any(
                not (-1490 < x < -580 and -120 < y < 720 and -180 <= az <= 180)
                for x, y, az in lamps):
            raise ValueError(f"无效路灯位置 {key}")
    if (not plan["pavement"].keys() <= ways or not plan["bendsEN"].keys() <= plan["pavement"].keys()
            or plan["bendsEN"].keys() & plan["detours"].keys()
            or any(not 1 <= w <= 8 for w in plan["pavement"].values())):
        raise ValueError("校道宽度或编号不匹配")
    for key, path in plan["bendsEN"].items():
        if (not 2 <= len(path) <= 128 or any(a == b for a, b in pairwise(path))
                or any(not (-1490 < x < -580 and -120 < y < 720) for x,y in path)):
            raise ValueError(f"无效校道转弯 {key}")
    for name, (first, last, width, path) in plan["pathsEN"].items():
        if (first not in known or (last is not None and last not in known) or not 1 <= width <= 5
                or not 2 <= len(path) <= 50 or any(a == b for a, b in pairwise(path))
                or any(not (-1505 < x < -880 and -88 < y < 580) for x, y in path)):
            raise ValueError(f"无效实景道路 {name}")
        known.add("hs.path."+name)
    return ways


def interpolate(a, b, t):
    return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t]


def tie(line, point):
    """Insert an exact shared junction on the parent, without snapping across lanes."""
    candidates = []
    for i, (a, b) in enumerate(pairwise(line)):
        dx, dz = b[0]-a[0], b[1]-a[1]
        if not dx and not dz:
            raise ValueError(f"道路零长段 {a}")
        u = ((point[0]-a[0])*dx+(point[1]-a[1])*dz)/(dx*dx+dz*dz)
        p = interpolate(a, b, min(1, max(0, u)))
        candidates.append((dist(p, point), i, p))
    error, i, p = min(candidates)
    if error > .35:
        raise ValueError(f"入口脱离道路 {point} · {error:.2f} m")
    for end in line[i:i+2]:
        if dist(end, p) < .05:
            return end
    p = [round(v, 4) for v in p]
    line.insert(i+1, p)
    return p


def rebuild(original, plan):
    ways = check(plan)
    rows = {row[0]: row for row in original}
    if not ways <= rows.keys():
        raise ValueError("游戏缺少华山底图道路")
    # Preserve the engine's stable way keys, ordering and existing cross-district ties.
    for key in sorted(ways):
        *info, line = rows[key]
        if key in plan["bendsEN"]:
            revised = [[x,-y] for x,y in plan["bendsEN"][key]]
            if line[0] != revised[0] or line[-1] != revised[-1]:
                raise ValueError(f"校准后丢失原有路口 {key}")
            line = revised
        info[2] = plan["pavement"].get(key, info[2])
        if key in plan["detours"]:
            if any(isinstance(p, int) and p >= len(line) for p in plan["detours"][key]):
                raise ValueError(f"绕行点编号超出原道路范围 {key}")
            line = [line[p] if isinstance(p, int) else p for p in plan["detours"][key]]
        rows[key] = [*info, list(line)]
    # No unobstructed through-way across the activity centre. Both ends still
    # lead back out to the public network via 693383718 / 860508654.
    a, b = rows[ACTIVITY][4]
    rows[ACTIVITY][4] = [a, [-978, -214]]
    rows["hs.activity.s"] = ["hs.activity.s", "", 1.9, "path",
                             [[-975, -204], [-975, -199], [-973, -198], b]]
    for name, (key, path) in plan["approaches"].items():
        access = [tie(rows[key][4], path[0]), *path[1:]]
        rows["hs.link."+name] = ["hs.link."+name, "", 2, "footway", access]
    for name, (first, last, width, path) in plan["pathsEN"].items():
        line = [[x, -y] for x, y in path]
        line[0] = tie(rows[first][4], line[0])
        if last:
            line[-1] = tie(rows[last][4], line[-1])
        key = "hs.path."+name
        rows[key] = [key, "", width, "footway", line]
    return list(rows.values())


def interp(u, v, a, b, c, d):
    # Same diagonal as the terrain triangles, including the 50 cm subdivision.
    return a+(b-a)*u+(c-a)*v+max(0, u+v-1)*(a-b-c+d)


class Ground:
    def __init__(self, shape, data, bed):
        if (shape["x"], shape["z"], shape["step"], shape["width"], shape["height"]) != (
                -1600, -1152, 2, 3200, 1984):
            raise ValueError("地面采样间隔已变")
        n = 1601*993
        self.grid = grid = array("h", [0])*n
        for i in range(n):
            v = (grid[i-1] if i % 1601 else 0)+data[i]+data[i+n]*256
            grid[i] = (v+32768) % 65536-32768
        for i, old, new in bed["grid"]:
            if grid[i] != old:
                raise ValueError("路基高程不匹配")
            grid[i] = new
        self.wet = data[2*n:2*n+ceil(n/8)]
        self.fine = dict(bed["refine"])
        self.bed = {k: [k, old, new] for k, old, new in bed["grid"]}

    def height(self, x, z):
        a, b = (x+1600)/2, (z+1152)/2
        i = int(a)+1601*int(b)
        g, f = self.grid, self.fine
        h = interp(a % 1, b % 1, g[i], g[i+1], g[i+1601], g[i+1602])
        j = int(a*4)+6401*int(b*4)
        return (h+interp((4*a) % 1, (4*b) % 1, f.get(j, 0), f.get(j+1, 0),
                         f.get(j+6401, 0), f.get(j+6402, 0)))*.01

    def lake(self, x, z):
        j = floor((x+1601)/2)+1601*floor((z+1153)/2)
        return bool(self.wet[j >> 3] & (1 << (j & 7)))


def corridor(line, half, step=1):
    """Yield grid coordinates and along-line position inside each road segment."""
    for a, b in pairwise(line):
        dx, dz = b[0]-a[0], b[1]-a[1]
        length = hypot(dx, dz)
        if length < .001:
            raise ValueError(f"道路零长段 {a}")
        for u in range(ceil((min(a[0], b[0])-half)/step), floor((max(a[0], b[0])+half)/step)+1):
            x = u*step
            # Clip diagonal lines before scanning the rows of this column.
            if abs(dx) > .01:
                centre = a[1]+(x-a[0])*dz/dx
                r = half*length/abs(dx)
                lo, hi = max(centre-r, min(a[1], b[1])-half), min(centre+r, max(a[1], b[1])+half)
            else:
                lo, hi = min(a[1], b[1])-half, max(a[1], b[1])+half
            for v in range(ceil(lo/step), floor(hi/step)+1):
                z = v*step
                t = ((x-a[0])*dx+(z-a[1])*dz)/(length*length)
                if 0 <= t <= 1 and abs((x-a[0])*dz-(z-a[1])*dx) <= half*length:
                    yield x, z, t


def fit_bridge(line, ground):
    # Heights of seven transverse stations of the existing arched mesh.
    profile = [-5.26, -5.01, -4.55, -4.38, -4.55, -5.01, -5.11]
    for x, z, t in corridor(line, 1.5, .5):
        if (x % 2 == 0 and z % 2 == 0) or ground.lake(x, z):
            continue
        j = int((x+1600)*2)+6401*int((z+1152)*2)
        i = min(int(6*t), 5)
        y = profile[i]+(profile[i+1]-profile[i])*(6*t-i)
        offset = ground.fine.get(j, 0)+round((y-ground.height(x, z))*100)
        if offset:
            ground.fine[j] = offset
        else:
            ground.fine.pop(j, None)


def fit_sports(ground):
    """Grade the sports pads and two short approaches, preserving the rest of campus."""
    from huashan_sport import surface
    for x in range(-1504, -1324, 2):
        for y in range(126, 385, 2):
            k = (x+1600)//2+1601*((1152-y)//2)
            z = ground.grid[k]/100
            level = surface(x, y)
            if x in (-1434, -1432) and 130 <= y <= 140:
                # Western approach is squeezed between the pool wall and a
                # ball court. Only grade the two shoulder vertices.
                z = -4.12-(y-130)*.226
            elif level is not None:
                z = level-.09
            elif -1376 <= x <= -1354 and 196 <= y <= 206:
                # Stair apron between pool and track. Fill the sharp terrain cut
                # with a pedestrian ramp instead of snapping both sides together.
                if -1374 <= x <= -1358:
                    z = -2.99-.212*min(16, -1358-x)
            elif -1338 <= x <= -1326 and 284 <= y <= 294:
                z = -5.03-.133*min(10, -1328-x) if x <= -1328 else z
            else:
                continue
            if ground.lake(x, -y):
                raise ValueError("体育场地与水域重叠")
            old = ground.bed.get(k, [k, ground.grid[k]])[1]
            new = round(z*100)
            ground.grid[k] = new
            if old != new:
                ground.bed[k] = [k, old, new]
            else:
                ground.bed.pop(k, None)
    for j in list(ground.fine):
        if surface(j % 6401/2-1600, 1152-j//6401/2) is not None:
            del ground.fine[j]


def _observatory_grade(ground):
    """Ease the two-metre grid under the existing, cross-sloped first tread."""
    from math import cos, radians, sin

    angle = radians(5.5001)
    c, s = cos(angle), sin(angle)
    fine = []
    for i in range(-1582, -1538):
        for j in range(-618, -589):
            x, z = i/2, j/2
            u = c*(x+780.9024)-s*(z+313.1)
            v = s*(x+780.9024)+c*(z+313.1)
            weight = min(1., (8.2-abs(u))/1.4, (v-5.7)/1.65, (14.9-v)/5.2)
            if weight <= 0:
                continue
            # The old nosing ends at 10.028 m and 10.524 m, 11.84 m apart.
            # Leave 5.5 cm for the paving and about 10 cm below that lip.
            target = 10.12+.0419*u
            value = round(100*(ground.height(x,z)*(1-weight)+target*weight))
            if i%4 or j%4:
                fine.append((x,z,value))
            else:
                k = (i+3200)//4+1601*((2304+j)//4)
                old = ground.bed.get(k,[k,ground.grid[k]])[1]
                ground.grid[k] = value
                if old == value:
                    ground.bed.pop(k,None)
                else:
                    ground.bed[k] = [k,old,value]
    for x,z,value in fine:
        k = int(2*x+3200)+6401*int(2*z+2304)
        delta = ground.fine.get(k,0)+value-round(100*ground.height(x,z))
        if delta:
            ground.fine[k] = delta
        else:
            ground.fine.pop(k,None)


def grade_paths(ground, rows):
    """Ease the banks between dorms. Interpolate surveyed end elevations along
    each segment, tapering into the cross street and the slopes on both sides."""
    from collections import defaultdict
    _observatory_grade(ground)
    samples = defaultdict(list)
    for key, _, width, _, line in rows:
        if key == "hs.path.quadrangle":
            # Retire the terrain spikes under both legacy porticos. Their
            # original floor heights leaked through the adjoining path. The
            # new plinths are solid with separate supports on top.
            for cx,cz,w,d in ((-1184.286,-53.326,18.2,9.25),(-1113.754,-59.706,16.6,8.9)):
                for x in range(-1198,-1099,2):
                    for z in range(-82,-30,2):
                        u = .0744*(x-cx)+.99723*(z-cz)
                        v = .99723*(x-cx)-.0744*(z-cz)
                        if abs(u)<w+2.5 and abs(v)<d+2.5:
                            idx = ((z+1152)//2)*1601+(x+1600)//2
                            samples[idx].append(-74-ground.grid[idx])
            # The former circular hardstand and pool raised the contact
            # grid by up to 56 cm. Continue the existing courtyard grade
            # through the lawn and beneath both rebuilt stair approaches.
            for x in range(-1174, -1123, 2):
                for z in range(-70, -31, 2):
                    if (hypot(x+1148.77,z+50.11) <= 19.2 or
                            -1174 <= x <= -1166 and -58 <= z <= -50 or
                            -1132 <= x <= -1124 and -64 <= z <= -54):
                        idx = ((z+1152)//2)*1601 + (x+1600)//2
                        samples[idx].append(-74-ground.grid[idx])
        if not key.startswith("hs.path.d"):
            continue
        for a, b in pairwise(line):
            ha, hb = ground.height(*a), ground.height(*b)
            for x, z, t in corridor([a,b], width/2+1.35, 2):
                if ground.lake(x,z):
                    continue
                lateral = dist((x,z), interpolate(a,b,t))
                weight = min(1, (width/2+1.35-lateral)/1.15, dist((x,z),line[0])/3)
                idx = floor((x+1600)/2)+1601*floor((z+1152)/2)
                diff = 100*(ha+(hb-ha)*t)-ground.grid[idx]
                samples[idx].append(weight*min(65, max(-65, diff)))
    for k, values in samples.items():
        old = ground.bed.get(k, [k, ground.grid[k]])[1]
        new = ground.grid[k]+round(sum(values)/len(values))
        ground.grid[k] = new
        if new != old:
            ground.bed[k] = [k, old, new]
        else:
            ground.bed.pop(k, None)


def portals(cost, changed):
    """Refresh the west and north edges of affected 8 m routing tiles only."""
    start = 3201*1985
    for col, row in changed:
        for u, v, axis in ((col, row, 0), (col, row, 1), (col+1, row, 0), (col, row+1, 1)):
            if not (0 <= u < 400 and 0 <= v < 248) or (v if axis else u) == 0:
                continue
            j = (v*3201+u)*8
            stride, neighbour = (1, 3201) if axis else (3201, 1)
            best = min(max(cost[k] & 63 or 255, cost[k-neighbour] & 63 or 255)
                       for k in range(j, j+8*stride, stride))
            cost[start+2*(v*400+u)+axis] = best


def weights(original, rows, ways, ground):
    cost, changed = bytearray(original), set()
    for key, _, width, kind, line in rows:
        if key not in ways and not key.startswith("hs."):
            continue
        walking = kind in ("footway", "steps", "path")
        base = 15 if walking else 11 if kind == "service" else 10
        for x, z, _ in corridor(line, 1.15 if key == BRIDGE else min(1.15, width*.38)):
            u, v = x+1600, z+1152
            pos = v*3201+u
            old = cost[pos]
            if key == BRIDGE:
                if ground.lake(x, z):
                    continue
                value = (old & 64) | 128 | 17
            elif key == "hs.path.pool" and -1369 <= x <= -1356 and -204 <= z <= -197:
                if ground.lake(x, z):
                    continue
                value = (old & 64) | 128 | 17
            elif old == 64 and any(x0 <= x <= x1 and z0 <= z <= z1
                                   for x0,x1,z0,z1 in CLEARED_ROAD.get(key, ())):
                value = old | 128 | 17
            elif not old & 63 or old & 64:
                continue
            else:
                # Never promote grass to a motorway or turn an indoor exit into
                # a vehicle shortcut. Prefer the road centre over the margins.
                if (old & 63) > 24 and not walking:
                    continue
                value = (old & 192) | min(old & 63, base)
                if key.startswith(("hs.link.d", "hs.path.")) and (old & 63) > 24:
                    value |= 128
            if old != value:
                cost[pos] = value
                changed.add((u//8, v//8))
    portals(cost, changed)
    return bytes(cost)


def apply(staged, plan):
    from road_mesh import pavement, streetlights
    from huashan_scene import Scene

    site = Release(staged)
    atlas = site.world["atlas"]
    bed = next(row for row in atlas["layers"] if row["path"] == "campus/roadbed.bin.gz")
    ground = Ground(*_read(site, atlas["contact"]), _read(site, bed)[0]["roadbed"])
    meta, original = read_navigation(staged)
    ways = check(plan)
    roads = rebuild(meta["roads"], plan)
    fit_bridge(next(r[4] for r in roads if r[0] == BRIDGE), ground)
    fit_sports(ground)
    grade_paths(ground, roads)
    cost = weights(original, roads, ways, ground)
    geo = footprints()
    scene = Scene(site, ground)
    replaced = []
    for district in MODELS:
        district.build(scene, geo)
        replaced.extend(district.IDS)
    replaced.append(huashan_dorms.ANNEX_ID)
    poles = streetlights(scene, plan)
    glb, triangles, cover = pavement(meta["roads"], roads, ways, ground, scene, plan)
    path = install(staged, roads, cost, glb, triangles, refine=sorted(ground.fine.items()),
                   grid=sorted(ground.bed.values()), buildings=replaced,
                   obstacles=huashan_sport.obstacles(), poles=poles, road_cover=cover,
                   trees=tree_moves(), steps=scene.steps, walls=scene.barriers,
                   colleges=scene.colleges)
    print(f"华山 · {len(ways)} 条原道路 · {len(plan['pathsEN'])} 条新路 · {len(replaced)} 处换楼 · {triangles} 个三角面")
    return path
