# SPDX-License-Identifier: MIT
"""Use the named Huashan V11 collections without importing the dormitory."""
from pathlib import Path
import json, math, os, bpy
from collections import Counter
from mathutils import Matrix
import xiyuan_furniture as furniture

origins={'实拍乔木01':(33.05,6.94,-3.635,21.1),'实拍乔木02':(49.26,8.1,-3.635,22),
         '乔木74':(30.95,1.64,-3.635,13.8),'乔木75':(78,-16.5,-3.87,16.7),'乔木81':(-1.2,-1.8,-5.4,16)}
layers=['01  湖侧层','02  临路层','03  露台层','04  屋面','05  通高构件','06  室外地形','07  乔木','09  远景树列 · 示意']
names=dict(fern='树池地被',picnic='露台弯管连体桌',shelf='后架备品',roast='烧味挂架',drinks='饮品备料',terraceSeat='露台侧靠窗卡座',booth='湖侧双排卡座',arc='弧窗卡座',padded='高窗拉扣软座',carved='圆桌雕花椅',loose='金属椅',looseOak='木椅',
    oakSet='花槽边木桌',steelSet='排桌与金属椅',row0='浅蓝连体桌',row1='橙色连体桌',row2='高窗散座',third='曲背四人桌',
    prep='备餐台器皿',pan='菜盆与餐勺',till='双面读卡器',ac='空调外机',lakeBike='湖侧电动车',bike='沿街电动车')
def install(g):
    path=Path(os.getenv('HS_V11',g['src']/'kit.blend'))
    with bpy.data.libraries.load(str(path),link=False) as (src,lib):
        lib.collections=[k for k in src.collections if k.endswith((*origins,'电动车'))]
        lib.meshes=['共享_空调外机']
    refs={c.name.split('·')[-1]:list(c.objects) for c in lib.collections}
    assert set(origins).issubset(refs)
    bikes=sorted(refs['电动车'],key=lambda x:x.name)
    scene=g['scene'];cache=g['src']
    fixtures=json.loads((cache/'instances.json').read_text())
    models={};count=Counter();objects=[];trees=[];pass_lights=[]
    def put(layer,ob,M):
        g['layer'](layers[layer]).objects.link(ob)
        ob.matrix_world=M
        objects.append((layer,ob))
    for k,p,a,side,*args in fixtures:
        idx=count[k];count[k]+=1
        if k=='pan' and (p[2]<0 or p[2]>4) and all(math.dist(p,other)>1.33 for other in pass_lights):
            pass_lights.append(p)
            data=bpy.data.lights.new('档口层板灯','AREA')
            data.energy=18 if p[2]<0 else 24
            data.shape='RECTANGLE';data.size=.87;data.size_y=.19
            data.color=(1,.90,.78)
            light=bpy.data.objects.new('橱窗照明',data)
            g['layer']('灯光').objects.link(light)
            light.location=(p[0],p[1],p[2]+(.79 if p[2]<0 else 1.14))
            light.rotation_euler.z=a
        if k=='background':
            trees.append((('乔木74','乔木75','乔木81')[idx%3],p,11+1.5*math.sin(idx*2.3),idx*2.36,7))
            continue
        if k=='tree':
            H,r,angle,hero=args
            # Place the original trunk AND each of its linked leaf/branch meshes.
            key='实拍乔木01' if hero or idx in (3,6,20) else '实拍乔木02' if idx in (0,4,5,7,10,21,28,32) else ('乔木75','乔木74','乔木81')[idx%3]
            trees.append((key,p,H,a+side*angle,6))
            continue
        M=Matrix.Translation(p)@Matrix.Rotation(a,4,'Z')
        level=0 if p[2]<-.14 else 1 if p[2]<4.89 else 2
        if k in ('lakeBike','bike'):
            obj=bikes[(idx*7+(4 if k=='bike' else 0))%len(bikes)].copy()
            M=M@Matrix.Scale(.94+.015*(idx%5),4)
            level=5
        elif k=='ac':
            # Fan faces +Y. Correct the handedness so the service cover stays on the right.
            if side<0:M=M@Matrix.Rotation(math.pi,4,'Z')
            obj=bpy.data.objects.new(k,lib.meshes[0]);level=5
        else:
            # Counter coordinates are left-handed on some runs. Trays and
            # the card readers can be rotated, keeping outward facing normals.
            if side<0:M=M@Matrix.Rotation(math.pi,4,'Z')
            if k=='fern':level=5
            key=(k,int(args[0]) if k in ('prep','pan','shelf','roast','drinks','picnic','fern') else 0)
            if key not in models:models[key]=furniture.build(*key)
            obj=bpy.data.objects.new(k,models[key])
        obj.name=f'{names[k]} {idx+1:03d}'
        obj['XY_type']=k
        put(level,obj,M)
    anchors=[]
    anchors+=[(3+j*6.8,-33-2*math.sin(j),-5.26) for j in range(9)]
    anchors+=[(90+j*4.3,23+j*3.8,.46) for j in range(6)]
    for i,p in enumerate(anchors):
        trees.append((('乔木74','乔木75','乔木81')[i%3],p,11+1.5*math.sin(i*2.3),i*2.36,7))
    for i,(key,p,H,a,layer) in enumerate(trees):
        x,y,z,h=origins[key]
        # A single movable parent keeps all crown geometry and the root aligned.
        root=bpy.data.objects.new(f'西园 {i+1:02d} · {key}',None)
        g['layer'](layers[layer]).objects.link(root)
        root.empty_display_size=.26
        root.matrix_world=Matrix.Translation(p)@Matrix.Rotation(a,4,'Z')
        s=H/h;spread=1.1 if '实拍' in key else 1.37
        root.scale=(s*spread,s*spread,s)
        for src in refs[key]:
            ob=src.copy()
            ob.parent=root
            ob.matrix_parent_inverse=Matrix.Identity(4)
            ob.matrix_basis=Matrix.Translation((-x,-y,-z))@src.matrix_basis
            g['layer'](layers[layer]).objects.link(ob)
            objects.append((layer,ob))
    # Remove unlinked source placements. The mesh data and material overrides are local.
    bpy.data.batch_remove([ob for c in lib.collections for ob in c.objects]+list(lib.collections))
    bpy.context.view_layer.update()
    scene['XY_asset_source']=path.name
    scene['XY_fixtures']=json.dumps(count,ensure_ascii=False)
    print('V11',count,len(objects),flush=True)
    if os.getenv('KITS'):
        import v11_export
        v11_export.extract(cache,objects)
    stats={}
    for k in layers:
        mesh=[o.data for o in g['layer'](k).objects if o.type=='MESH']
        stats[k]=[len(mesh),sum(len(m.polygons) for m in mesh),sum(len(m.loops)-2*len(m.polygons) for m in mesh)]
    mesh=set(o.data for o in scene.objects if o.type=='MESH')
    stats['unique']=[len(mesh),sum(len(m.polygons) for m in mesh),sum(len(m.loops)-2*len(m.polygons) for m in mesh)]
    (cache/'counts.json').write_text(json.dumps(dict(instances=count,mesh=stats),ensure_ascii=False,indent=2),encoding='utf-8')
    print(stats,flush=True)
