# SPDX-License-Identifier: MIT
"""Build the editable, texture-packed daylight scene and its fixed camera views."""
import os,sys,bpy,math
from mathutils import Vector, Matrix
import finishes
import json
from pathlib import Path

def read_views(name):
    source=Path(__file__).with_name(name).read_text('utf8')
    return {v['key']:tuple(v['pose']) for v in json.loads(source)}

views=read_views('detail_views.json')
def extra_views():
    return read_views('v11_views.json')

def surface_materials(src):
    for name,strength in zip(finishes.NAMES,finishes.STRENGTH):
        m=bpy.data.materials.new('西园 / '+name);m.use_nodes=True
        t=m.node_tree;link=t.links.new
        shader=t.nodes.get('Principled BSDF')
        def node(kind,x,y):
            n=t.nodes.new('ShaderNode'+kind);n.location=(x,y);return n
        if name=='trim':
            tex=node('TexImage',-600,300)
            tex.image=bpy.data.images.load(str(src/'trim.png'),check_existing=True)
            link(tex.outputs[0],shader.inputs['Base Color'])
            link(tex.outputs[0],shader.inputs['Emission Color'])
            shader.inputs['Emission Strength'].default_value=.2
            shader.inputs['Roughness'].default_value=.58
            yield m
            continue
        def image(suffix,y):
            n=node('TexImage',-970,y)
            n.image=bpy.data.images.load(str(src/(name+suffix+'.jpg')),check_existing=True)
            if suffix:n.image.colorspace_settings.name='Non-Color'
            return n.outputs[0]
        attr=node('VertexColor',-970,555);attr.layer_name='Albedo'
        mul=node('MixRGB',-541,293);mul.blend_type='MULTIPLY'
        mul.inputs[0].default_value=1
        link(image('',300),mul.inputs[1]);link(attr.outputs[0],mul.inputs[2])
        if name=='fascia':
            # Repeat the narrow sampled strip along the metric UV of the drip.
            split=node('SeparateXYZ',-1450,990)
            link(node('TexCoord',-1700,995).outputs['UV'],split.inputs[0])
            join=node('CombineXYZ',-800,980)
            for i,(scale,offset) in enumerate([(1560/2048,482/2048),(87/2048,1948/2048) if src.name=='v11' else (87/1024,932/1024)]):
                wire=split.outputs[i]
                if i==0:
                    wrap=node('Math',-1240,1150);wrap.operation='PINGPONG'
                    wrap.inputs[1].default_value=1
                    link(wire,wrap.inputs[0]);wire=wrap.outputs[0]
                adjust=node('Math',-1030,1190-213*i);adjust.operation='MULTIPLY_ADD'
                link(wire,adjust.inputs[0]);adjust.inputs[1].default_value=scale;adjust.inputs[2].default_value=offset
                link(adjust.outputs[0],join.inputs[i])
            ref=node('TexImage',-550,1040);ref.image=bpy.data.images.load(str(src/'trim.png'),check_existing=True)
            link(join.outputs[0],ref.inputs[0])
            mix=node('MixRGB',-210,880);mix.inputs[0].default_value=.79
            link(mul.outputs[0],mix.inputs[1]);link(ref.outputs[0],mix.inputs[2])
            link(mix.outputs[0],shader.inputs['Base Color'])
        else:link(mul.outputs[0],shader.inputs['Base Color'])
        split=node('SeparateColor',-541,-23)
        link(image('-orm',-37),split.inputs[0]);link(split.outputs[1],shader.inputs['Roughness'])
        norm=node('NormalMap',-541,-294);norm.inputs['Strength'].default_value=strength
        link(image('-n',-366),norm.inputs['Color']);link(norm.outputs[0],shader.inputs['Normal'])
        yield m

def run(g):
    scene=g['scene'];sun=g['sun'];root=g['root'];bg=g['bg']
    dest=root/'output'/('v11' if g['v11'] else 'detail')
    tag=os.getenv('TAG','')
    if tag:dest=root/'cache'/'preview'
    dest.mkdir(exist_ok=True)
    sun.energy=1.65;sun.angle=.39
    sun.color=(1,.941,.841)
    g['base_mat'].diffuse_color=(.125,.123,.115,1)
    # Separate linked horizon trees keep the cutaway free of speculative buildings.
    if g['v11']:
        import xiyuan_v11
        xiyuan_v11.install(g)
    else:
        trees=[ob for ob in g['layer']('07  乔木').objects if ob.name.startswith('乔木 · 榕树 ')]
        backdrop=g['layer']('09  远景树列 · 示意')
        anchors=[(91+j*4.3,23+j*3.8,.46) for j in range(9)]
        anchors+=[(79+j*3.7,42+j*3.8,.22) for j in range(14)]
        anchors+=[(77.55-j*2.78,44.89+j*2.74,.22) for j in range(17)]
        anchors+=[(83.1-j*3.1,53+j*3.05,.23) for j in range(14)]
        anchors+=[(98+j*3.1,-13+j*4.9,-2.) for j in range(9)]
        anchors+=[(3+j*5.8,-33-2*math.sin(j),-5.26) for j in range(12)]
        for i,point in enumerate(anchors):
            ref=trees[3+i%7]
            x,y,z=map(float,ref.name.split()[-3:])
            tree=bpy.data.objects.new('背景树 %02d'%i,ref.data)
            backdrop.objects.link(tree)
            tree.matrix_world=Matrix.Translation(point)@Matrix.Rotation(i*2.36,4,'Z')@Matrix.Scale(1.23+.32*math.sin(i*3.1+.27*i),4)@Matrix.Translation((-x,-y,-z))
    # Low-contrast cloud cover. Light the glass and its surroundings with the same sky.
    t=scene.world.node_tree
    def node(kind,x,y):
        n=t.nodes.new('ShaderNode'+kind);n.location=(x,y);return n
    cloud=node('TexNoise',-790,270)
    for v,n in [('Scale',3.25),('Detail',5.),('Roughness',.62)]:cloud.inputs[v].default_value=n
    t.links.new(node('TexCoord',-1050,242).outputs['Normal'],cloud.inputs[0])
    gradient=node('ValToRGB',-498,251)
    for e,p,c in zip(gradient.color_ramp.elements,[.24,.73],[(.53,.625,.742,1),(1.54,1.68,1.84,1)]):
        e.position=p;e.color=c
    t.links.new(cloud.outputs[0],gradient.inputs[0]);t.links.new(gradient.outputs[0],bg.inputs[0])
    bg.inputs[1].default_value=1.04
    # Fine directional colour variation on wooden frames. Map in world units.
    t2=bpy.data.materials['Joinery'].node_tree
    bs=t2.nodes.get('Principled BSDF')
    wood=t2.nodes.new('ShaderNodeTexNoise');wood.location=(-820,550)
    wood.inputs['Scale'].default_value=1.;wood.inputs['Detail'].default_value=3.7
    scale=t2.nodes.new('ShaderNodeVectorMath');scale.operation='MULTIPLY';scale.location=(-1040,540)
    scale.inputs[1].default_value=(7.,156.,104.)
    xyz=t2.nodes.new('ShaderNodeTexCoord');xyz.location=(-1300,530)
    t2.links.new(xyz.outputs['Object'],scale.inputs[0]);t2.links.new(scale.outputs[0],wood.inputs[0])
    tone=t2.nodes.new('ShaderNodeMixRGB');tone.location=(-391,630)
    tone.blend_type='MULTIPLY';tone.inputs[0].default_value=.295
    t2.links.new(bs.inputs['Base Color'].links[0].from_socket,tone.inputs[1])
    t2.links.new(wood.outputs[0],tone.inputs[2]);t2.links.new(tone.outputs[0],bs.inputs[0])
    for name,power in [('Tubelights',3.8),('Front type',.195),('Illuminated menus',1.22)]:
        bpy.data.materials[name].node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=power
    for n in bpy.data.materials['Facade glazing'].node_tree.nodes:
        if n.type=='BSDF_TRANSPARENT':n.inputs[0].default_value=(.41,.485,.458,1)
        if n.type=='BSDF_PRINCIPLED':
            n.inputs['Base Color'].default_value=(.54,.61,.59,1)
            n.inputs['Roughness'].default_value=.062
    for name in ['Board','Vinyl','Front type','Illuminated menus']:
        tex=bpy.data.materials[name].node_tree
        bs=tex.nodes.get('Principled BSDF')
        bs.inputs['Roughness'].default_value=.58
    if g['v11']:
        bpy.data.materials['西园 / trim'].node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=.48
    powers=[(l,l.energy) for l in bpy.data.lights if l.type=='AREA']
    # A small fill under the stair landing and above the recessed return desk.
    for name,loc,power,size in [('梯口', (63.6,32.71,3.02),41.,1.4),('回收',(-9.65,39.28,8.46),128.,2.15)]:
        data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size
        ob=bpy.data.objects.new(name,data);g['layer']('室内补光').objects.link(ob);ob.location=loc
    scene.view_settings.look='AgX - Medium High Contrast'
    cameras={}
    for key,(x,y,z,a,b,f) in (dict(views,**extra_views()) if g['v11'] else views).items():
        cam=g['cam'] if not cameras else bpy.data.objects.new(key,g['camera'].copy())
        if cameras:g['layer']('08  实拍机位').objects.link(cam)
        cameras[key]=cam;cam.name=key;cam.data.name=key
        cam.location=(x,y,z);cam.data.lens=f
        a,b=map(math.radians,(a,b))
        cam.rotation_euler=Vector((math.sin(a)*math.cos(b),math.cos(a)*math.cos(b),-math.sin(b))).to_track_quat('-Z','Y').to_euler()
    def activate(key):
        scene.camera=cameras[key]
        scene.render.resolution_y=int(scene.render.resolution_x*({'tower':1.19,'stair':.914,'dining':.75,'tray':.83}.get(key,.68)))
        inside=key in ('seats','tray','rows','window','dining','linked','hall','burger','counter','frontStalls')
        for light,base in powers:light.energy=base*(.7 if inside else .088)
        scene.view_settings.exposure={'dining':-.39,'tray':-.07,'window':.12,'tower':-.15,'stair':-.125}.get(key,.02 if inside else -.29)
    if not tag:scene.cycles.adaptive_threshold=.014
    if not tag:scene.cycles.denoiser='OPENIMAGEDENOISE'
    print(scene.cycles.device,flush=True)
    # A saved scene has camera markers. Add these after all still renders,
    # otherwise Blender overrides the requested lens with the first marker.
    requested=sys.argv[sys.argv.index('--detail' if '--detail' in sys.argv else '--v11')+1:]
    for key in sorted(requested,key=lambda key:key=='save'):
        if key=='save':
            activate('entrance')
            scene.render.filepath='//v11/entrance.png' if g['v11'] else '//detail/entrance.png'
            # Timeline markers recall the lens, exposure and daylight balance.
            for i,keyframe in enumerate(cameras,1):
                activate(keyframe)
                marker=scene.timeline_markers.new(keyframe,frame=i);marker.camera=cameras[keyframe]
                for l,_ in powers:l.keyframe_insert('energy',frame=i)
                scene.view_settings.keyframe_insert('exposure',frame=i)
            if g['v11']:
                import v11_lighting
                v11_lighting.balance(scene)
            scene.frame_end=len(cameras)
            scene.frame_set(1);activate('entrance')
            for screen in bpy.data.screens:
                for area in screen.areas:
                    if area.type=='VIEW_3D':
                        space=area.spaces.active
                        space.overlay.show_overlays=False
                        space.shading.color_type='VERTEX'
                        space.region_3d.view_perspective='CAMERA'
            scene.cycles.samples=96;scene.cycles.adaptive_threshold=.015
            scene.cycles.denoiser='OPENIMAGEDENOISE'
            bpy.context.preferences.filepaths.save_version=0
            bpy.ops.file.pack_all()
            bpy.ops.wm.save_as_mainfile(filepath=str(root/'output'/('Xiyuan-v11.blend' if g['v11'] else 'Xiyuan-detail.blend')),compress=True)
            continue
        activate(key)
        scene.render.filepath=str(dest/(tag+key+'.png'))
        print('render',key,flush=True);bpy.ops.render.render(write_still=True)
