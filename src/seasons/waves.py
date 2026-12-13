# SPDX-License-Identifier: GPL-3.0-only
from studio import *
def moving_water(common,mats):
 g=section('14　涟漪 · 重力波与浅滩',common)
 npz=np.load(root/'stage/water.npz')
 old=D.objects['water'];old.hide_render=True;old.hide_viewport=True
 # retain minor pools on the common level
 coords=json.loads((root/'stage/shore.json').read_text())
 for n,ring in coords.items():
  if n in ('hongze','ningyin'):continue
  v=[(x,y,-.55) for x,y in ring[:-1]]
  add('水面 · '+n,mesh(n,v,[list(range(len(v)))[::-1]],[mats['water']]),g)
 for lake in ['hongze','ningyin']:
  xy=npz[lake+'p'];f=npz[lake+'f'];count=len(xy)
  x,y=xy.T;v=np.column_stack([x,y,np.full(count,-.55,'f')])
  data=D.meshes.new(lake);data.vertices.add(count);data.vertices.foreach_set('co',v.flatten())
  data.loops.add(f.size);data.loops.foreach_set('vertex_index',f.ravel());data.polygons.add(len(f))
  data.polygons.foreach_set('loop_start',np.arange(0,f.size,3,dtype='i'));data.polygons.foreach_set('use_smooth',np.ones(len(f),bool))
  data.update(calc_edges=True);data.materials.append(mats['water'])
  ob=add('湖上风 · '+lake,data,g);ob.shape_key_add(name='Basis');ob.display_type='WIRE'
  # Dispersion omega^2 = g k tanh(kh). Group principal wind directions into pairs.
  for j,(wave,amp,az) in enumerate([(1.91,.0057,1.18),(.86,.0027,2.23),(.409,.0026,1.32)]):
   k=tau/wave;omega=sqrt(9.81*k*math.tanh(k*.95))
   local=k*(x*cos(az)+y*sin(az))+.81*np.sin(x*1.2+y*1.36)+.42*np.cos(y*1.81)
   strength=amp*(.86+.31*np.cos(.85*x+.192*y+az*11))
   for h in [0,1]:
    q=ob.shape_key_add(name=f'{int(wave*100)} cm · '+['同相','正交'][h]);q.slider_min=-1
    output=v.copy();output[:,2]+=strength*np.cos(local-h*pi/2)
    q.data.foreach_set('co',output.ravel())
    for frame in range(1,243,2):
     q.value=cos(omega*frame/24-h*pi/2);q.keyframe_insert('value',frame=frame)
