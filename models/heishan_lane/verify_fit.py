# SPDX-License-Identifier: GPL-3.0-only
"""Reopen the NQ-007 installation. Test wheel contacts, aisle and original stair."""

import importlib.util
import json
import sys
from functools import lru_cache
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

spec = importlib.util.spec_from_file_location("lane_fit", Path(__file__).with_name("fit.py"))
fit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fit)
HOST, LABEL, I = fit.HOST, fit.LABEL, fit.I
ground = fit.ground
STAIR = "R74 · 门廊 · 承托与接地踏步"
SOURCES = (
    "校园车行道",
    "人行道与连通路径",
    "车道缘面",
    "路侧立缘",
    "铺装收口",
    "路缘石及慢行带",
    "R74 · 路缘构造 · 路牙、边沟与排水箅",
    "R74 · 坡地台基 · 立面至地基",
    "R74 · 坡地台基 · 压顶与勒脚",
    "R74 · 建筑外墙 · 水平散水",
    STAIR,
    "R74 · 门廊 · 防滑刻边",
)


def source(scene, name):
    for prefix in ("LS-013 | ", "", "参照 "):
        obj = scene.objects.get(prefix + name)
        if obj and obj.type == "MESH":
            return obj
    raise ValueError(name)


def local_tree(o):
    """Conservative face bounds. Include long road faces crossing both crop edges."""
    me = o.data
    if not me.polygons:
        return None
    transform = np.asarray(I @ o.matrix_world, dtype=np.float64)
    vertices = np.empty((len(me.vertices), 3), dtype=np.float32)
    me.vertices.foreach_get("co", vertices.ravel())
    ids = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get("vertex_index", ids)
    starts = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get("loop_start", starts)
    overlaps = np.ones(len(starts), dtype=bool)
    for row, (lo, hi) in enumerate(((-24, 5), (-15, 61))):
        positions = (vertices @ transform[row, :3] + transform[row, 3])[ids]
        overlaps &= np.minimum.reduceat(positions, starts) <= hi
        overlaps &= np.maximum.reduceat(positions, starts) >= lo
    chosen = np.flatnonzero(overlaps)
    if not len(chosen):
        return None
    polys = [tuple(me.polygons[int(i)].vertices) for i in chosen]
    kept = sorted({x for f in polys for x in f})
    ix = {x: i for i, x in enumerate(kept)}
    points = vertices[kept] @ transform[:3, :3].T + transform[:3, 3]
    return BVHTree.FromPolygons(points.tolist(), [tuple(ix[x] for x in f) for f in polys])


def tree(o):
    m = I @ o.matrix_world
    return BVHTree.FromPolygons(
        [m @ v.co for v in o.data.vertices], [tuple(f.vertices) for f in o.data.polygons]
    )


def level(bvh, x, y):
    v = bvh.ray_cast((x, y, 2.5), (0, 0, -1), 6)[0]
    return v.z if v is not None else None


def verify(scene):
    group = scene.collection.children[LABEL]
    report = json.loads(group["report"])
    height = ground(scene)
    objects = list(group.objects)
    pad = next(o for o in objects if o.name.startswith("背巷 · 随坡"))
    deck = tree(pad)
    stair = local_tree(source(scene, STAIR))
    assert stair is not None
    host = tree(source(scene, HOST))
    assert len(source(scene, HOST).data.vertices) == 21468 - report["retiredVertices"]
    bikes = [o for o in objects if o.name.startswith("共享电单车")]
    assert len(bikes) == report["bikes"]
    wheel = []

    # Use the actual vertices of each tyre, not the nominal chassis origin.
    @lru_cache(None)
    def contacts(me):
        return [
            [v.co.copy() for v in me.vertices if v.co.z < 0.018 and v.co.y * sign > 0.24] for sign in (-1, 1)
        ]

    for o in bikes:
        m = I @ o.matrix_world
        for rim in contacts(o.data):
            wheel.append(min(p.z - level(deck, p.x, p.y) for p in (m @ v for v in rim)))
    assert max(map(abs, wheel)) < 0.001
    mat = I @ pad.matrix_world
    surface = [mat @ f.center for f in pad.data.polygons if f.material_index == 0]
    layers = [p.z - height(p.x, p.y) for p in surface]
    assert min(layers) > 0.004 and max(layers) < 0.1
    # The actual reference roads must not acquire a second road skin.
    checked = []
    for name in SOURCES:
        o = source(scene, name)
        surf = stair if name == STAIR else local_tree(o)
        if surf is None:
            continue
        checked.append(o.name)
        assert all(surf.ray_cast((p.x, p.y, p.z + 1.84), (0, 0, -1), 1.842)[0] is None for p in surface), (
            o.name
        )
    pairs = 0
    cache = lru_cache(22)(tree)
    for n, a in enumerate(bikes):
        for b in bikes[n + 1 :]:
            if (a.location - b.location).length > 1.9:
                continue
            pairs += 1
            assert not cache(a).overlap(cache(b)), (a.name, b.name)
    cache.cache_clear()
    # Support measured on the re-opened meshes, including both original sets
    # of steps (the visible treads and the support underneath).
    routes = []
    for y in (27.66, 28.3, 28.94):
        line = []
        for i in range(351):
            x = i * 0.01
            line.append(
                max(
                    v
                    for v in (height(x, y), level(deck, x, y), level(stair, x, y), level(host, x, y))
                    if v is not None
                )
            )
        for samples in (line, line[::-1]):
            routes.append(max(abs(a - c) for a, c in zip(samples, samples[1:])))
    assert max(routes) < 0.19, routes
    obstacles = []
    for o in objects:
        if o == pad:
            continue
        m = I @ o.matrix_world
        bound = [m @ Vector(p) for p in o.bound_box]
        if (
            min(v.z for v in bound) > 2.7
            or min(v.x for v in bound) > 1.10
            or max(v.x for v in bound) < -1.10
        ):
            continue
        for v in o.data.vertices:
            x, y, z = m @ v.co
            if abs(x) < 1.1 and 1 < y < 53.9 and 0.02 < z - level(deck, x, y) < 2.1:
                obstacles.append(o.name)
                break
    return dict(
        pavementCentres=len(surface),
        thicknessRangeM=[min(layers), max(layers)],
        testedReferences=checked,
        nearBikePairs=pairs,
        wheelSamples=len(wheel),
        maxWheelErrorM=max(map(abs, wheel)),
        stepSections=len(routes),
        maxStepM=max(routes),
        aisleWidthM=2.2,
        obstacles=obstacles,
    )


if __name__ == "__main__":
    assert bpy.app.background and "--disable-autoexec" in sys.argv and not bpy.data.filepath
    out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    bpy.ops.wm.open_mainfile(filepath=str(out / "fit.blend"))
    result = verify(bpy.context.scene)
    print(result)
    assert not result["obstacles"]
    (out / "verify-fit.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf8"
    )
