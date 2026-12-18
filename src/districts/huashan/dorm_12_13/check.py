# SPDX-License-Identifier: GPL-3.0-only
"""对实际网格做射线检测，验证楼梯、外开门、分户、洗台和弧形栏板。"""

import math
import os
from collections import Counter

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
objs = [o for o in scene.objects if o.type == "MESH"]
unique = {o.data for o in objs}
report = dict(
    model=os.path.basename(bpy.data.filepath),
    mesh_objects=len(objs),
    mesh_data=len(unique),
    raw_polygons_unique=sum(len(m.polygons) for m in unique),
    raw_polygons_including_instances=sum(len(o.data.polygons) for o in objs),
    camera=scene.camera.name if scene.camera else None,
    objects_by_part=Counter(o.get("part", "other") for o in objs),
    missing_textures=[
        im.name
        for im in bpy.data.images
        if im.source == "FILE" and not im.packed_file and not os.path.exists(bpy.path.abspath(im.filepath))
    ],
)
cache = {}


def hit(name, loc, d=(0, 0, -1), length=0.5, ignore_steel=False):
    if name not in cache:
        m = bpy.data.objects[name].data
        cache[name] = BVHTree.FromPolygons([v.co[:] for v in m.vertices], [p.vertices[:] for p in m.polygons])
    p, d = Vector(loc), Vector(d)
    while length > 0:
        q, _, i, t = cache[name].ray_cast(p, d, length)
        if q is None:
            return False
        if not ignore_steel:
            return True
        mesh = bpy.data.objects[name].data
        if mesh.materials[mesh.polygons[i].material_index].name != "HS|steel":
            return True
        p = q + d * 0.0005
        length -= t + 0.0005
    return False


bay = 78 / 19
checks = {}


def check(cat, key, val):
    checks.setdefault(cat, {})[key] = val


for tag, origin, sign, ys, stairs in [
    ("12", 20, -1, 0, [(6, False), (13, False)]),
    ("13", 0, 1, 16, [(6, True), (14, False)]),
]:
    for n, z in enumerate((0.0, 3.8, 7.3, 10.8, 14.3)):
        below = "B1" if n == 0 else str(n) + "F"
        low = "HS_" + tag + "栋_" + below + "_01_结构"
        above = "HS_" + tag + "栋_" + str(n + 1) + "F_01_结构"
        for idx, mirror in stairs:
            y = ys + sign * (6.6 if mirror else 4.4)
            x = origin + idx * bay
            hand = sign * (-1 if mirror else 1)

            def at(u, v, h):
                return (x + bay / 2 + hand * (u - bay / 2), ys + sign * (11 - v if mirror else v), z + h)

            label = f"{tag}/{idx}/{below}"
            sources = [above.replace("01_结构", p) for p in ["01_结构", "02_立面", "03_室内", "05_陈设"]]
            check(
                "right_void",
                label,
                all(not hit(low, at(u, v, 0.12), length=0.22) for u in (2.39, 3.61) for v in (2.5, 5.5, 8.6)),
            )
            check(
                "left_slab",
                label,
                all(
                    hit(low, at(u, v, 0.12), length=0.22)
                    for u in (0.55, 1.11, 1.62)
                    for v in (0.7, 2.5, 4.4, 5.5, 7.5, 8.71, 10.3)
                ),
            )
            check(
                "left_clear",
                label,
                all(
                    not hit(ob, at(u, 0.46, h), (0, hand, 0), 10.03)
                    for ob in sources
                    for u in (0.58, 1.11, 1.65)
                    for h in (0.09, 0.48, 1.12, 1.81, 2.04)
                ),
            )
            check(
                "left_tile",
                label,
                all(hit(above, at(1, v, 0.12), length=0.16) for v in (0.7, 2.5, 4.4, 5.5, 7.5, 8.71, 10.3)),
            )
            zh = (-3.6, 0.0, 3.8, 7.3, 10.8)[n] - z
            steps = low.replace("01_结构", "03_室内")
            for j in range(20):
                v = 2.2 + 0.27 * (j + 0.5) + (1.2 if j >= 10 else 0)
                h = zh * (19 - j) / 20 + 0.015
                check(
                    "straight_rise",
                    label + "/" + str(j + 1),
                    all(hit(steps, at(u, v, h + 0.011), length=0.022) for u in (2.45, 3.45)),
                )
                check(
                    "stair_headroom",
                    label + "/" + str(j + 1),
                    all(not hit(o, at(3.01, v, h + 0.026), (0, 0, 1), 2.02) for o in (steps, low, *sources)),
                )
            check("middle_rest", label, hit(steps, at(3, 5.5, zh * 0.5 + 0.033), length=0.035))

        if n >= 1:
            end, yy = (98, -1.85) if tag == "12" else (78, 17.65)
            check(
                "east_balcony",
                f"{tag}/{n + 1}",
                all(
                    hit(above, (end + dx, yy + dy, z + 0.20))
                    for dx, dy in ((0.45, 0.68), (0.86, -0.4), (1.3, 0.12))
                ),
            )
        if n <= 2:
            yy = -1.9 if tag == "12" else 25.2
            check("west_balcony", f"{tag}/{n + 1}", hit(above, (origin - 0.85, yy + 0.1, z + 0.2)))
for x in (65, 68, 79, 82, 83.5):
    check("lobby_slab", str(x), hit("HS_圆塔_1F_01_结构", (x, 8.18, 0.18)))
for cx, angles in [(78, (-62, -18, 18, 62)), (71, (160, 200))]:
    for a in angles:
        u, v = math.cos(math.radians(a)), math.sin(math.radians(a))
        p = (cx + 5.35 * u, 8 + 5.35 * v, 5.33)
        check(
            "tower_window",
            str(a),
            not any(hit("HS_圆塔_2F_" + part, p, (u, v, 0), 0.56) for part in ("02_立面", "03_室内"))
            and hit("HS_圆塔_2F_04_玻璃", p, (u, v, 0), 0.56),
        )
from collections import defaultdict

from mathutils import Matrix

doors = defaultdict(list)
sinks = defaultdict(list)
for o in objs:
    if o.get("role") == "hinged_door":
        doors[o["bay"]].append(o)
    if o.get("role") == "washbench":
        sinks[o["bay"]].append(o)
links = defaultdict(list)
machines = {o["bay"]: o for o in objs if o.get("role") == "laundry"}
clothes = [o for o in objs if "阳台晾晒" in o.get("scope", "")]
report["washing_machines"] = len(machines)


def mesh_bvh(o, xf):
    return BVHTree.FromPolygons(
        [xf @ v.co for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons]
    )


def fixed(o):
    if o.name not in cache:
        cache[o.name] = mesh_bvh(o, o.matrix_world)
    return cache[o.name]


report["door_angles_tested_degrees"] = list(range(0, 91, 5))
report["fixtures"] = dict(doors=sum(map(len, doors.values())), basins=sum(map(len, sinks.values())))
for tag, x0, stairs in [("12", 20, {6, 13}), ("13", 0, {6, 14})]:
    for n, z in enumerate((0.0, 3.8, 7.3, 10.8, 14.3)):
        first = [0, 0, 0, 3, 6][n]
        prefix = f"HS_{tag}栋_{n + 1}F_"
        for i in range(first, 19):
            if i in stairs:
                continue
            y = -10.8 if tag == "12" else 16.08 if i < 14 else 26.8
            x = x0 + i * bay
            key = f"{tag}/{n + 1}F/{i}"

            def scan(name, dx, h, ignore_steel=False):
                return hit(prefix + name, (x + dx, y - 0.53, z + h), (0, 1, 0), 1.06, ignore_steel)

            check(
                "clear_balcony_centers",
                key,
                all(
                    not scan(part, bay * frac, h, ignore_steel=h < 1.1)
                    for part in ("01_结构", "02_立面")
                    for h in (0.72, 1.4, 2.22)
                    for frac in [j / 100 for j in range(22, 79)]
                ),
            )
            check("party_wall_edges", key, all(scan("01_结构", dx, 1.7) for dx in (0, bay)))
            check(
                "rail_across_opening",
                key,
                all(scan("02_立面", bay * frac, 1.08 * 0.95) for frac in (0.25, 0.5, 0.75)),
            )
            wall = -8.5 if tag == "12" else (17.5 if i < 14 else 24.5)
            outward = -1 if tag == "12" or i < 14 else 1
            cx = x + bay / 2

            def wall_hit(label, dx, h):
                return hit(prefix + label, (cx + dx, wall + 0.29 * outward, z + h), (0, -outward, 0), 0.58)

            for sign, side_label in ((-1, "left_window"), (1, "right_window")):
                check(
                    side_label,
                    key,
                    all(
                        wall_hit("04_玻璃", sign * p, h) and not wall_hit("02_立面", sign * p, h)
                        for p in (0.78, 1.06, 1.35, 1.65)
                        for h in (1.12, 1.72, 2.24)
                    )
                    and all(wall_hit("02_立面", sign * dx, 1.36) for dx in (0.59, 1.86))
                    and wall_hit("02_立面", sign * 1.21, 0.67),
                )
            check(
                "one_centered_hinged_leaf",
                key,
                len(doors[key]) == 1
                and abs(doors[key][0].location.x + 0.44 * outward - cx) < 0.001
                and all(not wall_hit("02_立面", dx, h) for dx in (-0.409, 0, 0.409) for h in (0.20, 1.88))
                and all(wall_hit("02_立面", dx, 1.3) for dx in (-0.47, 0.47)),
            )
            check("one_washbench", key, len(sinks[key]) == 1)
            if not doors[key] or not sinks[key]:
                continue
            door, sink = doors[key][0], sinks[key][0]
            wx, wy, wz = sink.location
            # 台板覆盖两端和中间，台底到楼面不设立柱与柜体
            side = sink["side"]
            bench = fixed(sink)
            check(
                "floating_slab",
                key,
                abs(wz - z - 0.024) < 0.001
                and all(
                    bench.ray_cast(Vector((wx - side * 0.39, wy + dy, wz + 0.34)), Vector((0, 0, -1)), 0.28)[
                        0
                    ]
                    is None
                    for dy in (-0.21, 0, 0.21)
                )
                and all(
                    bench.ray_cast(
                        Vector((wx - side * 0.53, wy + fraction * sink["length_m"], wz + 0.88)),
                        Vector((0, 0, -1)),
                        0.075,
                    )[0]
                    is not None
                    for fraction in (-0.476, 0, 0.476)
                )
                and all(
                    not hit(prefix + part, (wx - side * 0.36, wy + t, wz + 0.28), length=0.25)
                    for t in (-0.34, 0, 0.34)
                    for part in ("01_结构", "02_立面", "05_陈设")
                ),
            )
            if sink["paired"]:
                links[(tag, n, sink["edge"])].append(sink)
            # 每隔五度测试门扇及双面把手，对原始静态网格、平洗台、洗衣机及开门范围的晾衣进行三角形相交检测。
            obstacles = [
                fixed(bpy.data.objects[prefix + part])
                for part in ("01_结构", "02_立面", "03_室内", "04_玻璃", "05_陈设")
                if bpy.data.objects.get(prefix + part)
            ]
            obstacles.append(bench)
            if key in machines:
                obstacles.append(fixed(machines[key]))
            for o in clothes:
                if (
                    abs(o.location.x - cx) < 1.08
                    and abs(o.location.y - wall) < 1.51
                    and z + 2.51 < o.location.z < z + 3.35
                ):
                    obstacles.append(fixed(o))
            check(
                "flat_tiled_deck",
                key,
                all(
                    (lambda p: p is not None and 0.806 < p.z - wz < 0.821)(
                        bench.ray_cast(Vector((wx - side * d, wy + t, wz + 0.875)), Vector((0, 0, -1)), 0.11)[
                            0
                        ]
                    )
                    for d in (0.23, 0.35, 0.50)
                    for t in (-0.24, 0, 0.24)
                ),
            )
            check(
                "opens_to_balcony",
                key,
                abs(door.location.y - wall - 0.144 * outward) < 0.001
                and abs(door.rotation_euler.z - door["closed_angle"] - math.radians(door["open_degrees"]))
                < 0.001
                and (Matrix.Rotation(door["open_rotation_z"], 4, "Z") @ Vector((0.87, 0, 0))).y * outward
                > 0.869,
            )
            ok = True
            for angle in report["door_angles_tested_degrees"]:
                transform = Matrix.Translation(door.location) @ Matrix.Rotation(
                    door["closed_angle"] + math.radians(angle), 4, "Z"
                )
                leaf = mesh_bvh(door, transform)
                if any(leaf.overlap(other) for other in obstacles):
                    ok = False
                    print("overlap", key, angle, [j for j, bvh in enumerate(obstacles) if leaf.overlap(bvh)])
                    break
            check("outward_swing_clear", key, ok)
for (tag, n, e), pair in links.items():
    name = f"HS_{tag}栋_{n + 1}F_02_立面"
    pair.sort(key=lambda a: a.location.x)
    hit(name, (0, 0, 0))

    def contact(sink):
        p = sink.location + Vector((-0.12 * sink["side"], 0, 1.28))
        q = cache[name].ray_cast(p, Vector((sink["side"], 0, 0)), 0.20)[0]
        return q is not None and abs(q.x - sink.location.x) < 0.002

    check(
        "mirrored_thin_wall",
        f"{tag}/{n + 1}F/{e}",
        len(pair) == 2
        and pair[0]["side"] == 1
        and pair[1]["side"] == -1
        and (pair[1].location - pair[0].location - Vector((0.12, 0, 0))).length < 0.002
        and all(contact(o) for o in pair),
    )
report["fixtures"]["thin_wall_pairs"] = len(links)
report["fixtures"]["single_ends"] = sum(not o["paired"] for group in sinks.values() for o in group)
for x in (21.0, 23.4, 25.9, 28.6, 30.0, 31.9):
    check(
        "open_gallery",
        str(x),
        not hit("HS_12栋_B1_01_结构", (x, 0.42, -2.18), (0, -1, 0), 1.76)
        and hit("HS_12栋_B1_01_结构", (x, -0.68, -3.4)),
    )
for x in (23.94, 28.95):
    check("B1_openings", str(x), not hit("HS_12栋_B1_内院底廊_02_立面", (x, -1.77, -2.42), (0, -1, 0), 0.68))
for y in (7.81, 8.22, 8.70, 9.15):
    check(
        "open_drying_area",
        str(y),
        not hit("HS_圆塔_B1_01_结构", (62.85, y, -2.35), (1, 0, 0), 4.0)
        and hit("HS_圆塔_B1_01_结构", (64.35, y, -3.42)),
    )
for x, z in [(62.83, -3.725), (63.09, -3.58)]:
    check("curved_steps", str(x), hit("HS_圆塔_B1_架空晾晒区_05_陈设", (x, 8, z + 0.017), length=0.03))


# Verify measured envelope on the saved, deformed mesh in world metres.
from math import sqrt

radius = 0.5 * (bay**2 / 0.205 + 0.205)
for tag, x0, stairs in [("12", 20, {6, 13}), ("13", 0, {6, 14})]:
    for n, z in enumerate((0.0, 3.8, 7.3, 10.8, 14.3)):
        first = [0, 0, 0, 3, 6][n]
        level = str(n + 1) + "F"
        below = "B1" if not n else str(n) + "F"
        for i in range(first, 19):
            if i in stairs:
                continue
            out = 1 if tag == "13" and i >= 15 else -1
            y = -10.8 if tag == "12" else (26.8 if i >= 15 else 16.08)
            key = f"{tag}/{level}/{i}"
            sink = sinks[key][0]
            edge = sink["edge"]

            def offset(u):
                a = bay if sink["paired"] else bay / 2
                axis = edge if sink["paired"] else i + 0.5
                return sqrt(radius**2 - ((u - axis) * bay) ** 2) - sqrt(radius**2 - a**2)

            def cross(which, f, expected, h, idx):
                name = "HS_" + tag + "栋_" + which + "_" + idx
                pt = (x0 + bay * (i + f), expected + out * 0.14, h)
                hit(name, pt, (0, -out, 0), 0.235)
                q = cache[name].ray_cast(Vector(pt), Vector((0, -out, 0)), 0.235)[0]
                return q and abs(q.y - expected) < 0.0025

            check(
                "curve_handrail",
                key,
                all(
                    cross(level, f, y + out * (0.137 + offset(i + f)), z + 1.026, "02_立面")
                    for f in (0.237, 0.5, 0.763)
                ),
            )
            rim = 16 if tag == "13" and i < 14 else -11 if tag == "12" else 27
            check(
                "curve_fascia",
                key,
                all(
                    cross(below, f, rim + out * (width + offset(i + f)), z - d, "02_立面")
                    for f in (0.15, 0.375, 0.5, 0.625, 0.85)
                    for d, width in ((0.14, 0.31), (0.34, 0.282), (0.5, 0.31))
                ),
            )
            check(
                "curved_floor_finish",
                key,
                all(
                    hit(
                        "HS_" + tag + "栋_" + level + "_01_结构",
                        (x0 + bay * (i + f), y + out * (offset(i + f) - 0.10), z + 0.06),
                        length=0.045,
                    )
                    for f in (0.25, 0.5, 0.75)
                ),
            )


check("fixtures", "doors", report["fixtures"]["doors"] == 152)
check("fixtures", "washbenches", report["fixtures"]["basins"] == 152)
check("assets", "textures", not report["missing_textures"])
print("Fixtures:", report["fixtures"])
print("Triangles with instances:", sum(len(o.data.loops) - 2 * len(o.data.polygons) for o in objs))
failed = {k: [p for p, ok in v.items() if not ok] for k, v in checks.items() if not all(v.values())}
print("Probes:", sum(len(v) for v in checks.values()), "Failures:", {k: len(v) for k, v in failed.items()})
print("Meshes:", len(objs), "Polygons with instances:", report["raw_polygons_including_instances"])
if failed:
    raise ValueError({k: v[:2] for k, v in failed.items()})
