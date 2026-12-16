import mathutils
from pathlib import Path
import bpy as b
p=Path(b.data.filepath).parent
s=b.context.scene
parents=[o for o in s.objects if o.type=='EMPTY']
for j in parents:
 for c in j.children:c.hide_render=True
 if j.location.y>.001:continue
 r=j.location.x
 for c in j.children:c.hide_render=False
 print(j.name, 'dims', [round((max((o.matrix_world@mathutils.Vector(c))[i] for o in j.children for c in o.bound_box)-min((o.matrix_world@mathutils.Vector(c))[i] for o in j.children for c in o.bound_box))*1000) for i in range(3)])
from mathutils import Vector
for i,j in enumerate([o for o in parents if o.location.y==0]):
 j.location.x=0;j.location.y=(i%3-1)*2.16;j.location.z=1.49 if i<3 else 0
for m in b.data.materials:
 m.use_nodes=True
 n=m.node_tree.nodes.get('Principled BSDF')
 n.inputs['Base Color'].default_value=m.diffuse_color;n.inputs['Roughness'].default_value=m.roughness;n.inputs['Metallic'].default_value=m.metallic
s.world=b.data.worlds.new('棚');s.world.use_nodes=True;s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.65,.69,.73,1)
for loc,power,size in [((-3,-3,5),310,4),((-1,4,4),520,3),((1,0,4),180,2)]:
 b.ops.object.light_add(type='AREA',location=loc)
 obj=b.context.object;obj.data.energy=power;obj.data.shape='DISK';obj.data.size=size;obj.rotation_euler=(Vector((0,0,1))-obj.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(-10,0,1.397));cam=b.context.object;s.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=6.52;cam.rotation_euler=Vector((1,0,0)).to_track_quat('-Z','Y').to_euler()
s.render.engine='CYCLES';s.cycles.samples=5;s.cycles.use_denoising=True;s.render.resolution_percentage=100;s.render.resolution_x=1728;s.render.resolution_y=808
s.render.filepath=str(p/'侧面尺寸复核.png');b.ops.render.render(write_still=True)
