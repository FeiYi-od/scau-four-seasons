# SPDX-License-Identifier: GPL-3.0-only
"""Install the NQ-007 lane in an R74.4 copy, without bringing the studio set."""

import argparse
import json
import sys
from functools import lru_cache
from math import atan2, hypot, radians, sin
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
SITE = json.loads((HERE / "assembly.json").read_text(encoding="utf8"))
REF = SITE["reference"]
T = Matrix.Translation(REF["origin"]) @ Matrix.Rotation(radians(REF["yawDeg"]), 4, "Z")
I = T.inverted()
LABEL = "黑山 12 栋 · 南背巷实装"
HOST = "住宅 ｜ 693376767"
DSM = "五山地貌 · DSM 滤波与场坪修正"
SHIFT = {("全域 · 乔木 2", 1714): (-5.7, 12), ("全域 · 乔木 3", 704): (-6.7, 27)}
CLOUD = json.loads((HERE / "trees.json").read_text(encoding="utf8"))


def source(scene, name):
    o = scene.objects.get(name) or scene.objects.get("参照 " + name)
    assert o and o.type == "MESH", name
    return o


def ground(scene):
    surf = source(scene, DSM)
    # Crop the R74.4 triangles once. Object.ray_cast would rebuild a full
    # campus depsgraph for every wheel or hedge cluster being placed.
    import numpy as np

    me = surf.data
    to_local = np.array(I @ surf.matrix_world, dtype=np.float64)
    vertices = np.empty((len(me.vertices), 3), dtype=np.float32)
    me.vertices.foreach_get("co", vertices.ravel())
    origin = surf.matrix_world.inverted() @ T.translation
    length = 100 / min(surf.matrix_world.to_scale())
    local = (abs(vertices[:, 0] - origin.x) < length) & (abs(vertices[:, 1] - origin.y) < length)
    indices = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get("vertex_index", indices)
    starts = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get("loop_start", starts)
    selection = np.flatnonzero(local[indices[starts]])
    polygons = [tuple(me.polygons[int(i)].vertices) for i in selection]
    chosen = sorted({i for f in polygons for i in f})
    lookup = {v: i for i, v in enumerate(chosen)}
    points = vertices[chosen] @ to_local[:3, :3].T + to_local[:3, 3]
    tree = BVHTree.FromPolygons(points.tolist(), [tuple(lookup[v] for v in f) for f in polygons])

    @lru_cache(None)
    def height(x, y):
        p = tree.ray_cast((x, y, 4), (0, 0, -1), 10)[0]
        if p is None:
            raise ValueError(("outside terrain", x, y))
        return p.z

    return height


def plants(scene, height, report):
    # Keep original IDs, orientation, species, scale, and existing root embedment.
    local = {(key, i): I @ Vector((x, y, z)) for key, rows in CLOUD.items() for i, x, y, z in rows}
    moves = []
    islands = []
    dirty = set()
    for (key, i), pt in local.items():
        x, y, z = pt
        delta = None
        for trunk, (tx, ty) in SHIFT.items():
            base = local[trunk]
            if (key, i) == trunk or ("林下" in key and hypot(x - base.x, y - base.y) < 1.95):
                delta = tx - base.x, ty - base.y
                break
        if delta:
            u, v = x + delta[0], y + delta[1]
            new = T @ Vector((u, v, z + height(u, v) - height(x, y)))
            if key in scene.objects:
                obj = scene.objects[key]
                vert = obj.data.vertices[i]
                assert (obj.matrix_world @ vert.co - T @ pt).length < 0.001 and obj.data.users == 1
                vert.co = obj.matrix_world.inverted() @ new
                dirty.add(obj)
            moves.append([key, i, *[round(t, 5) for t in new]])
            x, y = u, v
        if -24 < x < 6 and -13 < y < 61:
            islands.append((x, y, 1.06 if "乔木" in key or "palm" in key else 0.6))
    for obj in dirty:
        obj.data.update()
    report["plantMoves"] = moves
    report["cloudPresent"] = bool(dirty)
    return islands


def retire_bays(host):
    # R74.4 node 693376767 only. The two ranges are the south balcony,
    # glazing and rail islands flanking the preserved central stair bay.
    assert len(host.data.vertices) == 21468 and host.name == HOST
    assert (host.matrix_world.translation - Vector((-252.833038, -474.178925, 1.6318))).length < 0.001
    m = I @ host.matrix_world
    ids = set(range(940, 5780)) | set(range(6408, 11076))
    pts = [m @ host.data.vertices[i].co for i in ids]
    assert all(2.85 < x < 4.27 and 2.66 < y < 53.95 and 0.38 < z < 16.79 for x, y, z in pts)
    for edge in host.data.edges:
        assert (edge.vertices[0] in ids) == (edge.vertices[1] in ids)
    work = host.data.copy()
    bm = bmesh.new()
    bm.from_mesh(work)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index in ids], context="VERTS")
    bm.to_mesh(work)
    bm.free()
    work.update()
    assert len(work.vertices) == 21468 - len(ids)
    host.data = work
    return len(ids)


def assets(path):
    with bpy.data.libraries.load(str(path), link=False) as (src, dst):
        dst.collections = [
            c for c in src.collections if c[:2] in ("01", "02", "03", "04", "05", "06", "08", "09")
        ]
    groups = {c.name[:2]: list(c.objects) for c in dst.collections}
    stone = groups["01"][2]
    assert (stone.location - T.translation).length < 0.001, "Use --campus-frame"
    mats = {m.name.split(".")[0]: m for g in groups.values() for o in g for m in o.data.materials if m}
    return groups, mats


def new(group, data, mat, name=None):
    ob = bpy.data.objects.new(name or data.name, data)
    group.objects.link(ob)
    ob.matrix_world = T @ mat
    return ob


def boxes(group, name, items, mat):
    vs = []
    fs = []
    for x, y, z, w, d, h in items:
        k = len(vs)
        vs.extend(
            (x + sx * w * 0.5, y + sy * d * 0.5, z + sz * h * 0.5)
            for sz in (-1, 1)
            for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        )
        fs.extend(
            tuple(k + i for i in f)
            for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))
        )
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.materials.append(mat)
    return new(group, me, Matrix.Identity(4))


def transformed(group, src, fn):
    me = src.data.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    dropped = []
    for vert in bm.verts:
        newpos = fn(*vert.co)
        if newpos is None:
            dropped.append(vert)
        else:
            vert.co = newpos
    if dropped:
        bmesh.ops.delete(bm, geom=dropped, context="VERTS")
    bm.to_mesh(me)
    bm.free()
    me.update()
    return new(group, me, Matrix.Identity(4), src.name)


def face(group, groups, mats):
    # Match the five floors of the actual host, retaining the porch and its stairwell.
    bays = [o for o in groups["03"] if o.name.startswith("临巷开间")]
    pipes = [o for o in groups["04"] if o.name.startswith("蓝色立管")]
    systems = [o for o in groups["04"] if o.name.startswith("空调外机")]
    intervals = [(2.79, 26.40), (30.2, 53.81)]
    run = []
    back = []
    for side, (lo, hi) in enumerate(intervals):
        scale = (hi - lo) / 4 / 6.1
        run.append((3.206, (lo + hi) / 2, 0.99, 0.098, hi - lo, 0.098))
        for k in range(4):
            index = (side * 4 + k) % 7
            cy = lo + (k + 0.5) * scale * 6.1
            sy = 2.75 + (index + 0.5) * 6.1

            def remap(x, y, z):
                return (x - 0.455, cy + (y - sy) * scale, 0.57 + z * 3.15 / 3.14)

            # Crop the sixth-storey kit above the last complete floor.
            transformed(group, bays[index], lambda x, y, z: remap(x, y, z) if z < 15.54 else None)

            # The continuous riser has two end rings. Shorten the upper end
            # independently, without folding over the band clips.
            def riser(x, y, z):
                if z > 18.6:
                    z -= 3.14
                elif z > 15.54:
                    return None
                return remap(x, y, z)

            transformed(group, pipes[index], riser)
            for ac in systems:
                a = I @ ac.matrix_basis
                x, y, z = a.translation
                if abs(y - sy) > 3.05 or z > 15.54 or x > 4.2:
                    continue
                a.translation = remap(x, y, z)
                new(group, ac.data, a)
            back.append((3.75, cy, 2.285, 0.47, 6.1 * scale - 0.004, 2.833))
            # Built-in pipe clips from the elbow to the solid plinth.
            for dy in (-0.456, 0, 0.456):
                run.append((3.30, cy + dy * scale, 0.981, 0.47, 0.045, 0.045))
    boxes(group, "南门两侧 · 窗下条砖", back, mats["桃砖"])
    boxes(group, "南门两侧 · 低位供水与墙托", run, mats["蓝管"])
    return len(back)


class Pavement:
    """A poured slab with an embedded sub-base, site levels and open tree wells."""

    def __init__(self, group, height, islands, mats):
        self.height = height
        self.vs = []
        self.top = []
        self.sid = []
        self.edges = set()
        self.points = {}
        # Openings are selected per half-metre cell, never cut into a parking stall.
        for ix in range(-45, 4):
            for iy in range(-26, 118):
                x = (ix + 0.5) * 0.5
                y = (iy + 0.5) * 0.5
                if x > 1.5 and not (27 < y < 29.5):
                    continue

                if y > 54 and x > 0.5:
                    continue
                if y > 54 and x < -9.5:
                    continue
                if y < -9 and (x < -8 or x > 1):
                    continue
                if y >= 0 and y < 48.5:
                    if -4.5 < x < -1.5 and not 27.5 < y < 29:
                        continue
                    if -12.5 < x < -12 or -17.5 < x < -17:
                        continue
                # Preserve all shrub roots. Keep the kiosk side separate.
                if any(hypot(x - u, y - v) < r + 0.29 for u, v, r in islands):
                    continue
                self.add(ix, iy)
        me = bpy.data.meshes.new("背巷 · 随坡铺面与车坪树池")
        for a, c in self.edges:
            self.sid.append((a, a + 1, c + 1, c))
        me.from_pydata(self.vs, [], self.top + self.sid)
        finish = mats["水泥"].copy()
        finish["wushanFinish"] = "floor.plaza"
        me.materials.append(finish)
        me.materials.append(mats["石沿"])
        me.polygons.foreach_set("material_index", [0] * len(self.top) + [1] * len(self.sid))
        self.ob = new(group, me, Matrix.Identity(4))
        self.tree = BVHTree.FromPolygons(self.vs, self.top, all_triangles=True)

    def point(self, i, j):
        if (i, j) not in self.points:
            # The preserved bottom riser starts at x = 1.671. Leave the step top uncovered.
            x, y = (1.671 if i == 4 else i * 0.5), j * 0.5
            z = self.height(x, y)
            # Ease the ends into the original ground and the entrance stair.
            edge = min(1, max(0, (y + 13) / 2), max(0, (59 - y) / 2))
            self.points[(i, j)] = len(self.vs)
            self.vs.extend(((x, y, z + 0.012 + 0.055 * edge), (x, y, z - 0.095)))
        return self.points[(i, j)]

    def add(self, i, j):
        a, c, d, e = (self.point(i + u, j + v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)))
        self.top.extend(((a, c, d), (d, e, a)))
        for p, q in ((a, c), (c, d), (d, e), (e, a)):
            if (q, p) in self.edges:
                self.edges.remove((q, p))
            else:
                self.edges.add((p, q))

    def at(self, x, y):
        p = self.tree.ray_cast((x, y, 3), (0, 0, -1))[0]
        return p.z if p is not None else None


def vehicles(group, groups, pad, islands, report):
    # Solve pitch about the tyre contact chord, preserving the original wheelbase.
    bikes = []
    before = []
    gaps = []
    for o in groups["02"]:
        if not o.name.startswith("共享电单车"):
            continue
        a = I @ o.matrix_basis
        x, y, z = a.translation
        if x > -4.5 or y > 53.5:
            continue
        if any(hypot(x - u, y - v) < r + 1.33 for u, v, r in islands):
            continue
        if any(hypot(x - u, y - v) < 0.682 or (abs(x - u) < 1.70 and abs(y - v) < 0.21) for u, v in bikes):
            continue
        yaw = a.to_euler().z
        sz = o.scale.x
        # Aisle widths on the real terrain only allow aligned stands in the rows.
        if y > 1 and x < -7:
            yaw = (1 if sin(yaw) > 0 else -1) * 1.45
        m = Matrix.Rotation(yaw, 4, "Z") @ Matrix.Scale(sz, 4)
        supports = [m @ Vector((0, j, 0)) for j in (-0.526, 0.519)]
        ht = [pad.at(x + r.x, y + r.y) for r in supports]
        if None in ht or pad.at(x, y) is None:
            continue
        before.extend([z - h for h in ht])
        pitch = atan2(ht[1] - ht[0], sz * 1.045)
        m = m @ Matrix.Rotation(pitch, 4, "X")
        m.translation = (x, y, ht[0] + 0.526 * sz * sin(pitch))
        poses = [m @ Vector((0, j, 0)) for j in (-0.526, 0.519)]
        if any(pad.at(p.x, p.y) is None for p in poses):
            continue
        bikes.append((x, y))
        added = new(group, o.data, m)
        real = I @ added.matrix_basis
        for j in (-0.526, 0.519):
            p = real @ Vector((0, j, 0))
            gaps.append(abs(p.z - pad.at(p.x, p.y)))
    report.update(
        bikes=len(bikes),
        wheelContacts=len(gaps),
        beforeWheelRange=[min(before), max(before)],
        maxTireGap=max(gaps),
    )
    assert len(bikes) > 120 and max(gaps) < 0.001


def street(group, groups, pad, mats):
    # Separate stone stops. The bottom rings extend down into the poured pavement.
    stone = next(o for o in groups["01"] if o.name.startswith("花岗岩"))

    def stop(x, y, z):
        cx = 0 if x > -3 else -5.9
        return x, y, pad.at(cx, 0) + (-0.026 if z < 0.01 else z)

    transformed(group, stone, stop)
    lamp = next(o for o in groups["02"] if o.name.startswith("车坪灯"))

    def pole(x, y, z):
        px, py = min(
            [(-16.8, -2.31), (-4.147, 31.874), (6.84, 57.62)], key=lambda p: hypot(x - p[0], y - p[1])
        )
        return x, y, z + (pad.at(px, py) or pad.height(px, py)) - (0.028 if z < 0.01 else 0)

    transformed(group, lamp, pole)
    posts = next(o for o in groups["09"] if o.name.startswith("入口弯道"))

    def post(x, y, z):
        if x > -4.8:
            return None
        u, v = x * 0.75 + 1, y * 0.75 + 1.2
        h = pad.at(u, v)
        return u, v, z + (h if h is not None else pad.height(u, v)) - 0.014

    transformed(group, posts, post)
    shed = next(o for o in groups["09"] if o.name.startswith("绿棚"))
    # Put the kiosk behind the original tree, with its own retaining plinth.
    z = max(pad.height(x, y) for x in [5.65, 10.35] for y in [-7, -4]) + 0.04
    boxes(group, "绿棚独立台基", [(8, -5.5, z - 0.2, 4.7, 3, 0.4)], mats["石沿"])
    transformed(
        group,
        shed,
        lambda x, y, h: (
            (x + 1, y - 1.5, h + z - 0.08) if y < 0 else (x, y, h + pad.height(3.78, 1.7) - 0.085)
        ),
    )


def planting(group, groups, pad, mats):
    # The starter set has a synthetic backdrop. Use only the actual row, the
    # terminal fork and the shrubs bordering the pavement, never the hill.
    height = pad.height
    for o in groups["05"]:
        a = I @ o.matrix_basis
        x, y, z = a.translation
        if o.name.startswith("细叶绿篱"):
            if x < -5 or x > 0 or y < 0 or 27.17 < y < 29.45:
                continue
            # Fill the lower layers separately, so no foliage floats above earth.
            a.translation = (x, y, height(x, y) + z - 0.035)
            new(group, o.data, a)
        if o.name.startswith("红叶灌木") and 1 < y < 46 and not 25.56 < y < 31:
            a.translation = (2.06, y, height(2.06, y) - 0.02)
            new(group, o.data, a @ Matrix.Diagonal((0.68, 0.68, 0.92, 1)))
    # Continuous soil and hedge cores, segmented to follow the measured slope.
    cores = []
    for i in range(96):
        y = 0.25 + i * 0.5
        if 27.25 < y < 29.75:
            continue
        cores.append((-3, y, height(-3, y) + 0.035, 2.72, 0.5, 0.365))
    boxes(group, "绿篱 · 随坡根系", cores, mats["叶底"])
    # A tree and its compound leaves share one scale and translation. Source
    # order places all sprays of each tree immediately before its trunk.
    leaves = []
    count = 0
    for o in groups["06"]:
        if o.name.startswith("复叶枝"):
            leaves.append(o)
            continue
        if not o.name.startswith("斑驳行道树"):
            leaves = []
            continue
        pts = [v.co for v in o.data.vertices[:12]]
        x, y, z = sum(pts, Vector()) / len(pts)
        if not (-4.5 < x < -1.5 and 0 < y < 48):
            raise ValueError(("Tree centre", x, y))
        shift = (
            Matrix.Translation((x, y, height(x, y) - 0.04))
            @ Matrix.Diagonal((0.76, 0.91, 0.97, 1))
            @ Matrix.Translation((-x, -y, 0))
        )
        for part in [o] + leaves:
            new(group, part.data, shift @ I @ part.matrix_basis)
        leaves = []
        count += 1
    assert count == 13
    # Recede the large fork behind the main parapet, leaving the turn clear.
    shift = (
        Matrix.Translation((2.4, 60, height(2.4, 60) - 0.09))
        @ Matrix.Diagonal((0.74, 0.67, 0.9, 1))
        @ Matrix.Translation((-2.42, -56.23, 0))
    )
    for o in groups["08"]:
        if o.name.startswith(("树下转弯", "复叶枝")):
            new(group, o.data, shift @ I @ o.matrix_basis)


def survey(pad, report):
    heights = []
    depths = []
    for i in range(530):
        y = 1 + 0.1 * i
        for x in (-1.1, 0, 1.1):
            h = pad.at(x, y)
            assert h is not None, (x, y)
            depths.append(h - pad.height(x, y))
        heights.append(pad.at(0, y))
    assert min(depths) > 0.03
    # At the centre of the three retained stone steps, sample both directions.
    heights_to_door = [pad.at(i * 0.01, 28.3) for i in range(168)]
    assert all(v is not None for v in heights_to_door)
    report["apronLength"] = 0.171
    report["apronEnd"] = heights_to_door[-1]
    report.update(
        pathElevations=[min(heights), max(heights)], sampledClearance=min(depths), surfaceSamples=len(depths)
    )
    assert max(abs(a - c) for a, c in zip(heights, heights[1:])) < 0.02


def install(candidate):
    scene = bpy.context.scene
    assert not scene.collection.children.get(LABEL)
    report = {}
    host = source(scene, HOST)
    height = ground(scene)
    groups, mats = assets(candidate)
    collection = bpy.data.collections.new(LABEL)
    scene.collection.children.link(collection)
    islands = plants(scene, height, report)
    report["retiredVertices"] = retire_bays(host)
    report["bays"] = face(collection, groups, mats)
    pad = Pavement(collection, height, islands, mats)
    vehicles(collection, groups, pad, islands, report)
    street(collection, groups, pad, mats)
    planting(collection, groups, pad, mats)
    survey(pad, report)
    bpy.context.view_layer.update()
    report["parts"] = len(collection.objects)
    collection["report"] = json.dumps(report, ensure_ascii=False)
    return report


def reference_trees(scene, trees, report):
    with bpy.data.libraries.load(str(trees), link=False) as (src, dst):
        dst.objects = [n for n in src.objects if "#" in n]
    adjusted = {(n, i): Vector(xyz) for n, i, *xyz in report["plantMoves"]}
    for o in dst.objects:
        key = (o["sourceName"], o["sourceIndex"])
        if key in adjusted:
            o.location = adjusted[key]
        scene.collection.objects.link(o)


def preview(scene, out, gpu):
    if gpu:
        p = bpy.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "OPTIX"
        p.refresh_devices()
        assert any(d.type == "OPTIX" for d in p.devices)
        for d in p.devices:
            d.use = d.type == "OPTIX"
        scene.cycles.device = "GPU"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1344
    scene.render.resolution_y = 756
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world = bpy.data.worlds.new("日间散射")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.86, 0.93, 1.0, 1)
    bg.inputs["Strength"].default_value = 1.27
    scene.view_settings.exposure = 0.26
    # The site_patch crop stores the actual terrain as hidden references.
    for c in scene.collection.children_recursive:
        c.hide_render = False
    for obj in scene.objects:
        if obj.name.startswith("参照 ") and "天河" not in obj.name:
            obj.hide_render = False
            obj.visible_camera = True
    dsm = source(scene, DSM)
    if dsm.name.startswith("参照 "):
        grass = bpy.data.materials.new("取件地貌 · 预览")
        grass.diffuse_color = (0.16, 0.22, 0.09, 1.0)
        dsm.data.materials.clear()
        dsm.data.materials.append(grass)
    sun = bpy.data.lights.new("日照", "SUN")
    sun.energy = 2.2
    sun.angle = 0.18
    lamp = bpy.data.objects.new("预览日光", sun)
    scene.collection.objects.link(lamp)
    lamp.rotation_euler = (0.597, -0.68, 0.4)
    camera = bpy.data.objects.new("核对机位", bpy.data.cameras.new("35mm"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.clip_end = 200
    for name, location, target, mm in [
        ("lane", (1.015, -7.447, 1.55), (-2, 6.9, 1.96), 25),
        ("stair", (-0.95, 23, 1.76), (2.67, 28.36, 1.69), 27),
        ("parking", (-22.6, 6.8, 3.8), (-4.4, 19, 1.87), 25),
    ]:
        camera.location = T @ Vector(location)
        camera.rotation_euler = (T @ Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()
        camera.data.lens = mm
        scene.render.filepath = str(out / (name + ".png"))
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--trees", type=Path)
    parser.add_argument("--render", action="store_true")
    parser.add_argument("--optix", action="store_true")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    assert bpy.app.background and "--disable-autoexec" in sys.argv and not bpy.data.filepath
    out = options.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    if (out / "fit.blend").exists():
        raise FileExistsError(out / "fit.blend")
    bpy.ops.wm.open_mainfile(filepath=str(options.base.resolve()))
    scene = bpy.context.scene
    report = install(options.candidate.resolve())
    if options.trees:
        reference_trees(scene, options.trees.resolve(), report)
    print(report, flush=True)
    (out / "fit.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf8")
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "fit.blend"), compress=True)
    if options.render:
        preview(scene, out, options.optix)
