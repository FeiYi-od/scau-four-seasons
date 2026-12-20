# SPDX-License-Identifier: GPL-3.0-only
"""校准轴网和进深，保留圆塔及楼梯间宽度。"""

import bpy
import numpy as np
import bmesh

oldbay = 78 / 19
stairs = {"12": (6, 13), "13": (6, 14)}
skirting_gap = 3.40
skirting_thickness = 0.008
clear = skirting_gap + 2 * skirting_thickness
shift = (clear - 3.20) / 2
partition = 0.12
step = clear + partition


def widths(tag):
    return [oldbay if j in stairs[tag] else step for j in range(19)]


def boundary(tag, i):
    return origins[tag] + sum(widths(tag)[:i])


def centre(tag, i):
    return boundary(tag, i) + widths(tag)[i] / 2


# Preserve door sizes, centre line and jambs, and the last 12 cm near demising walls.
# Width change is taken in the side lights, facade panels and rails.
dist = [0, 0.53, 0.68, 1.74, oldbay / 2 - 0.12, oldbay / 2]
target = [0, 0.53, 0.68, 1.424 + shift, step / 2 - 0.12, step / 2]


def signed(u):
    return np.sign(u) * np.interp(abs(u), dist, target)


anchor = 71 - 0.34
origins = {
    "13": 78 - sum(widths("13")),
    "12": anchor - sum(widths("12")[:12]) - step / 2 - signed(anchor - (20 + 12.5 * oldbay)),
}
tables = {}
for tag in stairs:
    before = []
    after = []
    for i in range(19):
        c = (20 if tag == "12" else 0) + (i + 0.5) * oldbay
        for sign in (-1, 1):
            for u, v in zip(dist, target):
                before.append(c + sign * u)
                after.append(centre(tag, i) + sign * (u if i in stairs[tag] else v))
    pairs = sorted(zip(before, after))
    tables[tag] = tuple(zip(*pairs))
    print("GRID", tag, origins[tag], boundary(tag, 19), sum(widths(tag)), flush=True)


def project(x, tag):
    a, b = tables[tag]
    return np.interp(x, a, b) + np.minimum(x - a[0], 0) + np.maximum(x - a[-1], 0)


def move_x(x, tag, y, rail=False):
    mapped = project(x, tag)
    if tag == "13" and rail:
        # Last guard before the tower must meet the original column tangent at 70.66.
        x0 = 16 * oldbay
        mask = (abs(y - 16) < 0.065) & (x >= x0 - 0.055) & (x <= 70.83)
        mapped = np.where(
            mask,
            np.interp(x, [x0 - 0.055, 70.66, 70.83], [boundary(tag, 16) - 0.055, 70.66, 70.83]),
            mapped,
        )
    return mapped


def grid(s):
    count = 0
    for ob in s.objects:
        scope = ob.get("scope", "")
        tag = scope[:2]
        if tag not in stairs:
            # Only move building-mounted lights, leaving courtyard lamps alone.
            if ob.type == "LIGHT" and ob.data.type != "SUN":
                if ob.location.y < -0.01:
                    ob.location.x = project(ob.location.x, "12")
                if ob.location.y > 16.01:
                    ob.location.x = project(ob.location.x, "13")
            continue
        if ob.type != "MESH":
            continue
        if ob.location.length > 0.001 or ob.data.users > 1:
            x, y, _ = ob.location
            ob.location.x = float(move_x(x, tag, y, "地脚螺栓" in ob.name))
            continue
        me = ob.data
        v = np.empty(len(me.vertices) * 3, dtype=np.float32)
        me.vertices.foreach_get("co", v)
        x, y, z = v.reshape(-1, 3).T
        nx = move_x(x, tag, y, "_02_立面" in ob.name)
        if scope == tag + "栋":
            # The full-height contact columns belong to the tangent of the unchanged round tower.
            nx = np.where((abs(x - 71) < 0.37) & (abs(y - (0 if tag == "12" else 16)) < 0.37), x, nx)
        if "_01_结构" in ob.name:
            # Extend edge strips of tiled floors to the new inner face without stretching jambs.
            base = 20 if tag == "12" else 0
            off = (x - base + oldbay * 0.5) % oldbay - oldbay * 0.5
            slots = [i for i, mt in enumerate(me.materials) if mt.name == "HS|room_floor"]
            if slots:
                idx = np.array(
                    [
                        p.vertices[:]
                        for p in me.polygons
                        if p.material_index in slots and len(p.vertices) == 4
                    ],
                    dtype="int32",
                ).ravel()
                if tag == "13":
                    atWall = np.unique(idx[(abs(y[idx] - 26.042) < 0.0001) & (x[idx] < 14 * oldbay)])
                    y[atWall] = 26.071
                idx = np.unique(idx[abs(abs(off[idx]) - 0.07) < 0.0001])
                nx[idx] -= 0.01 * np.sign(off[idx])
            # Stepback column toes may not intrude into a room.
            if any(f in ob.name for f in ("_4F_", "_5F_")):
                i = 3 if "_4F_" in ob.name else 6
                left = boundary(tag, i)
                out = (
                    (x > base + i * oldbay + 0.31)
                    & (x < base + i * oldbay + 0.36)
                    & (abs(y - (-2 if tag == "12" else 26.292)) < 0.24)
                )
                nx = np.where(out, left + 0.06, nx)
        x[:] = nx
        me.vertices.foreach_set("co", v)
        me.update()
        count += 1
    bpy.context.view_layer.update()
    print("Rebayed mesh count", count)


EXT = 8.45 - 6.158


# In the deeper part of 13 the second metre is outside the corridor wall.
def stretch(x, y, is_block):
    v = np.where(y < 0, -y, y - 16)
    t = np.where(v > 5.60, EXT, 0.0)
    if is_block:
        west = (y > 16) & (x < 14 * oldbay - 0.05) & (v > 5.60) & (v < 9.56)
        # keep both flights rigid, reserving the increase for the intermediate rest
        # From the outer landing to the rail, add the same 1 m as for the gallery.
        t = np.where(west, EXT - 1, t)
    return np.where(y < 0, -t, t)


def recenter(o, x, y, doors):
    # Only opening jambs, windows and matching fittings. Perimeter piers stay put.
    name = o.name.split("_")
    if len(name) < 4 or name[1] not in ["12栋", "13栋"] or name[2] not in ["1F", "2F", "3F", "4F", "5F"]:
        return
    if name[3] not in ["02", "03", "04", "05"]:
        return
    tag = name[1][:2]
    start = 20 if tag == "12" else 0
    i = np.floor((x - start) / oldbay).astype(int)
    u = x - start - i * oldbay
    yd = -2.1 if tag == "12" else np.where(i >= 15, 18.1, 24.9)
    valid = np.isin(i, [int(k.split("/")[2]) for k in doors if k.startswith(tag + "/" + name[2] + "/")])
    if name[3] == "05":
        mask = valid & (u > 1.69) & (u < 2.72) & (np.abs(y - yd) < 0.136)
    else:
        mask = valid & (u > 1.105) & (u < 3.903) & (np.abs(y - yd) < (0.68 if name[3] == "04" else 0.20))
    x[mask] -= 2.48 - oldbay / 2


def expand(s, doors):
    for o in s.objects:
        scope = o.get("scope", "")
        block = scope.startswith(("12栋", "13栋"))
        if o.type == "CAMERA" or (o.type == "LIGHT" and o.data.type == "SUN"):
            continue
        if o.type == "MESH" and o.location.length < 0.00001 and o.data.users == 1:
            me = o.data
            a = np.empty(3 * len(me.vertices), np.float32)
            me.vertices.foreach_get("co", a)
            x, y, z = a.reshape(-1, 3).T
            if "乔木" in scope or (not scope and np.ptp(y) < 12):
                dy = stretch(x.mean(), y.mean(), False) if len(y) else 0
                if dy:
                    o.location.y += float(dy)
                continue
            if block:
                recenter(o, x, y, doors)
            y += stretch(x, y, block)
            me.vertices.foreach_set("co", a)
            me.update()
        else:
            x, y, z = o.location
            o.location.y += float(stretch(x, y, block))
            if block and o.type == "MESH":
                tag = scope[:2]
                u = (x - (20 if tag == "12" else 0)) % oldbay
                if 2.39 < u < 2.56 and min(abs(y - t) for t in [-2.068, 18.068, 24.932]) < 0.02:
                    o.location.x -= 2.48 - oldbay / 2
    bpy.context.view_layer.update()


# Cut a localized recess through the finish and into the upper 103 mm of slab.
# Split only horizontal faces above a squat pan. Do not modify any stair void.
def pockets(s, rows):
    total = [0, 0]
    for ob in s.objects:
        if not ob.name.startswith(("HS_12栋_", "HS_13栋_")) or "_01_结构" not in ob.name:
            continue
        tag = ob.name[3:5]
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        lo = [a for a in rows if a["bay"].startswith(tag + "/")]
        for f in list(bm.faces):
            if len(f.verts) != 4 or abs(f.normal.z) < 0.999:
                continue
            name = ob.data.materials[f.material_index].name
            if name not in ("HS|room_floor", "HS|plaster"):
                continue
            finish = name == "HS|room_floor"
            vs = [p.co[:] for p in f.verts]
            x0, y0, z = map(min, zip(*vs))
            x1, y1, _ = map(max, zip(*vs))
            if x1 - x0 < 0.0001 or y1 - y0 < 1:
                continue
            # The balcony generator sliced the structural sheets into narrow strips at each balcony arc.
            # Clip only strips covering the recess, retaining their original ends.
            for a in lo:
                if abs(z - (a["z"] - (0.012 if not finish or f.normal.z < 0 else 0))) > 0.0001:
                    continue
                if not finish and f.normal.z < 0:
                    continue
                cx = a["x"] + a["d"] * (1.092 + shift)
                cy = a["y"] + a["d"] * 0.5955
                x = max(cx - 0.234, x0)
                X = min(cx + 0.234, x1)
                y = cy - 0.3065
                Y = cy + 0.3065
                if X - x < 1e-6 or not y0 < y < Y < y1:
                    continue
                total[int(finish)] += (X - x) / 0.468

                def poly(points):
                    if len(points) < 3:
                        return
                    face = bm.faces.new([bm.verts.new(p) for p in points])
                    face.material_index = f.material_index

                inner = vs
                for dim, cut, orient in [(0, x, 1), (0, X, -1), (1, y, 1), (1, Y, -1)]:
                    outer = []
                    keep = []
                    for i, p in enumerate(inner):
                        q = inner[i - 1]
                        dp = (p[dim] - cut) * orient
                        dq = (q[dim] - cut) * orient
                        if dp * dq < 0:
                            cross = tuple(p[j] + dp / (dp - dq) * (q[j] - p[j]) for j in range(3))
                            keep.append(cross)
                            outer.append(cross)
                        if dp >= 0:
                            keep.append(p)
                        if dp <= 0:
                            outer.append(p)
                    poly(outer)
                    inner = keep
                if f.normal.z > 0:
                    bottom = z - (0.012 if finish else 0.104)
                    if not finish:
                        poly([(u, v, bottom) for u, v, _ in inner])
                    ps = [(x, y), (X, y), (X, Y), (x, Y)]
                    for j, (u, v) in enumerate(zip(ps, ps[1:] + ps[:1])):
                        if j == 1 and X < cx + 0.234 - 1e-6 or j == 3 and x > cx - 0.234 + 1e-6:
                            continue
                        poly([(*u, z), (*v, z), (*v, bottom), (*u, bottom)])
                bm.faces.remove(f)
                break
        bm.normal_update()
        uv = bm.loops.layers.uv.active
        if uv:
            for f in bm.faces:
                if abs(f.normal.z) > 0.999 and ob.data.materials[f.material_index].name in (
                    "HS|room_floor",
                    "HS|floor_tile",
                    "HS|plaster",
                ):
                    for lp in f.loops:
                        p = lp.vert.co
                        lp[uv].uv = (p.x, p.y)
        bm.to_mesh(ob.data)
        bm.free()
        ob.data.update()
    assert abs(total[0] - 152) < 0.0001 and abs(total[1] - 304) < 0.0001, total
    print("SLAB + FINISH pockets", total, flush=True)


def fit_door_and_tiles(scene, rows):
    """按关门后两块门芯的室内面校准。墙、固定框和阳台铰轴不动。"""
    tile = 0.50
    gap = 17.5 * tile
    # 局部原点在入户墙内沿，+Y 朝阳台。door_unit 门板厚 45 mm。
    # 阳台门的室内面距合页轴 24 mm 加半块 22 mm 厚的下门芯。
    old_entry = -0.121 + 0.045 / 2
    balcony_face = 8.715 - 0.024 - 0.022 / 2
    entry = balcony_face - gap
    (brick,) = (n for n in bpy.data.materials["HS|room_floor"].node_tree.nodes if n.type == "TEX_BRICK")
    for name in ("Brick Width", "Row Height"):
        brick.inputs[name].default_value = tile
    for prefix in sorted({r["bay"][:5] for r in rows}):
        tag, level = prefix.split("/")
        units = [r for r in rows if r["bay"].startswith(prefix + "/")]
        label = f"HS_{tag}栋_{level}_"
        facade = scene.objects[label + "02_立面"].data
        coords = np.empty(3 * len(facade.vertices), np.float32)
        facade.vertices.foreach_get("co", coords)
        x, y, z = coords.reshape(-1, 3).T
        for r in units:
            # 两侧门框起于 ±460 mm。只移动框内门板、包边、锁、把手和合页。
            mask = (
                (abs(x - r["x"]) < 0.459)
                & (abs(y - r["y"] + 0.121 * r["d"]) < 0.12)
                & (z > r["z"] - 0.01)
                & (z < r["z"] + 2.006)
            )
            assert np.count_nonzero(mask) == 72, (r["bay"], np.count_nonzero(mask))
            y[mask] += (entry - old_entry) * r["d"]
            r.update(door_gap=gap, tile_size=tile)
        facade.vertices.foreach_set("co", coords)
        facade.update()
        # 砖缝随入户门起排，反向户型也从入户侧起算。保留卫浴小砖。
        floor = scene.objects[label + "01_结构"].data
        uv = floor.uv_layers.active.data
        for f in floor.polygons:
            if floor.materials[f.material_index].name != "HS|room_floor" or f.normal.z < 0.999:
                continue
            cx = f.center.x
            r = min(units, key=lambda a: abs(cx - a["x"]))
            for i in f.loop_indices:
                p = floor.vertices[floor.loops[i].vertex_index].co
                uv[i].uv = (p.x - r["x"] + tile / 2, (p.y - r["y"]) * r["d"] - entry)
        floor.update()
    scene["HS17_measured_door_gap_m"] = gap
    scene["HS17_room_tile_m"] = tile
    scene["HS17_note"] = (
        "Skirting gap 3.400 m. Closed panel gap 8.750 m (17.5 x 0.50 m). Interior layout 3.416 x 8.45 x 2.95 m."
    )
    bpy.context.view_layer.update()
