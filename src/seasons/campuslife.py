# SPDX-License-Identifier: GPL-3.0-only
from studio import *
def pack():
 b.ops.wm.read_factory_settings(use_empty=True)
 r=random.Random(53);g=section('行人 · 实体尺度检查',b.context.scene.collection)
 for j,item in enumerate(json.loads((root/'assets/people/manifest.json').read_text())):
  name=item['name'];path=root/'assets/people'/(name+'.glb')
  if path.stat().st_size<40000:continue
  known=set(D.objects)
  b.ops.import_scene.gltf(filepath=str(path))
  b.context.view_layer.update()
  created=[o for o in D.objects if o not in known]
  obs=[o for o in created if o.type=='MESH'];src=max(obs,key=lambda x:len(x.data.polygons))
  data=src.data.copy();data.transform(src.matrix_world);data.name='Mint · '+name
  pts=np.empty(len(data.vertices)*3,'f');data.vertices.foreach_get('co',pts);p=pts.reshape(-1,3)
  mn=p.min(0);mx=p.max(0)
  print('SHAPE',name,len(obs),np.round(mx-mn,2),len(data.materials),flush=True)
  if (mx[2]-mn[2])<max(mx[0]-mn[0],mx[1]-mn[1]):continue
  p-=np.array([(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,mn[2]]);p*=(1.64 if 'woman' in name else 1.74)/(mx[2]-mn[2]);data.vertices.foreach_set('co',p.flatten())
  for o in created:D.objects.remove(o,do_unlink=True)
  add(name,data,g,((j%7-3)*1.17,0,2.13*(j//7)))
 b.ops.file.pack_all()
 b.ops.wm.save_as_mainfile(filepath=str(root/'stage/pedestrians.blend'),compress=True)
 from climate import setup,gpu
 s=b.context.scene;setup(s,0,gpu());s.camera=add('check',D.cameras.new('front'),s.collection,(0,-12,2),(pi/2,0,0));s.camera.data.type='ORTHO';s.camera.data.ortho_scale=8.75
 s.cycles.samples=8;s.render.resolution_x=1100;s.render.resolution_y=540;s.render.filepath=str(root/'out/figures.png');b.ops.render.render(write_still=True)
def populate(common):
 with D.libraries.load(str(root/'stage/pedestrians.blend')) as (src,dst):
  dst.meshes=[n for n in src.meshes if n.startswith('Mint · ')]
 for index,m in enumerate(dst.meshes):
  # Weight a mild weight shift or step by distance to the estimated hip and spine.
  xyz=np.empty(3*len(m.vertices),'f');m.vertices.foreach_get('co',xyz);q=xyz.reshape(-1,3)
  x,y,z=q.T
  leg=np.clip((.84-z)/.68,0,1)*np.tanh(36*x)
  y+=leg*[.11,.18,-.14,.034,-.095,.13,.04][index%7]
  x+=.03*np.sin(z*1.85+index)*z
  arm=np.clip((abs(x)-.185)/.096,0,1)*np.clip((1.48-z)*3,0,1)*np.clip((z-.56)*5,0,1)
  y-=arm*(.072+.046*np.sign(x))
  m.vertices.foreach_set('co',xyz);m.update()
 group=section('13　行人 · 可关闭',common)
 r=random.Random(45);u=r.uniform
 for j,(x,y,z,t) in enumerate([
 (-500,-237,.053,.3),(-500.9,-237.2,.053,2.5),(-495.7,-238.4,.053,1.9),(-489.4,-242,.053,-.41),(-497.1,-252,.053,1.2),(-496.1,-252,.053,-1.7),(-482.4,-232,.053,.5),(-485,-250,.053,-1.4),(-484.1,-249.77,.053,1.87),(-491.22,-232,.053,2.7),(-480,-242,.053,-1),(-499,-230,.053,-2.1),(-490,-214.8,2.4,.4),(-502,-240,.053,1.9),(-494,-231.4,.053,1),(-501,-260,.053,-.3),(-497.4,-228.8,.053,2),
 (-150,-548,.15,3.33),(-150.68,-548.5,.15,2.7),(-146,-536.5,.052,3.2),(-119.7,-547,.154,.32),(-118.7,-543,.154,-1.48),(-119.5,-543.42,.154,1.5),
 (-440.2,218.1,.796,1.74),(-442.6,217.92,.796,.45),(-441.91,217.3,.796,-.85),(-825.5,-204,.03,1.2),(-824.5,-205,.03,-2.8)]):
  ob=add('访客',dst.meshes[j%len(dst.meshes)],group,(x,y,z),t,u(.937,1.043));ob.display_type='BOUNDS'
if __name__=='__main__':pack()
