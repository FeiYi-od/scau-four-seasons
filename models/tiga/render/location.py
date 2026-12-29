# SPDX-License-Identifier: GPL-3.0-only
"""Campus portraits. Run with Blender -b -P location.py -- yan 1280 10 reach."""
import sys,math,time,os,hashlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from import_model import *
from math import radians, sin, cos
base=out
sources={'qn':'qilin-36.blend','th':'Tianhe.blend','yan':'yanshan-8.blend','hua':'huashan-12-13.blend'}
args=sys.argv[sys.argv.index('--')+1:]
site,limit,spp=args[:3];limit=int(limit);spp=int(spp)
b.ops.wm.open_mainfile(filepath=str(base/sources[site]),load_ui=False,use_scripts=False)
s=b.context.scene;s.timeline_markers.clear()
offset=Matrix.Identity(4)
s.render.fps=24;s.render.fps_base=1.
for o in list(s.objects):
    if o.type in {'LIGHT','VOLUME'}:o.hide_render=True
s.render.use_sequencer=False
s.render.use_border=False
p=b.context.preferences.addons['cycles'].preferences
p.compute_device_type='OPTIX';p.refresh_devices()
for d in p.devices:d.use=d.type=='OPTIX'
gpu=[d.name for d in p.devices if d.use];pp('Optix devices',gpu);assert gpu
s.render.engine='CYCLES';c=s.cycles;c.device='GPU'
s.render.use_persistent_data=True
s.use_nodes=False
s.render.use_compositing=False
s.render.film_transparent=False;s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
s.render.image_settings.compression=12
s.render.image_settings.color_mode='RGB'
s.render.image_settings.color_depth='8'
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
c.use_denoising=True;c.denoiser='OPTIX';c.denoising_use_gpu=True
c.samples=spp;c.max_bounces=5;c.diffuse_bounces=3;c.glossy_bounces=3;c.transparent_max_bounces=12
c.use_adaptive_sampling=True;c.adaptive_threshold=.016 if limit>=16000 else .021 if limit>3000 else .05;c.adaptive_min_samples=min(7 if limit>=16000 else 5,spp)
c.sample_clamp_indirect=5;c.use_auto_tile=True;c.tile_size=2048
if limit>=8192:s.render.use_persistent_data=False
s.render.filter_size=1.34
def sky():
    global sun,rot,bg,veil
    for o in s.objects:
        if o.type=='LIGHT' and o.data.type=='SUN':o.hide_render=True
    sun=b.data.objects.new('Light · 48 degrees',b.data.lights.new('soft shadows','SUN'));s.collection.objects.link(sun)
    sun.data.angle=radians(2.0);sun.data.color=(1,.914,.80)
    s.world=b.data.worlds.new('Kloofendal 48d · ambient and reflection');s.world.use_nodes=True
    t=s.world.node_tree;N=t.nodes.new;L=t.links.new;bg=t.nodes['Background']
    rot=N('ShaderNodeVectorRotate');rot.rotation_type='Z_AXIS'
    L(N('ShaderNodeTexCoord').outputs['Generated'],rot.inputs['Vector'])
    tex=N('ShaderNodeTexEnvironment');tex.image=b.data.images.load(str(out/'sky.hdr'));L(rot.outputs[0],tex.inputs['Vector'])
    # Replace the small, extremely bright solar disk with a matched area of direct sun for low-noise shadows.
    cap=N('ShaderNodeVectorMath');cap.operation='MINIMUM';cap.inputs[1].default_value=(10,10,10);L(tex.outputs[0],cap.inputs[0])
    veil=N('ShaderNodeMixRGB');veil.inputs[2].default_value=(.79,.85,.93,1);L(cap.outputs[0],veil.inputs[1]);L(veil.outputs[0],bg.inputs[0])
    bright=N('ShaderNodeMixRGB');bright.inputs[1].default_value=(1.09,)*3+(1,);bright.inputs[2].default_value=(1.78,)*3+(1,)
    L(N('ShaderNodeLightPath').outputs['Is Camera Ray'],bright.inputs[0]);L(bright.outputs[0],bg.inputs[1])
def sunlight(deg=0,power=3.35,over=.06,ev=.19,elevation=48):
    a=radians(deg)
    rot.inputs['Angle'].default_value=radians(-34.28)-a
    sun.rotation_euler=Vector((-cos(radians(elevation))*cos(a),-cos(radians(elevation))*sin(a),-sin(radians(elevation)))).to_track_quat('-Z','Y').to_euler()
    sun.data.energy=power;veil.inputs[0].default_value=over;s.view_settings.exposure=ev
def detail():
    for m in b.data.materials:
        if not m.name.startswith('Tiga_HD_'):continue
        name=m.name[8:]
        t=m.node_tree;N=t.nodes.new;L=t.links.new
        bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED');i=bs.inputs
        body=name=='Body_Multi'
        if 'Glow' in name:
            eye='Eye' in name
            f=N('ShaderNodeLayerWeight');mp=N('ShaderNodeMapRange')
            L(f.outputs['Facing'],mp.inputs[0]);mp.inputs['To Min'].default_value=8.4 if eye else 14.7;mp.inputs['To Max'].default_value=1.63 if eye else 6.12
            cover=next(n for n in t.nodes if n.type=='TEX_IMAGE')
            mix=N('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
            L(cover.outputs[0],mix.inputs[1]);mix.inputs[2].default_value=(1,.787,.528,1)
            L(mix.outputs[0],i['Emission Color'])
            i['Roughness'].default_value=.208 if eye else .197
            i['Specular IOR Level'].default_value=.35 if eye else .234
            # Faint particulate diffusion behind the milky eye lenses and the blue optical dome.
            noise=N('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=195 if eye else 28;noise.inputs['Detail'].default_value=3.5
            L(N('ShaderNodeTexCoord').outputs['Generated'],noise.inputs[0])
            diffuse=N('ShaderNodeMapRange');diffuse.inputs[3].default_value=.71 if eye else .38;diffuse.inputs[4].default_value=1.18 if eye else 1.47
            L(noise.outputs[0],diffuse.inputs[0])
            g=N('ShaderNodeMath');g.operation='MULTIPLY';L(mp.outputs[0],g.inputs[0]);L(diffuse.outputs[0],g.inputs[1]);L(g.outputs[0],i['Emission Strength'])
            if not eye:
                grad=N('ShaderNodeValToRGB');r=grad.color_ramp
                r.elements[0].color=(.002,.58,1,1);r.elements[1].color=(.002,.46,.94,1)
                L(f.outputs['Facing'],grad.inputs[0]);L(grad.outputs[0],mix.inputs[2])
            continue
        co=N('ShaderNodeTexCoord');q=N('ShaderNodeTexNoise');q.inputs['Scale'].default_value=540 if body else 300
        q.inputs['Detail'].default_value=3.3;q.inputs['Roughness'].default_value=.61
        L(co.outputs['Generated'],q.inputs['Vector'])
        bump=N('ShaderNodeBump');bump.inputs['Distance'].default_value=.009 if body else .0023;bump.inputs['Strength'].default_value=.29 if body else .18
        L(q.outputs['Fac'],bump.inputs['Height']);L(bump.outputs[0],i['Normal'])
        rough=.431 if body else (.408 if 'Gold' in name else .407 if 'Mask' in name else .294 if 'Timer' in name else .416)
        ramp=N('ShaderNodeMapRange');ramp.inputs[3].default_value=rough-.103;ramp.inputs[4].default_value=rough+.103
        L(q.outputs[0],ramp.inputs[0]);L(ramp.outputs[0],i['Roughness'])
        if not body:
            if 'Mask' in name:
                fleck=N('ShaderNodeMixRGB');fleck.blend_type='MULTIPLY';fleck.inputs[0].default_value=.102
                if i['Base Color'].is_linked:L(i['Base Color'].links[0].from_socket,fleck.inputs[1])
                else:fleck.inputs[1].default_value=i['Base Color'].default_value
                L(q.outputs[0],fleck.inputs[2]);L(fleck.outputs[0],i['Base Color'])
                i['Coat Weight'].default_value=.184;i['Coat Roughness'].default_value=.304
                # Three physical scales: faint unevenness from the mould, fine
                # spray stipple, sparse aluminium flake below the varnish.
                # Generated coordinates stay fixed on the mask during the take.
                def grain(scale,layers,depth,strength,previous):
                    n=N('ShaderNodeTexNoise');n.inputs['Scale'].default_value=scale
                    n.inputs['Detail'].default_value=layers;n.inputs['Roughness'].default_value=.54
                    L(co.outputs['Generated'],n.inputs['Vector'])
                    g=N('ShaderNodeBump');g.inputs['Distance'].default_value=depth
                    g.inputs['Strength'].default_value=strength
                    L(n.outputs['Fac'],g.inputs['Height']);L(previous,g.inputs['Normal'])
                    return n.outputs['Fac'],g.outputs['Normal']
                q.inputs['Scale'].default_value=252;q.inputs['Detail'].default_value=2.5
                bump.inputs['Strength'].default_value=.28;bump.inputs['Distance'].default_value=.0039
                mould,under=grain(13,2.6,.020,.245,bump.outputs[0])
                dust,film=grain(1040,1.65,.00165,.20,under)
                L(film,i['Normal'])
                sparse=N('ShaderNodeMapRange');sparse.inputs[1].default_value=.56;sparse.inputs[2].default_value=.74
                sparse.inputs[3].default_value=0;sparse.inputs[4].default_value=1;L(dust,sparse.inputs[0])
                coat=N('ShaderNodeMapRange');coat.inputs[3].default_value=.235;coat.inputs[4].default_value=.392
                L(mould,coat.inputs[0]);L(coat.outputs[0],i['Coat Roughness'])
                glint=N('ShaderNodeMixRGB');glint.inputs[2].default_value=(.965,.976,1.,1.)
                glimmer=N('ShaderNodeMath');glimmer.operation='MULTIPLY';glimmer.inputs[1].default_value=.40
                L(sparse.outputs[0],glimmer.inputs[0]);L(glimmer.outputs[0],glint.inputs[0])
                L(fleck.outputs[0],glint.inputs[1]);L(glint.outputs[0],i['Base Color'])
                finish=N('ShaderNodeMath');finish.operation='MULTIPLY_ADD';finish.inputs[1].default_value=-.081
                L(sparse.outputs[0],finish.inputs[0]);L(ramp.outputs[0],finish.inputs[2]);L(finish.outputs[0],i['Roughness'])
            continue
        # Calibrate the red, violet and silver pigments in linear space as in suit.mjs.
        tex=next(n for n in t.nodes if n.type=='TEX_IMAGE');input0=tex.outputs[0].links[0].to_socket
        split=N('ShaderNodeSeparateColor');L(tex.outputs[0],split.inputs[0]);r,g,bl=split.outputs
        def calc(a,b,op,clamp=False):
            n=N('ShaderNodeMath');n.operation=op;n.use_clamp=clamp
            for k,x in enumerate([a,b]):
                if isinstance(x,(int,float)):n.inputs[k].default_value=x
                else:L(x,n.inputs[k])
            return n.outputs[0]
        v=calc(calc(bl,g,'SUBTRACT'),.795,'DIVIDE',True)
        red=calc(calc(calc(r,g,'SUBTRACT'),calc(v,.082,'MULTIPLY'),'SUBTRACT'),.797,'DIVIDE',True)
        Mix=N('ShaderNodeCombineColor')
        for j,(a,b1,b2) in enumerate([(.96,.423,.046),(.975,.009,.019),(.995,.018,.154)]):
            L(calc(calc(g,a,'MULTIPLY'),calc(calc(red,b1,'MULTIPLY'),calc(v,b2,'MULTIPLY'),'ADD'),'ADD'),Mix.inputs[j])
        L(Mix.outputs[0],input0)
        L(calc(.035,calc(g,.48,'MULTIPLY'),'ADD',True),i['Metallic'])
        i['Coat Weight'].default_value=.072;i['Coat Roughness'].default_value=.442
        i['Specular IOR Level'].default_value=.287
t0=time.time()
items,hero=rig();lo,hi=bounds(items);pp('measured',lo,hi);assert abs(hi[2]-lo[2]-53)<.01
sky();detail()
cam=b.data.objects.new('Street-level lens',b.data.cameras.new('Campus'));s.collection.objects.link(cam)
cam.data.clip_end=1800;cam.data.clip_start=.12
s.camera=cam
# Freeze pose before applying restrained head and shoulder changes in actor space.
arm=b.data.objects['StageRig']
def posebody(pose,frame,look,tilt):
    arm.animation_data.action=None
    for bone in arm.pose.bones:bone.matrix_basis=Matrix.Identity(4)
    arm.animation_data.action=b.data.actions[pose]
    s.frame_set(frame);b.context.view_layer.update()
    mats={bone:bone.matrix_basis.copy() for bone in arm.pose.bones}
    arm.animation_data.action=None
    for bone,mat in mats.items():bone.matrix_basis=mat
    b.context.view_layer.update()
    def turn(name,axis,ang):
        bone=arm.pose.bones[name];M=bone.matrix.copy()
        R=Matrix.Rotation(radians(ang),4,arm.matrix_world.to_quaternion().inverted()@hero.matrix_world.to_quaternion()@Vector(axis))
        bone.matrix=Matrix.Translation(M.translation)@R@Matrix.Translation(-M.translation)@M
        b.context.view_layer.update()
    for n,w in [('neckLower',.30),('neckUpper',.25),('head',.45)]:
        turn(n,(1,0,0),-look*w);turn(n,(0,0,1),tilt*w)
    if pose=='ZeperionBeam':
        # Aim a little below the horizon from the high stance. Rotate both shoulders
        # around the shoulder line so the crossed forearms keep their contact.
        for n in ('Shoulder_L','Shoulder_R'):turn(n,(1,0,0),-17)
    if pose=='Idle':
        turn('Shoulder_L',(1,0,0),-8)
        turn('Shoulder_R',(1,0,0),-15)
        turn('Forearm_L',(1,0,0),7)
def shot(name,place,yaw,eye,at,focal,aspect,light,pose='Idle',frame=0,roll=0,look=14,tilt=0):
    if name not in args[3:]:return
    pp('SHOT',name,'t+',round(time.time()-t0,2))
    s.camera=cam
    hero.matrix_world=offset@Matrix.Translation(place)@Matrix.Rotation(radians(yaw),4,'Z')
    posebody(pose,frame,look,tilt)
    sunlight(*light)
    if name in ('lantern','sunset','reach'):
        sun.data.color=(1,.81,.634);sun.data.angle=radians(3.3)
    else:sun.data.color=(1,.934,.878);sun.data.angle=radians(2.35)
    cam.data.sensor_fit='HORIZONTAL';cam.data.sensor_width=36;cam.data.lens=focal
    cam.location=offset@Vector(eye)
    cam.rotation_euler=(((offset@Vector(at))-cam.location).to_track_quat('-Z','Y').to_matrix()@Matrix.Rotation(radians(roll),3,'Z')).to_euler()
    cam.data.dof.use_dof=True
    cam.data.dof.focus_distance=(Vector(eye)-(Vector(place)+Vector((0,0,47.3)))).length-2.1
    cam.data.dof.aperture_fstop=1.77 if site=='th' else 2.6 if site=='hua' else 3.4
    cam.data.dof.aperture_blades=9
    s.render.resolution_x=limit if aspect>=1 else round(limit*aspect)
    s.render.resolution_y=limit if aspect<=1 else round(limit/aspect)
    prefix=name+'-'+str(limit)
    s.render.filepath=str(out/(prefix+'.png'))
    b.context.view_layer.update()
    if limit<8000 or os.getenv('ONE_FRAME')=='1':
        b.ops.render.render(write_still=True)
    else:
        # A full 16K denoiser can exhaust system RAM. Shift the film plane, keeping the
        # original focal length/aperture and one projection. The inner part of the
        # overlap is blended at the same pixel coordinates in plates.cjs.
        c.use_auto_tile=False;s.render.use_persistent_data=True
        W,H=s.render.resolution_x,s.render.resolution_y
        nx=math.ceil(W/4120);ny=math.ceil(H/4120)
        sw=math.ceil(W/nx);sh=math.ceil(H/ny);pad=48
        w=sw+2*pad;h=sh+2*pad
        s.render.resolution_x=w;s.render.resolution_y=h
        cam.data.sensor_width=36*w/W
        folder=out/(prefix+'-tiles');folder.mkdir(exist_ok=True)
        # Resume only the same scene, model, lens, and render program. An
        # unfinished set cannot be confused with a saved previous exposure.
        model=out.parents[2]/'Wushan-parts'/'tiga'/'迪迦复合型-53米.glb'
        fingerprint=dict(shot=name,site=site,spp=spp,model=hashlib.sha256(model.read_bytes()).hexdigest(),
                         program=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                         scene=(base/sources[site]).stat().st_mtime_ns,
                         importer=hashlib.sha256((out/'import_model.py').read_bytes()).hexdigest())
        fingerprint['building']=hashlib.sha256((base/sources[site]).read_bytes()).hexdigest()
        fingerprint['environment']=hashlib.sha256((out/'sky.hdr').read_bytes()).hexdigest()
        fingerprint['framing']=hashlib.sha256((out/'frames.py').read_bytes()).hexdigest()
        ticket=folder/'pass.json'
        resume=os.getenv('CONTINUE_TILES')=='1' and ticket.is_file() and json.loads(ticket.read_text())==fingerprint
        if not resume:ticket.write_text(json.dumps(fingerprint))
        begin=ticket.stat().st_mtime_ns
        manifest={'width':W,'height':H,'pad':pad,'files':[],'render':fingerprint}
        for j in range(ny):
            for i in range(nx):
                x,y=i*sw,j*sh
                cam.data.shift_x=(x+.5*sw-.5*W)/w
                cam.data.shift_y=(.5*H-y-.5*sh)/w
                target=folder/('%d_%d.png'%(i,j))
                manifest['files'].append([target.name,x,y,min(sw,W-x),min(sh,H-y)])
                s.render.filepath=str(target)
                if not (resume and target.exists() and target.stat().st_mtime_ns>=begin and target.stat().st_size>1000):
                    b.ops.render.render(write_still=True)
                pp('framebuffer',j*nx+i+1,nx*ny,round(time.time()-t0,2))
        (folder/'pixels.json').write_text(json.dumps(manifest))
        cam.data.shift_x=cam.data.shift_y=0
        cam.data.sensor_width=36
    pp('DONE',prefix,'after',round(time.time()-t0,2))

exec(compile((out/'frames.py').read_text(encoding='utf8'),str(out/'frames.py'),'exec'))
pp('ALL DONE',site)
