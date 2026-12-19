# SPDX-License-Identifier: MIT
"""Build Huashan against the pinned public Wushan atlas. X east, Z south, in metres."""
from __future__ import annotations

from array import array
from math import ceil, dist, floor, hypot
from itertools import pairwise

from runtime import Release
from road_preview import _read, install, read_navigation

BRIDGE = "613986242.0"
ACTIVITY = "860508656.0"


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
            elif not old & 63 or old & 64:
                continue
            else:
                # Never promote grass to a motorway or turn an indoor exit into
                # a vehicle shortcut. Prefer the road centre over the margins.
                if (old & 63) > 24 and not walking:
                    continue
                value = (old & 192) | min(old & 63, base)
                if key.startswith("hs.link.d") and (old & 63) > 24:
                    value |= 128
            if old != value:
                cost[pos] = value
                changed.add((u//8, v//8))
    portals(cost, changed)
    return bytes(cost)


def apply(staged, plan):
    from road_mesh import pavement

    site = Release(staged)
    atlas = site.world["atlas"]
    bed = next(row for row in atlas["layers"] if row["path"] == "campus/roadbed.bin.gz")
    ground = Ground(*_read(site, atlas["contact"]), _read(site, bed)[0]["roadbed"])
    meta, original = read_navigation(staged)
    ways = check(plan)
    roads = rebuild(meta["roads"], plan)
    fit_bridge(next(r[4] for r in roads if r[0] == BRIDGE), ground)
    cost = weights(original, roads, ways, ground)
    glb, triangles = pavement(meta["roads"], roads, ways, ground)
    path = install(staged, roads, cost, glb, triangles, refine=sorted(ground.fine.items()))
    print(f"华山 · {len(ways)} 条底图道路 · {len(plan['approaches'])} 条入口接线 · {triangles} 个三角面")
    return path
