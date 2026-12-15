# SPDX-License-Identifier: MIT
"""五山来信 · 紫荆桥独立模型 R74.3，单位米，+X 东、+Y 北、+Z 上。

单文件使用，无须网络、额外素材或插件。用 Blender 5.2.2 后台运行。
    blender -b --factory-startup --python-exit-code 1 -P build_zijing.py
    blender -b --factory-startup --python-exit-code 1 -P build_zijing.py -- --out my_bridge --preview

输出 zijing.blend 和验证报告。--preview 另渲染三个机位。
--out 可指定独立目录。默认仅在脚本所在目录写入，如有同名工程会停止。
桥头与桥墩采样来自 R74.3 网页高程网格。模型覆盖桥体和桥头引坡。灯光、相机和中性底板是独立展示集合。
路网基础数据 © OpenStreetMap contributors, ODbL 1.0
https://www.openstreetmap.org/copyright
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

# WebGL grade.gz SHA-256 876fabdb7a7dac322a744051c71d1d74b44c41e83ee250702374c537e21c75b8
# Local R74.3 elevations, centimetres, 2 m spacing. Rows go south from
# y=-473. The two patches start at x=307 and x=555. Only the bridge
# approaches need a terrain lookup; the spans have their own profiles.
WEST = ((915,917,920,926),(913,915,918,920),(913,915,916,917),
        (913,915,916,917),(913,915,916,917),(913,915,916,916),
        (912,912,912,913),(911,912,912,913),(910,911,911,911),
        (908,909,909,908),(906,906,906,905))
EAST = ((919,924,926,927),(929,932,933,932),(933,934,935,934),
        (935,934,935,934),(935,934,934,933),(935,934,933,932),
        (935,935,933,932),(935,938,935,934),(945,945,942,940),
        (990,986,983,981),(1032,1029,1026,1025))
# Pier stations paired with terrain samples at the same points, metres.
PIERS = {
    'south': ((368.177,8.981313053262),(392.343,8.182669258699),(417.438,6.969358254649),
              (439.745,8.229547783377),(462.982,7.825489714091),(487.148,7.515176532879),
              (512.243,8.564115837310)),
    'north': ((369.319,9.466799964159),(395.262,8.300295553769),(420.278,7.032365044622),
              (442.515,8.008564719182),(464.751,7.531887526582),(487.915,7.114502288080),
              (507.372,7.358614603766),(526.829,7.495777300527))
}
ORIGIN = (433,-482,10)
STEP = (.004,.0004,.0004)
BAYS = 96
ARCH_RISE = 6.236
SLAB_DEPTH = 1.25

def ground(x,y):
    grid,west = (WEST,307) if x<311.5 else (EAST,555)
    u,v = (x-west)/2,(-473-y)/2
    i,j = int(u),int(v)
    a,b = u-i,v-j
    return .01*((1-b)*((1-a)*grid[j][i]+a*grid[j][i+1])
                +b*((1-a)*grid[j+1][i]+a*grid[j+1][i+1]))

def center(x,side):
    if side=='north':
        return -480.489+(x-310.948)*2.282/244.603
    return -487.355+(x-311.48)*3.566/243.518

def median(x):
    return (center(x,'north')+center(x,'south'))*.5

def smooth(t):
    return t*t*(3-2*t)

def span(x,side):
    if side=='north':
        u,base,rise = (x-310.948)/244.603,9.298062,.185425
    else:
        u,base,rise = (x-311.48)/243.518,9.264850,.229576
    u = min(1,max(0,u))
    return base+rise*smooth(u)+ARCH_RISE*math.sin(math.pi*u)**1.64

def deck(x,y,side):
    z=span(x,side)
    if 311.5<=x<=555:
        return z
    entry=ground(x,y)+(-.0625 if x<311.5 else .03125*min(1,(-y-476)*.5))
    return entry+(z-entry)*smooth((x-307)/4.5 if x<311.5 else (559-x)/4)

def geometry():
    """Recreate the 3D sections and weld identical vertices per editable part."""
    parts={}
    lookup={}
    def quad(side,material,a,b,c,d,kind=None):
        name=side+'/'+(kind or material)
        part=parts.setdefault(name,dict(name=name,material=material,vertices=[],faces=[]))
        index=lookup.setdefault(name,{})
        ids=[]
        for p in (a,b,c,d):
            # Match the signed-short WebGL cell, including its rounding rule.
            key=tuple(math.floor((v-o)/s+.5) for v,o,s in zip(p,ORIGIN,STEP))
            if key not in index:
                index[key]=len(index)
                part['vertices'].append(key)
            ids.append(index[key])
        for face in (ids[:3],[ids[2],ids[3],ids[0]]):
            if len(set(face))==3:
                part['faces'].append(face)

    def beam(side,mat,start,end,width,top,bottom,first=True,last=True,kind=None):
        x,y,z=start
        X,Y,Z=end
        a=(x,y-width,z+bottom);b=(x,y+width,z+bottom)
        c=(x,y+width,z+top);d=(x,y-width,z+top)
        A=(X,Y-width,Z+bottom);B=(X,Y+width,Z+bottom)
        C=(X,Y+width,Z+top);D=(X,Y-width,Z+top)
        for face in ((d,D,C,c),(a,A,D,d),(b,c,C,B),(a,b,B,A)):
            quad(side,mat,*face,kind)
        if first:
            quad(side,mat,a,d,c,b,kind)
        if last:
            quad(side,mat,A,B,C,D,kind)

    def box(side,mat,x,y,z,length,width,height,kind=None):
        beam(side,mat,(x-length/2,y,z),(x+length/2,y,z),width/2,height,0,kind=kind)

    for side,rows in PIERS.items():
        for k,(x,height) in enumerate(rows,1):
            y=center(x,side)
            top=span(x,side)-SLAB_DEPTH
            bottom=height-1.8
            name=f'pier-{k:02}'
            box(side,'concrete',x,y,bottom,1.68,1.58,top-bottom-.55,name)
            box(side,'concrete',x,y,top-.67,2.04,4.46,.75,name)

    west,east=311.06,555.55
    stations=[307,308,309,310]
    stations.extend(west+(east-west)*k/(BAYS*2) for k in range(BAYS*2+1))
    stations.extend((556.5,557.5,558.25,559))
    for i,(x,X) in enumerate(zip(stations,stations[1:]),1):
        inside=x>=west and X<=east
        first,last=x==west,X==east
        def rail(side,y,z,Y,Z):
            args=(x,y,z),(X,Y,Z)
            beam(side,'concrete',*args,.205,.165,-.095,first,last,'curb')
            beam(side,'rail',*args,.080,1.03,.9,first,last)
            beam(side,'rail',*args,.052,.608,.52,first,last)
            if i%2:
                box(side,'post',x+.08 if first else x,y,z+.16,.146,.146,.80)
            if last:
                box(side,'post',X-.08,Y,Z+.16,.146,.146,.80)
        for side,sign in (('south',-1),('north',1)):
            y,Y=center(x,side),center(X,side)
            z,Z=deck(x,y,side),deck(X,Y,side)
            a,A=y+sign*3.32,Y+sign*3.32
            b,B=median(x),median(X)
            def paving(left,right,Left,Right,mat):
                p=(x,left,deck(x,left,side));q=(X,Left,deck(X,Left,side))
                u=(X,Right,deck(X,Right,side));v=(x,right,deck(x,right,side))
                quad(side,mat,*((p,q,u,v) if sign==1 else (v,u,q,p)))
            if inside:
                l,r=y+sign*2.71,y+sign*2.81
                L,R=Y+sign*2.71,Y+sign*2.81
                paving(b,l,B,L,'surface')
                paving(l,r,L,R,'stripe')
                paving(r,a,R,A,'surface')
                rail(side,y+sign*3.115,z,Y+sign*3.115,Z)
            else:
                dy,dY=(a-b)/12,(A-B)/12
                for j in range(12):
                    paving(b+j*dy,b+(j+1)*dy,B+j*dY,B+(j+1)*dY,'surface')
            base,Base=z-SLAB_DEPTH,Z-SLAB_DEPTH
            p,q,u,v=(x,a,base),(X,A,Base),(x,b,base),(X,B,Base)
            edge,Edge=(x,a,deck(x,a,side)),(X,A,deck(X,A,side))
            quad(side,'concrete',*((u,p,q,v) if sign==1 else (v,q,p,u)),'slab')
            quad(side,'concrete',*((edge,Edge,q,p) if sign==1 else (p,q,Edge,edge)),'slab')
            if i==1:
                quad(side,'concrete',u,p,edge,(x,b,deck(x,b,side)),'slab')
            if i==len(stations)-1:
                quad(side,'concrete',q,v,(X,B,deck(X,B,side)),Edge,'slab')
        m,M=median(x),median(X)
        for depth,mat,kind in [(SLAB_DEPTH,'concrete','slab'),(0,'surface','surface')]:
            if depth or not inside:
                quad('median',mat,(x,m,deck(x,m,'north')-depth),(X,M,deck(X,M,'north')-depth),
                     (X,M,deck(X,M,'south')-depth),(x,m,deck(x,m,'south')-depth),kind)
        if inside:
            rail('median',m,max(span(x,'north'),span(x,'south')),M,max(span(X,'north'),span(X,'south')))
    return list(parts.values())


# Compare winding, material and all three coordinates of every exported
# triangle. Sorting removes ordering differences between Blender objects.
WEBGL_SHA256 = "fc9f4756c89e9a057a580b013dd7594567390fe647a2f41c48b65b42c88b338a"

def signature(parts):
    triangles=sorted((p['material'],tuple(p['vertices'][i] for i in f))
                     for p in parts for f in p['faces'])
    return hashlib.sha256(json.dumps(triangles,separators=(',',':')).encode()).hexdigest()

def main():
    import bpy
    from mathutils import Vector
    if not bpy.app.background:
        raise RuntimeError('请使用 Blender 后台模式执行，保留当前打开的工程。')
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,default=Path(__file__).resolve().parent)
    parser.add_argument('--preview',action='store_true')
    parser.add_argument('--replace',action='store_true',help='覆盖同目录中此前生成的同名文件')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    HERE=args.out.expanduser().resolve()
    HERE.mkdir(parents=True,exist_ok=True)
    targets=['zijing.blend','validation.json']
    if args.preview:
        targets.extend(['preview.png','deck.png','piers.png'])
    if not args.replace and any((HERE/f).exists() for f in targets):
        raise FileExistsError('已有同名成果，请使用 --out 指定新目录。')
    DATA={'parts':geometry(),'origin':ORIGIN,'step':STEP,
          'coordinate_system':'Campus local metres, +X east, +Y north, +Z up',
          'attribution':'© OpenStreetMap contributors (ODbL 1.0) — https://www.openstreetmap.org/copyright'}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = '紫荆桥 · 五山 R74.3'
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    scene['source'] = 'SCAU Four Seasons / web/src/grade.js / R74.3 / independent bridge'
    scene['coordinate_system'] = DATA['coordinate_system']
    scene['attribution'] = DATA['attribution']
    scene['osm_ways'] = '188244779 / 853584765'
    scene['scope'] = 'Bridge and ramps only. The ground plane is for studio lighting.'
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.resolution_percentage = 100
    scene.render.filepath = '//preview.png'
    scene.render.use_stamp_filename = False
    scene.render.use_stamp_date = False
    scene.render.use_stamp_note = False
    scene.render.use_stamp = False
    scene.render.use_file_extension = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.world = bpy.data.worlds.new('冷色天光')
    if bpy.app.version<(5,0,0): scene.world.use_nodes=True
    sky = scene.world.node_tree.nodes.get('Background')
    sky.inputs['Color'].default_value = (.80,.87,1.00,1)
    sky.inputs['Strength'].default_value = .64

    def collection(name,parent=None):
        c = bpy.data.collections.new(name)
        (parent or scene.collection).children.link(c)
        return c

    assembly = collection('紫荆桥 · 可追加至校园')
    zones = {'south':collection('01 南幅 · 188244779',assembly),
             'north':collection('02 北幅 · 853584765',assembly),
             'median':collection('03 共用分隔带',assembly)}
    studio = collection('展示 · 摄影与灯光')
    floor = collection('展示 · 可隐藏衬底',studio)
    labels = {'south':'南幅','north':'北幅','median':'中央'}
    names = {'surface':'沥青铺装','rail':'护栏横梁','curb':'路缘石','stripe':'边线','post':'护栏立柱','slab':'桥板'}
    palette = {
        'surface':('路面 · 沥青',(121,123,119),.85,0,45,.002),
        'concrete':('混凝土 · 浅砂灰',(181,173,153),.78,0,12,.0009),
        'rail':('镀锌栏杆',(164,176,175),.32,.46,0,0),
        'stripe':('反光边线',(225,222,194),.56,0,0,0),
        'post':('栏杆立柱',(131,145,145),.41,.37,0,0),
        'floor':('衬底 · 雾青',(184,201,202),.93,0,0,0)
    }

    def material(label,rgb,roughness,metallic,scale,depth):
        m = bpy.data.materials.new(label)
        if bpy.app.version<(5,0,0): m.use_nodes=True
        nodes,links=m.node_tree.nodes,m.node_tree.links
        shader = nodes.get('Principled BSDF')
        color = tuple(((component/255+.055)/1.055)**2.4 for component in rgb)+(1.0,)
        m.diffuse_color = color
        shader.inputs['Base Color'].default_value = color
        shader.inputs['Roughness'].default_value = roughness
        shader.inputs['Metallic'].default_value = metallic
        if scale:
            tex=nodes.new('ShaderNodeTexCoord');tex.location=(-900,100)
            noise=nodes.new('ShaderNodeTexNoise');noise.location=(-680,100)
            noise.inputs['Scale'].default_value=scale
            noise.inputs['Detail'].default_value=3
            bump=nodes.new('ShaderNodeBump');bump.location=(-390,50)
            bump.inputs['Distance'].default_value=depth
            bump.inputs['Strength'].default_value=.42
            links.new(tex.outputs['Object'],noise.inputs['Vector'])
            links.new(noise.outputs['Fac'],bump.inputs['Height'])
            links.new(bump.outputs['Normal'],shader.inputs['Normal'])
        return m

    materials={key:material(*params) for key,params in palette.items()}
    for part in DATA['parts']:
        zone,kind=part['name'].split('/')
        label='桥墩 '+kind[-2:] if kind.startswith('pier-') else names[kind]
        name=labels[zone]+' · '+label
        points=[tuple(o+v*d for o,v,d in zip(DATA['origin'],vertex,DATA['step'])) for vertex in part['vertices']]
        center=tuple((min(col)+max(col))*.5 for col in zip(*points))
        vertices=[tuple(v-c for v,c in zip(p,center)) for p in points]
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(vertices,[],part['faces'])
        mesh.update()
        assert not mesh.validate(), part['name']
        obj=bpy.data.objects.new(name,mesh)
        obj.location=center
        obj['part']=part['name']
        obj['material_key']=part['material']
        zones[zone].objects.link(obj)
        mesh.materials.append(materials[part['material']])

    # Separate the studio from the bridge. Appending the bridge collection alone
    # preserves the R74.3 world transform without bringing in lights or scenery.
    ground=bpy.data.meshes.new('展示衬底')
    ground.from_pydata([(-500,-500,0),(500,-500,0),(500,500,0),(-500,500,0)],[],[(0,1,2,3)])
    ground.update()
    ground.materials.append(materials['floor'])
    obj=bpy.data.objects.new('展示衬底 · 非实景地形',ground)
    obj.location=(433,-482,7.73)
    floor.objects.link(obj)
    obj.hide_select=True

    def point_at(o,target):
        o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()

    def camera(name,eye,target,size=None,lens=43):
        data=bpy.data.cameras.new(name)
        obj=bpy.data.objects.new(name,data)
        obj.location=eye
        point_at(obj,target)
        if size:
            data.type='ORTHO'
            data.ortho_scale=size
        else:
            data.lens=lens
        data.clip_end=2000
        data.clip_start=.03
        studio.objects.link(obj)
        return obj

    overview=camera('01 全桥轴测',(608,-599,78),(433,-482,10.65),181)
    detail=camera('02 桥面与护栏',(375,-491.5,17.7),(418,-481.5,14.8),lens=40)
    section=camera('03 桥墩与梁底',(397,-516,9.7),(424,-482,11.4),lens=39)
    sun=bpy.data.lights.new('日光','SUN')
    sun.energy=3.2
    sun.angle=math.radians(6)
    sun.color=(1,.9,.76)
    light=bpy.data.objects.new('日光',sun)
    light.location=(396,-544,69)
    point_at(light,(433,-482,10))
    studio.objects.link(light)
    scene.camera=overview
    scene.render.resolution_x=2400
    scene.render.resolution_y=1080
    scene.cursor.location=(433,-482,10)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                s=area.spaces.active
                s.clip_end=4000
                s.clip_start=.02
                s.region_3d.view_location=(433,-482,10)
                s.region_3d.view_distance=148
                s.region_3d.view_rotation=overview.rotation_euler.to_quaternion()
                s.shading.color_type='MATERIAL'
                s.overlay.show_floor=False
                s.overlay.show_extras=False
                s.overlay.show_cursor=False
                s.overlay.show_axis_x=False
                s.overlay.show_axis_y=False
                s.region_3d.view_perspective='CAMERA'
    bpy.context.view_layer.update()
    notes=bpy.data.texts.new('先读我 · 紫荆桥')
    notes.from_string('''五山来信 · 紫荆桥 R74.3
    只包含紫荆桥和两头引坡。桥面、护栏、立柱、边线、墩身和盖梁均可编辑。
    追加到校园时选择集合「紫荆桥 · 可追加至校园」。原点沿用五山校园本地坐标，单位米。
    展示衬底仅供观察阴影，桥下道路、地形和其他校园建筑不在此文件内。
    初始几何已对照 R74.3 网页实际上传的桥梁网格。材质为 Blender 中的独立近似。
    © OpenStreetMap contributors, ODbL 1.0
    https://www.openstreetmap.org/copyright
    ''')
    bpy.context.preferences.filepaths.save_version=0

    output=HERE/'zijing.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(output),compress=False)
    bpy.ops.wm.open_mainfile(filepath=str(output),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    readback=[]
    max_error=0
    for obj in scene.objects:
        if 'part' not in obj:
            continue
        points=[]
        for vertex in obj.data.vertices:
            world=obj.matrix_world @ vertex.co
            key=tuple(round((v-o)/s) for v,o,s in zip(world,ORIGIN,STEP))
            max_error=max(max_error,max(abs(v-o-k*s) for v,o,k,s in zip(world,ORIGIN,key,STEP)))
            points.append(key)
        faces=[tuple(p.vertices) for p in obj.data.polygons]
        readback.append(dict(name=obj['part'],material=obj['material_key'],vertices=points,faces=faces))
    digest=signature(readback)
    assert digest==signature(DATA['parts']), 'Saved meshes do not match the input'
    assert not bpy.data.libraries and all(not img.filepath for img in bpy.data.images)
    report={
        'scope':'Zijing Bridge R74.3 only',
        'blender':bpy.app.version_string,
        'readback':True,
        'triangle_sha256':digest,
        'matches_original_webgl':digest==WEBGL_SHA256,
        'mesh_objects':len(readback),
        'piers':sum('/pier-' in p['name'] for p in readback),
        'triangles':sum(len(p['faces']) for p in readback),
        'max_coordinate_roundoff_mm':round(1000*max_error,5),
        'attribution':DATA['attribution']}
    (HERE/'validation.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
    print(json.dumps(report,ensure_ascii=False),flush=True)
    if args.preview:
        cameras=sorted((o for o in scene.objects if o.type=='CAMERA'),key=lambda o:o.name)
        for cam,label,w,h in zip(cameras,('preview','deck','piers'),(2400,1800,1800),(1080,1080,1080)):
            scene.camera=cam
            scene.render.resolution_x=w
            scene.render.resolution_y=h
            scene.render.filepath=str(HERE/(label+'.png'))
            bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    main()
