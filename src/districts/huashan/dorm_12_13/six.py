# SPDX-License-Identifier: GPL-3.0-only
"""在独立楼栋的副本中校准开间并安装六人间，保留原场景文件。"""

import json
import math
import random
import sys
import bpy
from collections import Counter
from pathlib import Path
from mathutils import Vector

if not bpy.app.background or not bpy.data.filepath:
    raise SystemExit("请在 Blender 后台加载 build.py 生成的楼栋")
target = Path(bpy.data.filepath).with_name("huashan-12-13-six.blend")
if target.exists():
    raise FileExistsError(target)
sys.path.insert(0, str(Path(__file__).resolve().parent))
import six_furniture as r
from six_shell import (
    shift,
    skirting_gap,
    clear,
    step,
    partition,
    skirting_thickness,
    centre,
    boundary,
    origins,
    widths,
    expand,
    grid,
    pockets,
    EXT,
    oldbay as bay,
)

beds = ("L1", "L2", "L3", "R1", "R2", "R3")
rates = (45, 45, 10)


def draw(rng):
    # 先按间抽取全开放、全包厢或混合，再确定各床朝向。
    kind = rng.choices(("A", "B", "C"), weights=rates)[0]
    n = 0 if kind == "A" else 6 if kind == "B" else rng.choices([1, 2, 3, 4, 5], weights=[3, 2, 1, 2, 3])[0]
    nooks = set(rng.sample(beds, n))
    return {key: (1 if key in nooks else 3) + rng.randrange(2) for key in beds}


bpy.context.preferences.view.language = "en_US"
bpy.context.preferences.view.use_translate_new_dataname = False
s = bpy.context.scene
r.build()
seed = 121306
bank = {}

doors = {o["bay"]: o for o in s.objects if o.get("role") == "hinged_door"}
assert len(doors) == 152 and set(doors) == {o["bay"] for o in s.objects if o.get("role") == "washbench"}
assert "HS17 | Six beds" not in bpy.data.collections
base = sum(len(m.loop_triangles) for m in bpy.data.meshes)
expand(s, doors)
grid(s)


def material(m):
    c = r.color(m)
    mat = bpy.data.materials.new(m)
    mat.diffuse_color = (*c, 1.0)
    mat.use_nodes = True
    tree = mat.node_tree
    ns = tree.nodes
    link = tree.links.new
    bs = ns["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (*c, 1)
    bs.inputs["Roughness"].default_value = {
        "mirror": 0.14,
        "steel": 0.30,
        "chrome": 0.205,
        "lamp": 0.45,
        "blue": 0.39,
        "chair": 0.38,
        "ivory": 0.37,
        "floor": 0.36,
        "tile": 0.25,
        "mosaic": 0.31,
        "bath": 0.34,
        "wall": 0.82,
        "wood": 0.39,
        "desk": 0.33,
    }.get(m, 0.53)
    if m in ("mirror", "chrome", "steel", "bronze", "tap"):
        bs.inputs["Metallic"].default_value = 1 if m == "mirror" else 0.8
    if m in ("lamp", "indicator"):
        bs.inputs["Emission Color"].default_value = (
            (1.0, 0.962, 0.886, 1.0) if m == "lamp" else (0.55, 0.96, 0.83, 1.0)
        )
        bs.inputs["Emission Strength"].default_value = 4.2 if m == "lamp" else 1.1

    def node(typ, x, y):
        o = ns.new("ShaderNode" + typ)
        o.location = (x, y)
        return o

    if m in ("glass", "frost"):
        bs.inputs["Transmission Weight"].default_value = 1
        bs.inputs["Roughness"].default_value = 0.06 if m == "glass" else 0.39
        bs.inputs["IOR"].default_value = 1.44
        tr = node("BsdfTransparent", 0, -280)
        tr.inputs[0].default_value = (0.88, 0.95, 1.0, 1.0)
        mix = node("MixShader", 320, 8)
        mix.inputs[0].default_value = 0.78 if m == "glass" else 0.34
        link(bs.outputs[0], mix.inputs[1])
        link(tr.outputs[0], mix.inputs[2])
        link(mix.outputs[0], ns["Material Output"].inputs[0])
        ns["Material Output"].location = (560, 0)
        return mat
    grid = {
        "floor": (0.6, 0.6, 0.00145),
        "terrace": (0.30, 0.30, 0.0017),
        "bath": (0.2, 0.3, 0.00175),
        "wet": (0.10, 0.10, 0.00108),
        "pink": (0.046, 0.093, 0.0017),
        "mosaic": (0.046, 0.093, 0.00165),
    }
    wood = m == "desk" or m.startswith("pine") or m == "ash"
    if m in grid or wood or m in ("blue", "ivory", "wall", "chair", "tile"):
        pos = node("NewGeometry", -1390, 0)
        coord = pos.outputs["Position"]
        if wood:
            vm = node("VectorMath", -1110, -400)
            vm.operation = "MULTIPLY"
            vm.inputs[1].default_value = (42, 2.4, 16) if m == "desk" else (2.8, 58, 13)
            if m == "ash":
                vm.inputs[1].default_value = (42, 13, 2.9)
            link(coord, vm.inputs[0])
            co = vm.outputs[0]
        else:
            co = coord
        tx = node("TexNoise", -875, -426)
        link(co, tx.inputs["Vector"])
        tx.inputs["Scale"].default_value = 2.4 if wood else (24 if m in grid or m == "wall" else 170)
        tx.inputs["Detail"].default_value = 4.0
        tx.inputs["Roughness"].default_value = 0.67
        ramp = node("ValToRGB", -625, -397)
        link(tx.outputs[0], ramp.inputs[0])
        change = 0.29 if wood else (0.064 if m == "wall" else 0.097 if m in grid else 0.034)
        for k, t in enumerate(ramp.color_ramp.elements):
            t.position = 0.245 + 0.515 * k
            t.color = (*(v * (1 + (k * 2 - 1) * change) for v in c), 1.0)
        base = ramp.outputs[0]
        height = tx.outputs[0]
        if m in grid:
            w, h, j = grid[m]
            norm = node("VectorMath", -1160, 310)
            norm.operation = "ABSOLUTE"
            link(pos.outputs["True Normal"], norm.inputs[0])
            sp = node("SeparateXYZ", -1150, 40)
            link(coord, sp.inputs[0])
            vm = node("VectorMath", -939, 210)
            vm.operation = "SCALE"
            link(norm.outputs[0], vm.inputs[0])
            link(sp.outputs["Y"], vm.inputs["Scale"])
            add = node("VectorMath", -755, 230)
            add.operation = "ADD"
            link(coord, add.inputs[0])
            link(vm.outputs[0], add.inputs[1])
            xy = node("SeparateXYZ", -539, 425)
            link(add.outputs[0], xy.inputs[0])
            uv = node("CombineXYZ", -530, 203)
            link(xy.outputs[0], uv.inputs[0])
            link(xy.outputs[2], uv.inputs[1])
            br = node("TexBrick", -324, 307)
            link(uv.outputs[0], br.inputs[0])
            br.offset = 0
            br.inputs["Scale"].default_value = 1
            br.inputs["Brick Width"].default_value = w
            br.inputs["Row Height"].default_value = h
            br.inputs["Mortar Size"].default_value = j
            br.inputs["Mortar Smooth"].default_value = 0.63
            link(base, br.inputs["Color1"])
            br.inputs["Color2"].default_value = (*(a * 0.94 for a in c), 1)
            br.inputs["Mortar"].default_value = (
                *(a * (0.48 if m not in ("pink", "mosaic") else 0.44) for a in c),
                1,
            )
            base = br.outputs["Color"]
            height = br.outputs["Fac"]
        bump = node("Bump", -209, -179)
        link(height, bump.inputs["Height"])
        bump.inputs["Strength"].default_value = 0.29 if m in grid else 0.132
        bump.inputs["Distance"].default_value = 0.0022 if m in grid else 0.00042
        bump.invert = m in grid
        link(bump.outputs[0], bs.inputs["Normal"])
        link(base, bs.inputs["Base Color"])
    return mat


mats = {m: material(m) for m in r.P}
for key, mat in mats.items():
    mat.name = "HS17 | " + key


def col(parent, name):
    c = bpy.data.collections.new(name)
    parent.children.link(c)
    return c


main = col(s.collection, "HS17 | Six beds")
floors = {}


def mesh(label, groups):
    verts = []
    faces = []
    inds = []
    smooth = []
    keys = []
    for k, func in groups:
        for v, ff, mat, b, l in r.G[k]:
            if (k.startswith("Entry") or k in ("WC", "Shower")) and min(p[1] for p in v) < -0.00001:
                continue
            if k == "LightFittings" and (min(p[1] for p in v) < 2.36 or max(p[1] for p in v) > 8.45):
                continue
            if mat not in keys:
                keys.append(mat)
            idx = len(verts)
            verts.extend(func(p) for p in v)
            faces.extend(tuple(idx + j for j in f) for f in ff)
            inds.extend([keys.index(mat)] * len(ff))
            smooth.extend(i < l for i in range(len(ff)))
    me = bpy.data.meshes.new("HS17 | " + label)
    me.from_pydata(verts, [], faces)
    for k in keys:
        me.materials.append(mats[k])
    me.polygons.foreach_set("material_index", inds)
    me.polygons.foreach_set("use_smooth", smooth)
    me.update()
    assert not me.validate()
    bank[label] = me
    return me


def station(k, mode):
    def transform(p):
        x, y, z = r.world_point(k, p, mode)
        return x, y - 3.375, z

    return k, transform


mesh("Loft", [station("L1_" + k, 3) for k in ["Bunk", "Ladder"]])
for mode in range(1, 5):
    for k in ["Study", "Chair", "Locker"]:
        mesh(k + str(mode), [station("L1_" + k, mode)])
# Keep the same furniture and service assemblies. Set out from the measured skirting faces.
r.group("Lining")
for sign in (-1, 1):
    r.localbox(sign, skirting_gap / 2, clear / 2, 2.36, 8.45, 0, 0.079, "edge")
r.group("WetTiles")
for v, f, k, b, n in r.G["EntryFloor"]:
    if k == "wet":
        r.G["WetTiles"].append(([(x, y, 0.00014 if z == 0 else 0.00002) for x, y, z in v], f, k, b, n))


def service_side(p):
    x, y, z = p
    return (x + math.copysign(shift, x), y, z)


mesh(
    "Service",
    [
        (k, (lambda p: p) if k == "Lining" else service_side)
        for k in (
            "Lining",
            "EntryShell",
            "EntryFrame",
            "BathFrame",
            "BathDoor",
            "WCDoor",
            "EntryShelves",
            "WetTiles",
            "Shower",
            "WC",
        )
    ],
)
r.group("Soffit")
r.slab(-clear / 2, clear / 2, 0, 8.45, 2.95, 2.993, "wall")
mesh("Soffit", [("Soffit", lambda p: p)])
mesh(
    "Overhead",
    [(k, lambda p: (p[0], p[1] - 2.36, p[2] - 2.95)) for k in ("AirConditioner", "LightFittings")],
)


def put(c, name, data, parent, xyz=(0, 0, 0), rev=False):
    obj = bpy.data.objects.new(name, data)
    c.objects.link(obj)
    obj.parent = parent
    obj.location = xyz
    if rev:
        obj.rotation_euler.z = math.pi
    if not data:
        obj.empty_display_size = 0.06
    return obj


rows = []
for key in sorted(doors, key=lambda v: tuple(int(t.rstrip("F")) for t in v.split("/"))):
    tag, level, i = key.split("/")
    i = int(i)
    if (tag, level) not in floors:
        floors[tag, level] = col(main, "HS17 | " + tag + "栋 " + level)
    c = floors[tag, level]
    layout = draw(random.Random(f"Huashan14|{seed}|{key}"))
    code = "".join(str(layout[k]) for k in beds)
    n = sum(m <= 2 for m in layout.values())
    kind = "open" if not n else "booth" if n == 6 else "mixed"
    d = 1 if tag == "13" and i >= 15 else -1
    x = centre(tag, i)
    y = -2.221 if tag == "12" else 18.221 if d == 1 else 26.071
    depth = 8.45
    door = doors[key]
    z = door.location.z + 0.012
    assert (
        abs(abs(x - door.location.x) - 0.44) < 0.01
        and abs(y + d * (depth + 0.261) - door.location.y) < 0.01
    ), key
    front = 2.36
    pitch = 2.03
    label = "HS17 " + key
    unit = put(c, label, None, None, (x, y, z), rev=d < 0)
    unit["bay"] = key
    unit["code"] = code
    unit["kind"] = kind
    unit["seed"] = seed
    put(c, label + " entry", bank["Service"], unit)
    put(c, label + " ceiling", bank["Overhead"], unit, (0, front, 2.95))
    put(c, label + " soffit", bank["Soffit"], unit)
    for bed, m in layout.items():
        pos = (-shift if bed[0] == "L" else shift, front + (int(bed[1]) - 0.5) * pitch, 0)
        for part in ("Loft", "Study", "Chair", "Locker"):
            me = bank[part if part == "Loft" else part + str(m)]
            o = put(c, label + " " + bed + " " + part, me, unit, pos, rev=bed[0] == "R")
            o["slot"] = bed
            o["mode"] = m
    rows.append(
        dict(
            bay=key,
            kind=kind,
            code=code,
            booths=n,
            x=x,
            y=y,
            z=z,
            d=d,
            front=front,
            pitch=pitch,
            depth=depth,
            height=2.95,
            clear_width=clear,
            bay_pitch=step,
            skirting_gap=skirting_gap,
            skirting_projection=skirting_thickness,
        )
    )

pockets(s, rows)
# Stair cheeks lie within their own bay. Add just the 60 mm return to
# their outer faces, also at gables. All other rooms share the original wall.
r.group("Return")
r.slab(clear / 2, step / 2, 0, 8.45, 0, 2.993, "wall")
mesh("Return", [("Return", lambda p: p)])
valid = {rw["bay"] for rw in rows}
for a in rows:
    tag, level, i = a["bay"].split("/")
    i = int(i)
    for hand in [-1, 1]:
        if f"{tag}/{level}/{i + hand}" in valid:
            continue
        rev = hand * a["d"] == -1
        put(
            floors[tag, level],
            "HS17 " + a["bay"] + " return " + str(hand),
            bank["Return"],
            s.objects["HS17 " + a["bay"]],
            (0, 8.45 if rev else 0, 0),
            rev=rev,
        )
s["HS17_measured_skirting_gap_m"] = skirting_gap
s["HS17_skirting_projection_m"] = skirting_thickness
s["HS17_clear_width_m"] = clear
s["HS17_shared_wall_m"] = partition
s["HS17_bay_m"] = step
s["HS17_axis_length_m"] = sum(widths("12"))
# New riser-free intermediate landings retain the original stair runs and pitch.
for tag, i, right in [("12", 6, 1), ("12", 13, 1), ("13", 6, -1), ("13", 14, 1)]:
    ext = EXT - (tag == "13" and i == 6)
    x = centre(tag, i)
    for lv, z in enumerate([-3.6, 0, 3.8, 7.3, 10.8, 14.3]):
        key = "Rail " + str(ext) + " " + str(right) + " " + str(lv)
        if key not in bank:
            r.group(key)

            def post(u, v, a, h, w, d):
                xx = right * (u - bay / 2)
                r.slab(xx - w / 2, xx + w / 2, v - d / 2, v + d / 2, a, a + h, "trim")

            if lv < 5:
                b = [1.8, 1.9, 1.75, 1.75, 1.75][lv] + 0.07
                n = round(ext / 0.2)
                for j in range(n):
                    post(2.107, 5.50 + (j + 1) * (ext + 0.2) / (n + 1), b, 0.92, 0.024, 0.023)
            if lv:
                for j in range(round(ext / 1.09)):
                    v = 5.5 + (ext + 1.093) * (j + 1) / (round(ext / 1.09) + 1)
                    post(2.014, v, 0.015, 1.01, 0.042, 0.042)
                    post(2.014, v, 0.015, 0.012, 0.094, 0.094)
            mesh(key, [(key, lambda p: p)])
        ob = put(
            s.collection,
            "HS_StairRest_" + tag + "_" + str(i) + "_" + str(lv),
            bank[key],
            None,
            (x, 0 if tag == "12" else 16, z),
        )
        if tag == "12":
            ob.rotation_euler.z = math.pi

# Close exposed ground at the original west approaches and the east plaza.
r.P.update(grass="6F8754", plaza_tile="A8A597", concrete="969892", metal_white="DFE0DA")
r.group("Aprons")
r.slab(boundary("12", 19), 98, -13.292, 0, -5.40, -3.60, "grass")
r.slab(24, origins["12"], -13.292, 0, -5.40, -3.87, "plaza_tile")
r.slab(0, origins["13"], 16, 29.292, -5.4, -3.87, "plaza_tile")
r.slab(boundary("12", 19), 98, 0, 0.3, -0.28, -0.12, "concrete")
for j in range(5):
    xx = boundary("12", 19) + (98 - boundary("12", 19)) * j / 5
    r.slab(xx - 0.02, xx + 0.02, 0.13, 0.17, -0.12, 0.86, "metal_white")
for h in (0.06, 0.30, 0.54, 0.79):
    r.rod((boundary("12", 19), 0.15, h), (98, 0.15, h), 0.019, "metal_white")
for m in ("plaza_tile", "grass", "concrete", "metal_white"):
    mats[m] = bpy.data.materials.get("HS|" + m) or mats["wall"]
site = mesh("Aprons", [("Aprons", lambda p: p)])
uv = site.uv_layers.new(name="UVMap")
for loop in site.loops:
    uv.data[loop.index].uv = site.vertices[loop.vertex_index].co.xy
put(s.collection, "HS_Site_Aprons17", site, None)
# Put each movable object's origin under its own footprint.

for label, me in bank.items():
    if not label.startswith(("Locker", "Study", "Chair", "Loft")):
        continue
    offset = Vector(
        [(min(p.co[j] for p in me.vertices) + max(p.co[j] for p in me.vertices)) * 0.5 for j in (0, 1)]
        + [0]
    )
    for v in me.vertices:
        v.co -= offset
    for ob in main.all_objects:
        if ob.data == me:
            ob.location += ob.rotation_euler.to_matrix() @ Vector((offset.x, offset.y * ob.scale.y, 0))
    me.update()
cams = col(main, "HS17 | Camera bookmarks")
for key in ("12/3F/5", "13/3F/7", "12/3F/3", "13/3F/15", "13/3F/10"):
    a = next(rw for rw in rows if rw["bay"] == key)
    camera = bpy.data.cameras.new("View " + key)
    camera.lens = 16.4
    camera.clip_start = 0.012
    ob = put(cams, "HS17 Camera " + key, camera, s.objects["HS17 " + key], (0, a["front"] + 0.025, 1.37))
    ob.rotation_euler = (math.pi / 2, 0, 0)
for tag in ("12", "13"):
    print("ROOMS", tag, Counter(row["kind"] for row in rows if row["bay"].startswith(tag)))
print("By level", Counter(row["bay"][:5] for row in rows))
print(
    "MESHES",
    len(bank),
    "unique tris",
    sum(len(m.loop_triangles) for m in bank.values()),
    "base",
    base,
    "instances",
    sum(len(m.loop_triangles) * m.users for m in bank.values()),
)
bpy.data.texts.new("HS17 rooms.json").write(json.dumps(rows, indent=1))
s["HS17_layout"] = "L1 L2 L3 R1 R2 R3 | booth 1/2, open 3/4 | desk left 1/3 or right 2/4"
s["HS17_note"] = (
    "Skirting clear 3.400 m (measured). Room 3.416 x 8.45 x 2.95 m. Entry 2.36 m plus 3 x 2.03 m. No furniture scaling."
)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
