# SPDX-License-Identifier: GPL-3.0-only
"""Cinematic studio with a textured concrete sweep and broad reflected strips."""
import bpy as B, math
from mathutils import Vector
from forge import rgb

def configure(scene,size,samples=128):
    scene.render.engine='CYCLES'
    p=B.context.preferences.addons['cycles'].preferences
    scene.cycles.device='CPU'
    for backend in ('OPTIX','CUDA','HIP','METAL','ONEAPI'):
        try:p.compute_device_type=backend;p.refresh_devices()
        except (TypeError,ValueError,RuntimeError):continue
        if any(d.type==backend for d in p.devices):
            for dev in p.devices:dev.use=dev.type==backend
            scene.cycles.device='GPU';break
    print('Render device',[(d.name,d.type) for d in p.devices if d.use],flush=True)
    scene.cycles.samples=samples
    scene.cycles.use_denoising=True
    scene.cycles.adaptive_threshold=.009 if size>=3200 else .033
    scene.cycles.max_bounces=6
    scene.render.resolution_percentage=100
    scene.render.resolution_x=size
    scene.render.resolution_y=round(size*9/16)
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.color_depth='16' if size>=3200 else '8'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'

def mount(scene,angle='hero'):
    stage=B.data.collections.new('Studio');scene.collection.children.link(stage)
    def create(d,xyz,aim=None):
        o=B.data.objects.new(d.name,d);stage.objects.link(o);o.location=xyz
        if aim is not None:o.rotation_euler=(Vector(aim)-o.location).to_track_quat('-Z','Y').to_euler()
        return o
    world=B.data.worlds.new('Softbox')
    world.use_nodes=True;scene.world=world
    world.node_tree.nodes.get('Background').inputs[0].default_value=(.40,.46,.54,1)
    world.node_tree.nodes.get('Background').inputs[1].default_value=.41
    ground=B.data.meshes.new('Apron')
    ground.from_pydata([(-200,-200,-.002),(200,-200,-.002),(200,200,-.002),(-200,200,-.002)],[],[(0,1,2,3)])
    surf=B.data.materials.new('Concrete');surf.use_nodes=True
    n=surf.node_tree.nodes;link=surf.node_tree.links.new
    p=n.get('Principled BSDF')
    p.inputs['Roughness'].default_value=.87
    tex=n.new('ShaderNodeTexCoord')
    def noise(size,detail):
        a=n.new('ShaderNodeTexNoise')
        a.inputs['Scale'].default_value=size;a.inputs['Detail'].default_value=detail
        link(tex.outputs['Object'],a.inputs[0]);return a.outputs[0]
    mottled=noise(.68,9);grain=noise(173,4)
    m=n.new('ShaderNodeMixRGB');m.inputs[0].default_value=.43
    link(mottled,m.inputs[1]);link(grain,m.inputs[2])
    ramp=n.new('ShaderNodeValToRGB');link(m.outputs[0],ramp.inputs[0])
    a,b=ramp.color_ramp.elements
    a.position=.25;a.color=rgb('282A28')
    b.position=.75;b.color=rgb('75736E')
    link(ramp.outputs[0],p.inputs['Base Color'])
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.34;bump.inputs['Distance'].default_value=.002
    link(grain,bump.inputs['Height']);link(bump.outputs[0],p.inputs['Normal'])
    ground.materials.append(surf);create(ground,(0,0,0))
    def panel(name,location,energy,size,height,color,aim=(0,0,1)):
        light=B.data.lights.new(name,'AREA')
        light.shape='RECTANGLE';light.size=size;light.size_y=height
        light.energy=energy;light.color=color
        create(light,location,aim)
    panel('Key',(5,-6,10),2650,7,4,(1,.88,.72))
    panel('Ribbon',(-4,5,6.2),4200,10,2,(.80,.90,1),(-1,0,1.6))
    panel('Fill',(-6,-4,3.6),800,5,3,(.73,.86,1))
    panel('Front',(8,4,3),420,4,2,(1,.98,.92))
    panel('Floor',(-7,13,6),2400,13,3,(.78,.86,1),(-9,12,0))
    cam=B.data.cameras.new('Aircraft studio');cam.clip_start=.03;cam.clip_end=500
    position,target,lens={
      'hero':((16,-24,8.7),(-.86,0,2.3),57),
      'side':((.4,-29,5),(-.68,0,2.15),51),
      'rear':((17,24,12.95),(.08,0,2.12),58),
      'top':((.1,-.01,35),(.1,0,0),53),
      'detail':((4.3,-5.9,4.55),(.54,0,2.09),71),
      'gear':((6.8,-6.8,1.43),(1.59,-1.36,.68),64)
    }[angle]
    cam.lens=lens;scene.camera=create(cam,position,target)
    return stage

def render(scene,path):
    scene.render.filepath=str(path)
    B.ops.render.render(write_still=True)
