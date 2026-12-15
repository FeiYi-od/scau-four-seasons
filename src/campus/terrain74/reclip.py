# SPDX-License-Identifier: GPL-3.0-only
"""Restore the hand-finished surfaces of the original film on fitted streets.
Preserve every material assignment and modelled step. Heights use metres."""
from details import *
from mesh74 import refine
from scipy.interpolate import RegularGridInterpolator
def ref(n):
 for kind in ('bases','surfaces'):
  d=read(kind+'/map.json')
  if n in d and d[n][0]:return dict(np.load(kind+'/'+d[n][0]))
 raise KeyError(n)
def put(n,key,p,t=None,m=None):
 d={'p':np.array(p,dtype='f')}
 if t is not None:d.update(t=t.astype('i'),m=m.astype('i'))
 np.savez(root/(key+'.npz'),**d)
 print(n,key,len(p),len(m) if m is not None else '-',flush=True)
 return {n:key}
def subdivide(n,s):
 f=ref(n);p,t,m=f['p'],f['t'],f['m'];A=[];B=[];M=[];offset=0
 for ix in np.unique(m):
  keep,k=np.unique(t[m==ix],return_inverse=True)
  a,b=refine(p[keep].astype('d'),k.reshape(-1,3).astype('i'),s)
  if n.startswith('前庭')and ix==5:a[:,2]-=.0048
  # The underlying paver base should stay under the cut stone, not pierce the face.
  if n.startswith('前庭')and ix==0:a[np.abs(a[:,2]-.0375)<.0001,2]-=.0049
  A.append(a);B.append(b+offset);offset+=len(a);M.append(np.full(len(b),ix,'i'))
 return np.vstack(A),np.vstack(B),np.concatenate(M)
def lane():
 out={}
 a=np.load(A/'day60/opposite/fitted.npz');t,w=a['t'],a['w']
 interp=RegularGridInterpolator((t,w),a['z'],bounds_error=False,fill_value=None)
 for i,n in enumerate(('西坡 · 顺坡面层','西坡 · 伸缩缝和浅路牙')):
  p=ref(n)['p'].astype('d')
  x,y,z=p.T;u=-x;v=y-295.171-(u-596.07)*(.554/46.121)
  notch=.635*smooth((u-600.771)/.521)*smooth((602.038-u)/.483)/.824
  d=np.where(v< -2.679,(v+2.679*notch)/(1-notch),v)
  d=np.where(v>2.526,2.526+(v-2.526)/np.clip(1-.205*(u-618.246),.062,1),d)
  r=z-interp(np.c_[u,np.clip(d,w[0],w[-1])])
  print('old above lane',np.round(np.percentile(r,[0,2,25,50,75,99,100]),3))
  # Realign each authored cross-section to the displaced centre. The local
  # tangent smoothly transports the kerb and all of its expansion joints.
  line=np.array(alignment['858352688']);line=line[line[:,0]>-642.7]
  from scipy.interpolate import PchipInterpolator
  q=PchipInterpolator(-line[:,0],line[:,1]);dy=q.derivative()(u)
  cx=-u;cy=q(u);uu=v/np.sqrt(1.+dy*dy)
  x[:]=cx+dy*uu;y[:]=cy+uu
  z[:]=R(x,y)+.133+.0085*np.maximum(0,2.505-np.abs(v))+np.clip(r,-2.,.165)
  out.update(put(n,'west'+str(i),p))
 return out
def forecourt():
 out={};z=np.load('model/fore.npz')['fore']
 for i,n in enumerate(('前庭 · 弧形车道与旗台','鄱阳路 · 步道','鄱阳路 · 接缝')):
  p,t,m=subdivide(n,.74)
  if i==0:
   # Bring the last part of each curved ramp flush with the parking aisle.
   # Keep all vertical edges on the same plan, reducing only the riser
   # and kerb as they meet the through road.
   x,y,h=p.T
   distance=y+225.84+.00064*(x+502.4)
   ramp=(abs(abs(x+491.27)-38.5)<5.4)&(distance<10.1)&(distance>-.75)&(h>.0331)
   s=smooth((distance[ramp]-2.49)/4.83)
   h[ramp]=.0505+(h[ramp]-.0505)*s
   # End curbs on the stone central promenade rather than across the road.
   ramp=(abs(abs(x+491.27)-11.50)<.18)&(distance>-4.6)&(h>.041)
   h[ramp]=.034+(h[ramp]-.034)*smooth((-distance[ramp]-2.56)/1.98)
  p[:,2]+=sample(z,*p[:,:2].T)
  out.update(put(n,'reclipCourt'+str(i),p,t,m))
 return out
def gate():
 out={}
 for i,n in enumerate(('校门前路 · 环岛与导流线','热熔标线 · 环岛与门前','井盖 · 铸铁','路缘 · 围墙与铁艺')):
  p,t,m=subdivide(n,.66)
  x,y,z=p.T
  z[:]+=R(x,y)+([.081,.083,.081,.0][i])
  out.update(put(n,('gate'if not i else 'reclipGate'+str(i)),p,t,m))
  if i==0:
   # Add actual vertical edge at the ring and island instead of a disembodied plane.
   inp=ref(n);xy=inp['p'][inp['t'][inp['m']==0],:2]
   g=sh.union_all(sh.polygons(xy),grid_size=.0005)
   E=[]
   for line in sh.get_parts(sh.boundary(sh.segmentize(g,.73))):
    q=np.asarray(line.coords);E.extend(np.stack([q[:-1],q[1:]],1))
   e=np.stack(E);h=top(e)
   wall=Blocks();wall.beam(e[:,0],e[:,1],np.minimum(bedheight(e)-.29,h-.28),h+.121,.067,7)
   out.update(wall.save('R74 · 牌坊门 · 内外环边与岛缘','gatefoot'))
 return out
def run():
 out=read(root/'extras.json')
 out.update(lane());out.update(forecourt());out.update(gate())
 (root/'extras.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
if __name__=='__main__':run()
