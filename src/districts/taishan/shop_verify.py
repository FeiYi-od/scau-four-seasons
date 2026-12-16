# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.2 background verification. Optional argument after -- points to super62."""
from pathlib import Path
from itertools import combinations
import json
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
sys.dont_write_bytecode=True
import shop_interior


def check(scene):
    objects=list(scene.all_objects)
    meshes={o.data for o in objects if o.type=='MESH'}
    labels=' '.join(mesh.get('印字','')for mesh in meshes)
    for forbidden in ('三角市','奇康','绿榕园'):
        assert forbidden not in labels and not any(forbidden in o.name for o in objects)
    for expected in ('WE LOVE SCAU','西亚兴安','办公区','青春让我们变回自己','消火栓','入','¥ 14.00'):
        assert expected in labels,expected
    for name,n in (('钢椅',32),('灰面桌',8),('外摆伞',2),('高脚座',11),
                   ('黄黑停车提示锥',2),('手提篮',9),('双高度收银台',1)):
        assert sum(name in o.name for o in objects)==n,name
    lamps=[o for o in objects if o.type=='LIGHT']
    assert len(lamps)==scene['lamp_count']
    assert all(o.data.energy>0 for o in lamps)
    assert scene['headroom_mm']>=7
    assert sum(o.get('数量',0)>0 for o in objects)==scene['shop_groups']
    mat={m for ob in meshes for m in ob.materials}
    assert all(m.node_tree and not any(n.type=='TEX_IMAGE' for n in m.node_tree.nodes) for m in mat)
    boxes=json.loads(scene['envelopes'])
    worst=999.
    for name,x0,x1,y0,y1,z in boxes:
        assert x1>x0 and y1>y0 and z>0
        if y1>=-2.334 and y0<=14.647:
            d=max(.883-x1,x0-.883)
            worst=min(worst,d)
            assert d>.59,(name,d)
    for a,b in combinations(boxes,2):
        x=min(a[2],b[2])-max(a[1],b[1])
        y=min(a[4],b[4])-max(a[3],b[3])
        assert min(x,y)<=0.,(a,b,x,y)
    # 货台散装陈列按单件包围盒检查。其他订单按 S62.3 的 stock_model 拟箱。
    bounds=[]
    for ob in objects:
        if ob.type!='MESH' or not ob.data.get('s62.3_mesh'):continue
        key=json.loads(ob.data['s62.3_mesh'])
        if not isinstance(key,list) or key[0]!='ts13-display':continue
        corners=np.array([ob.matrix_local@Vector(p) for p in ob.bound_box])
        bounds.append((ob.parent.name,ob.name,corners.min(axis=0),corners.max(axis=0)))
    bad=[]
    for a,b in combinations(bounds,2):
        if a[0]!=b[0]:continue
        overlap=np.minimum(a[3],b[3])-np.maximum(a[2],b[2])
        if overlap.min()>.0003: bad.append((a[1],b[1],round(float(overlap.min()),6)))
    assert not bad,(len(bad),bad[:8])
    report={'triangles':sum(sum(len(f.vertices)-2 for f in m.polygons) for m in meshes),
            'objects':len(objects),'meshes':len(meshes),'stockUnits':scene['shop_stock_units'],
            'stockGroups':scene['shop_groups'],'lights':len(lamps),'looseGoods':len(bounds),
            'materials':len(mat),'clearWidthM':round(2*worst,3)}
    print('TS13_CHECK',json.dumps(report,ensure_ascii=False))
    return report


if __name__=='__main__':
    options=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    # Build in a new collection, independent from current scene contents.
    test=bpy.data.collections.new('泰山13 · 验证')
    bpy.context.scene.collection.children.link(test)
    district=shop_interior.build(test,Path(options[0]) if options else None)
    bpy.context.view_layer.update()
    check(district)
