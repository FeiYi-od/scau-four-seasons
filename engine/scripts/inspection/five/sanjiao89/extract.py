# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2, after models/sanjiao_service/build.py in local metres."""
import sys
from pathlib import Path
import bpy
import numpy as np

out = Path(sys.argv[sys.argv.index("--") + 1])
main = bpy.data.collections["01  便民服务站  |  主体"]
assert bpy.context.scene["frame"] == "local"
assert len(main.children) == 9 and len(main.all_objects) == 1340
parts, colors, types, groups = [], [], [], []
sign = set()


def sheet(me, name, v):
    # Keep the author's sampled corrugations, seam overlaps and paint
    # assignment. Reduce the subdivisions along, not across, each tile.
    if name.startswith("青灰琉瓦"):
        profile = (816, 4, 3, 4)
    elif name.startswith("小山花瓦垄"):
        profile = (55, 151, 3, 3)
    elif name.startswith("坡顶木基层"):
        profile = (272, 2, 2, 2)
    elif name.startswith("棚面 ·"):
        profile = (170, 60, 2, 3)
    elif name.startswith("拼接旧广告布"):
        profile = (136, 85, 2, 2)
    elif name.startswith("红色三角布帘"):
        profile = (80, 26, 1, 2)
    else:
        return
    w, h, a, b = profile
    assert len(v) == (w+1)*(h+1)
    x, y = [np.r_[np.arange(0, n, r), n] for n, r in ((w,a), (h,b))]
    i = x[None,:] + y[:,None]*(w+1)
    q = np.stack([i[:-1,:-1], i[:-1,1:], i[1:,1:], i[1:,:-1]], axis=-1).reshape(-1,4)
    faces = q[:,[0,1,2,0,2,3]].reshape(-1,3)
    ids = np.empty(len(me.polygons), 'i4')
    me.polygons.foreach_get('material_index', ids)
    return faces, np.repeat(ids[(y[:-1,None]*w+x[None,:-1]).ravel()],2)


def wire(ob):
    path = ob.data.splines[0]
    p = np.array([v.co[:3] for v in path.points])
    # Rings and pipes retain their path and radii. Tiny relief on tile
    # ends only needs a ribbon in its own plane.
    if len(p) > 10:
        n = 24 if ob.name.startswith("六瓣瓦纹") else 12 if ob.name.startswith("瓦当外缘") else 20
        if ob.name.startswith(("棚口","横向")):
            n = 32
        p = p[np.linspace(0,len(p)-1,min(n,len(p))).round().astype(int)]
    loop = path.use_cyclic_u
    t = np.roll(p,-1,0)-np.roll(p,1,0)
    if not loop:
        t[0],t[-1]=p[1]-p[0],p[-1]-p[-2]
    t /= np.maximum(1e-10,np.linalg.norm(t,axis=1,keepdims=True))
    axes = np.eye(3)[np.argmin(np.max(np.abs(t),axis=0))]
    a = np.cross(t, axes)
    a /= np.maximum(1e-10,np.linalg.norm(a,axis=1,keepdims=True))
    b = np.cross(t,a)
    count = 2 if ob.name.startswith(("六瓣瓦纹","瓦当外缘","滴水","防护辐条","风扇防护网")) else 4
    axes = (a,-a) if count==2 else (a,b,-a,-b)
    v = np.stack([p+ob.data.bevel_depth*z for z in axes],1)
    q = []
    for i in range(len(p) if loop else len(p)-1):
        j = (i+1)%len(p)
        for k in range(count if count>2 else 1):
            l=(k+1)%count
            q.extend([[i*count+k,i*count+l,j*count+k],[j*count+k,i*count+l,j*count+l]])
    return v.reshape(-1,3),np.array(q),np.zeros(len(q),'i4')


for group in sorted(main.children,key=lambda c:c.name):
    start=len(parts)
    for ob in sorted(group.objects,key=lambda o:o.name):
        m=ob.data
        if ob.type=="CURVE":
            v,f,idx=wire(ob)
        else:
            assert ob.type=="MESH"
            v=np.empty(len(m.vertices)*3,'f4')
            m.vertices.foreach_get("co",v)
            v=v.reshape(-1,3)
            grid=sheet(m,ob.name,v)
            if grid is not None:
                f,idx=grid
            else:
                m.calc_loop_triangles()
                f=np.empty(len(m.loop_triangles)*3,'i4')
                idx=np.empty(len(m.loop_triangles),'i4')
                m.loop_triangles.foreach_get("vertices",f)
                m.loop_triangles.foreach_get("material_index",idx)
                f=f.reshape(-1,3)
            if "原始文字" in ob:
                if ob.name.startswith("白色招牌字"):
                    sign.add(ob["原始文字"])
                else:
                    # Preserve every small painted label's front outline;
                    # don't spend 70k triangles on sub-mm extrusion sides.
                    mask=np.min(v[f,2],axis=1)>np.max(v[:,2])-.00001
                    f,idx=f[mask],idx[mask]
        assert len(f) and m.materials[:],ob.name
        mat=np.array(ob.matrix_world)
        points=(v@mat[:3,:3].T+mat[:3,3])[f]
        color=np.array([c.diffuse_color[:3] for c in m.materials])[idx]
        category=np.array([1 if c.name.startswith("旧玻璃") else 2 if c.name.startswith(("旧不锈钢","窗料","镀锌管")) else 0 for c in m.materials])[idx]
        rgb=np.repeat(color[:,None],3,axis=1)
        if ob.name.startswith("蓝色灯箱"):
            t=np.clip((points[:,:,0:1]-.19)/4.6,0,1)
            rgb=(1-t)*[0,.262,.552]+t*[.034,.109,.283]
        parts.append(points)
        colors.append(rgb)
        types.append(category)
        groups.append(np.full(len(f),int(group.name[3]),'u1'))
    print(group.name, len(parts)-start, sum(len(x) for x in parts[start:]))
assert sign==set("便民服务站")
np.savez(out,p=np.concatenate(parts).astype("f4"),rgb=np.concatenate(colors).astype("f4"),
         kind=np.concatenate(types).astype("u1"),group=np.concatenate(groups))
