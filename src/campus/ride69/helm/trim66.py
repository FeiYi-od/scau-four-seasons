# SPDX-License-Identifier: GPL-3.0-only
"""Reduce duplicate 2 km terrain and point instancers in the working library only.
Clipping is radial in world space, identical for all cameras. The master remains untouched."""

from mathutils import Vector
import math, bpy as b, numpy as np, os, time

centers = dict(
    north=(1172, 604),
    river=(1030, 481),
    south=(879, 244),
    junction=(-455, 201),
    circle=(-593, 193),
    lane=(-1129, 170),
    pool=(-1368, 159),
)


def trim(s, key):
    u, v = centers[key]
    discard = []
    brief = []
    roots = []
    b.context.view_layer.update()
    for o in list(s.objects):
        if o.name.startswith(
            (
                "天河 · 空气",
                "广州 · 外围地貌",
                "泰山钟楼",
                "泰山时计",
                "钟塔",
                "R60 · 钟",
                "教四南望",
                "试验条田 · ",
            )
        ):
            discard.append(o)
            continue
        if o.type != "MESH":
            continue
        if key in ("junction", "circle"):
            # No foreground proxy. Drop distant out-of-district dense objects by their full world bounds.
            if len(o.data.vertices) > 2500 and not o.name.startswith(
                ("五山地貌", "校园车行道", "人行道", "路缘石")
            ):
                coords = [o.matrix_world @ bvec for bvec in map(Vector, o.bound_box)]
                dist2 = sum(
                    max(0.0, min(x[j] for x in coords) - t, t - max(x[j] for x in coords)) ** 2
                    for j, t in enumerate((u, v))
                )
                if dist2 > 135**2:
                    discard.append(o)
                    continue
            if (
                not len(o.data.polygons)
                and o.modifiers
                and len(o.data.vertices) > 250
                and o.name.startswith(
                    ("五山草地", "校园 · 日常停放", "林间更新", "廊下林缘", "庭院植株")
                )
            ):
                discard.append(o)
                continue
        if (
            key in ("junction", "circle")
            and any(
                x in o.name + o.data.name
                for x in ("冠层", "乔木", "树冠", "榕树", "林木", "树形", "落羽杉", "蓝花楹")
            )
            and len(o.data.vertices) > 110000
        ):
            a, b1, c = o.matrix_world.translation
            if (a - u) ** 2 + (b1 - v) ** 2 <= 100**2:
                roots.append((a, b1, max(0.74, min(1.5, o.scale.z * 1.32))))
            discard.append(o)
            continue
        if key == "junction" and o.name.startswith(
            ("常绿冠层 ·", "岸畔 ·", "林下 · 灌", "落羽杉 ·", "林下 · shrub_")
        ):
            a, b1, c = o.matrix_world.translation
            if (a - u) ** 2 + (b1 - v) ** 2 > 62**2:
                discard.append(o)
                continue
        d = o.data
        if len(d.vertices) and not len(d.polygons) and o.modifiers:
            # Reconstruct stands in the street module. Prevent distant atlas shrubs from intersecting local trees.
            if not o.name.startswith(
                (
                    "校园 · 日常停放",
                    "五山草地",
                    "廊下林缘",
                    "庭院植株",
                    "林间更新",
                    "行人",
                    "上课",
                    "人物",
                )
            ):
                discard.append(o)
                continue
        if len(d.vertices) < 12000 or not o.name.startswith(
            (
                "五山地貌",
                "路缘石",
                "人行道",
                "校园车行道",
                "入口铺地",
                "路侧立缘",
                "车道缘面",
                "铺装收口",
                "行道路灯",
                "中心虚线",
                "林下 · 卷叶",
                "老舍、竹园",
                "庭院与泳馆",
                "泳馆 · 石",
                "泳馆 · 树池",
            )
        ):
            continue
        co = np.empty((len(d.vertices), 3), "f")
        d.vertices.foreach_get("co", co.ravel())
        T = np.asarray(o.matrix_world, dtype="f")
        x, y = (co @ T[:2, :3].T + T[:2, 3]).T
        rr = (
            (446 if key in ["north", "south", "lane"] else 256)
            if o.name.startswith("五山地貌")
            else (256 if key in ["south", "north", "lane"] else 174)
        )
        keep = (x - u) ** 2 + (y - v) ** 2 < rr * rr
        if not keep.any():
            discard.append(o)
            continue
        if keep.all():
            continue
        if o.name.startswith("五山地貌"):
            # Regular grid faces are triangles. No UV projection is required by the measured terrain shader.
            ln = d.loops
            ix = np.empty(len(ln), dtype=np.int32)
            ln.foreach_get("vertex_index", ix)
            assert len(ln) == 3 * len(d.polygons)
            tri = ix.reshape(-1, 3)
            slots = np.empty(len(tri), np.int32)
            d.polygons.foreach_get("material_index", slots)
        else:
            lt = d.loop_triangles
            tri = np.empty((len(lt), 3), np.int32)
            lt.foreach_get("vertices", tri.ravel())
            slots = np.empty(len(lt), np.int32)
            lt.foreach_get("material_index", slots)
        mask = keep[tri].all(axis=1)
        if not mask.any():
            discard.append(o)
            continue
        vs, index = np.unique(tri[mask].ravel(), return_inverse=True)
        m = b.data.meshes.new("地理裁切 · " + d.name)
        m.from_pydata(co[vs].tolist(), [], index.reshape(-1, 3).tolist())
        for mat in d.materials:
            m.materials.append(mat)
        m.polygons.foreach_set("material_index", np.ascontiguousarray(slots[mask]))
        if o.name.startswith("五山地貌"):
            m.polygons.foreach_set("use_smooth", np.ones(len(m.polygons), bool))
        m.update()
        brief.append([o.name[:7], len(d.vertices), len(m.vertices)])
        o.data = m
        if d.users == 0:
            b.data.meshes.remove(d)
    if discard:
        b.data.batch_remove(ids=discard)
    b.data.orphans_purge(do_recursive=True)
    if key in ("junction", "circle"):
        print(
            "DISTRICT",
            key,
            [
                (o.name, n)
                for n, o in sorted(
                    ((len(o.data.vertices), o) for o in s.objects if o.type == "MESH"),
                    key=lambda v: -v[0],
                )[:16]
            ],
            flush=True,
        )
    print("SECTOR", key, "omitted", len(discard), "shells", brief[:6], flush=True)

    return roots
