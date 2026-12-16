# SPDX-License-Identifier: GPL-3.0-only
"""Export the actual gym, north gate, plaza, roads and landscape from a saved HD file.

WSH1 stores axis-major signed integers in east,north,up, linear RGB per vertex
and one triangle index stream. Flat faces are shaded from derivatives in WebGL.
The optional campus context is cropped to the neighbourhood of the three halls.
"""
from pathlib import Path
import argparse
import gzip
import json
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector

SHELL = "五山 · 华南农业大学综合体育馆"
BASE = {"01 西 · 游泳馆", "02 中 · 竞赛馆", "03 东 · 训练馆", "04 步行系统", "05 树伞广场"}
DETAIL = ("三馆 · 28", "竞赛馆 · 28", "三馆 · C1", "C1 · 踏步", "泳馆 · 28", "三馆近景",
          "屋面 · 机组", "五山 · 首层与窗内", "茶山 · 额板", "03　牌坊", "经管 · 28")
SURFACE = ("五山地貌 · DSM", "中心虚线", "车道缘面", "铺装收口", "路侧立缘", "人行道与连通路径",
           "路缘石及慢行带", "行道路灯", "入口铺地与校道侧缘", "庭院与泳馆 · 石砌树池",
           "三馆 · 踢脚", "树伞 · 环灯", "三馆 · 连桥", "路面 · ", "R74 · 铺地", "R74 · 接缝")
SITE = (-147, -665, 385, -360)


def shade(material):
    if not material:
        return [.49]*3
    color = material.diffuse_color[:3]
    if material.use_nodes:
        for n in material.node_tree.nodes:
            if n.type!="BSDF_PRINCIPLED":
                continue
            socket = n.inputs["Base Color"]
            if not socket.is_linked:
                color = socket.default_value[:3]
                break
    # Scanned map surfaces use texture graphs with a neutral preview swatch.
    substitute = {"五山 / outerground":(.219, .291, .124), "五山 / lawn":(.274, .417, .139),
                  "五山 / asphalt":(.129, .139, .141), "五山 / walk":(.517, .502, .449),
                  "五山 / concrete":(.5, .475, .419), "五山 / stripe":(.93, .88, .77)}
    return substitute.get(material.name, color)


def points(ob):
    mesh = ob.data
    local = np.empty((len(mesh.vertices),3), dtype="f")
    mesh.vertices.foreach_get("co", local.ravel())
    mat = np.asarray(ob.matrix_world, dtype="f")
    return local@mat[:3,:3].T+mat[:3,3]


def triangles(ob, context):
    mesh = ob.data
    coords = points(ob)
    mesh.calc_loop_triangles()
    tri = np.empty((len(mesh.loop_triangles),3), dtype="i")
    face = np.empty(len(tri), dtype="i")
    mesh.loop_triangles.foreach_get("vertices",tri.ravel())
    mesh.loop_triangles.foreach_get("material_index",face)
    if context:
        keep = ((coords[:,0]>SITE[0])&(coords[:,0]<SITE[2])&
                (coords[:,1]>SITE[1])&(coords[:,1]<SITE[3])&
                (coords[:,2]>-28)&(coords[:,2]<120))
        use = keep[tri].all(axis=1)
        tri,face = tri[use],face[use]
    if not len(tri):
        return None
    palette = np.array([shade(s.material) for s in ob.material_slots] or [[.49]*3])
    return coords,tri,face,palette


def pack(entry, web, centre):
    coords,tri,face,palette = entry
    include = np.ones(len(tri),dtype=bool)
    if web:
        # Omit tiny gaskets only. Preserve thin lines, meshes, door signage and roof folds.
        a,b,c = coords[tri].transpose(1,0,2)
        normal = np.cross(b-a,c-a)
        include = (normal*normal).sum(axis=1) > 1.6e-7
    tri = tri[include]
    if not len(tri):
        return None
    # Vertices shared by different face colours require separate indices.
    n = len(palette)
    keys, index = np.unique((tri.astype(np.int64)*n+face[include,None]).ravel(),return_inverse=True)
    q = np.rint((coords[keys//n]-centre)*(100 if web else 1000))
    if web and np.max(np.abs(q))>32767:
        raise ValueError("场地超出厘米量化范围")
    colors = np.clip(np.rint(palette[keys%n]*255),0,255).astype("u1")
    return q.astype("<i2" if web else "<i4"),colors,index.ravel().astype("<u4")


def export(out):
    campus = "00 · R74 五山地形巡看" in bpy.data.scenes
    assert SHELL in bpy.data.collections
    z = 6.23 if campus else 0
    centre = np.array([120,-540,z], dtype="f")
    scene = bpy.data.scenes["00 · R74 五山地形巡看"] if campus else bpy.context.scene
    groups = {o.name for name in BASE for o in bpy.data.collections[name].all_objects}
    extras = {o.name for group in bpy.data.collections if group.name.startswith(DETAIL)
              for o in group.all_objects}
    chunks = {True:[],False:[]}
    labels = []
    trees = []
    for ob in sorted(scene.objects,key=lambda ob:ob.name):
        if ob.type!="MESH" or ob.hide_render:
            continue
        key = ob.name
        if key.startswith(("三馆林带 · 乔木","三馆林带 · 林下")):
            for p in points(ob):
                trees.append([*[round(float(v),3) for v in p-[0,0,z]], int("林下" in key)])
            continue
        if key not in groups|extras and not key.startswith(SURFACE):
            continue
        if not ob.data.polygons:
            continue
        data = triangles(ob,key not in groups)
        if data is None:
            continue
        labels.append(key)
        for web in chunks:
            part = pack(data,web,centre)
            if part is not None:
                chunks[web].append(part)
    assert len([s for s in labels if s.startswith("树伞 ") and "/" in s])>=20
    out.mkdir(exist_ok=True, parents=True)
    result = dict(campus=campus, objects=labels, plants=len(trees))
    for web,parts in chunks.items():
        name = "web" if web else "hd"
        offset = 0
        for coords,colors,index in parts:
            index += offset
            offset += len(coords)
        assert offset>100000
        p,c,i = [np.concatenate(seq) for seq in zip(*parts)]
        assert len(i)%3==0 and i.max()<len(p)
        header = struct.pack("<4sIIII",b"WSH1",100 if web else 1000,len(p),len(i),len(trees))
        body = (header+p.T.tobytes()+c.T.tobytes()+bytes((-len(p)*3)%4 if not web else (-len(p)*9)%4)
                +i.tobytes()+np.asarray(trees,dtype="<f4").tobytes())
        compressed = gzip.compress(body,compresslevel=7,mtime=0)
        (out/(name+".bin.gz")).write_bytes(compressed)
        result[name]=dict(vertices=len(p),triangles=len(i)//3,bytes=len(compressed))
        print("Shell",name,result[name],flush=True)
    (out/"index.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf8")


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,required=True)
    export(parser.parse_args(sys.argv[sys.argv.index("--")+1:]).out.resolve())
