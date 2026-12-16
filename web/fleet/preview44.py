import bpy,math,mathutils
from pathlib import Path
b=bpy;s=b.context.scene
p=Path(b.data.filepath).parent
parents=[o for o in s.objects if o.type=='EMPTY']
meshes=[o for o in s.objects if o.type=='MESH']
assert len(parents)==14 and not b.data.libraries
assert sum(bool(o['游戏牌号']!='无') for o in parents)==9
assert all(len(m.data.polygons)>0 for m in meshes)
print('Blender verified',len(parents),len(meshes),len(b.data.materials))
for o in parents:
 if o.location.y>0.01:
  for child in o.children:child.hide_render=True
for m in b.data.materials:
 m.use_nodes=True
 n=m.node_tree.nodes.get('Principled BSDF')
 n.inputs['Base Color'].default_value=m.diffuse_color
 n.inputs['Roughness'].default_value=m.roughness
 n.inputs['Metallic'].default_value=m.metallic
b.ops.mesh.primitive_plane_add(size=100,location=(0,0,-.0001))
floor=b.context.object;mat=b.data.materials.new('地台');mat.use_nodes=True;mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.44,.491,.446,1);floor.data.materials.append(mat)
s.world=b.data.worlds.new('棚');s.world.use_nodes=True;s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.6,.69,.78,1)
for loc,power,size in [((4,-3,4),448,5),((-4,2,5),620,4),((0,4,2),210,3)]:
 b.ops.object.light_add(type='AREA',location=loc)
 obj=b.context.object;obj.data.energy=power;obj.data.shape='DISK';obj.data.size=size;obj.rotation_euler=(mathutils.Vector((0,0,.4))-obj.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(6,17,6));cam=b.context.object;s.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=8.1;cam.rotation_euler=(mathutils.Vector((0,0,.56))-cam.location).to_track_quat('-Z','Y').to_euler()
s.render.engine='CYCLES';s.cycles.samples=8;s.cycles.use_denoising=True;s.render.resolution_percentage=100;s.render.resolution_x=1850;s.render.resolution_y=644
s.render.filepath=str(p/'校园车库.png');b.ops.render.render(write_still=True)
