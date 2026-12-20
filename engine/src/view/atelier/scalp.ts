// SPDX-License-Identifier: MIT
import type {Portrait} from '../../content/portrait'
import {type Cage,splitFaces} from './cage'
import {ramp} from './surface'

/** Spherical scalp coordinates, centred inside the cranium (mm, +Z front).
 * Each direction is intersected with the same-topology source forms once.
 * Do not sample nose, chin or auricles as though they were the scalp. */
const W=48,H=24,pi=Math.PI,tau=pi*2,cy=10,cz=-68
const charts=new WeakMap<Cage,Float32Array[]>()
const o=new Float32Array((H+1)*W*3)
for(let j=0;j<=H;j++)for(let i=0;i<W;i++){
  const a=tau*i/W,b=pi*(j/H-.5),k=(j*W+i)*3
  o[k]=Math.cos(b)*Math.sin(a);o[k+1]=Math.sin(b);o[k+2]=Math.cos(b)*Math.cos(a)
}
function chart(c:Cage){
  let cached=charts.get(c)
  if(cached)return cached
  const [primary,other]=[c.forms,c.alternates??c.forms]
  const forms=[...primary,...other],I=splitFaces(c.quads)
  const maps=forms.map(()=>new Float32Array(W*(H+1)))
  // A direction cutting the triangle satisfies ray*r = a*A+b*B+c*C.
  // Use the three barycentric numerators to locate it without allocating
  // meshes, colliders, textures or a per-resident ray-casting object.
  for(let i=0;i<I.length;i+=3){
    const ai=5*I[i],bi=5*I[i+1],ci=5*I[i+2]
    if(c.tag[I[i]]>0)continue
    for(let f=0;f<4;f++){
      const v=forms[f],field=maps[f]
      const ax=v[ai],ay=v[ai+1]-cy,az=v[ai+2]-cz
      const bx=v[bi],by=v[bi+1]-cy,bz=v[bi+2]-cz
      const cx=v[ci],dy=v[ci+1]-cy,dz=v[ci+2]-cz
      if(Math.max(ay,by,dy)<0&&Math.min(az,bz,dz)>21)continue
      if(Math.max(ay,by,dy)<14&&Math.abs(ax)>63&&az<7&&az>-45)continue
      const ux=by*dz-bz*dy,uy=bz*cx-bx*dz,uz=bx*dy-by*cx
      const vx=dy*az-dz*ay,vy=dz*ax-cx*az,vz=cx*ay-dy*ax
      const wx=ay*bz-az*by,wy=az*bx-ax*bz,wz=ax*by-ay*bx
      const det=ux*ax+uy*ay+uz*az
      if(det<.0001)continue
      const a=Math.atan2(ay,Math.hypot(ax,az)),b=Math.atan2(by,Math.hypot(bx,bz)),d=Math.atan2(dy,Math.hypot(cx,dz))
      const start=W*Math.max(1,Math.floor((.5+Math.min(a,b,d)/pi)*H))
      const end=W*Math.min(H+1,2+Math.ceil((.5+Math.max(a,b,d)/pi)*H))
      for(let j=start;j<end;j++){
        const x=o[j*3],y=o[j*3+1],z=o[j*3+2]
        const u=x*ux+y*uy+z*uz
        if(u<-.0001)continue
        const v=x*vx+y*vy+z*vz
        if(v<-.0001)continue
        const w=x*wx+y*wy+z*wz
        if(w<-.0001)continue
        const r=det/(u+v+w)
        if(r<145&&r>45)field[j]=Math.max(r,field[j])
      }
    }
  }
  for(const m of maps){
    // Only a small cutout around the ear/nape is extrapolated. The
    // authored hairline governs what is exposed there.
    const copy=m.slice()
    for(let pass=0;pass<6;pass++){
      copy.set(m)
      for(let j=1;j<=H;j++)for(let i=0;i<W;i++){
        const k=j*W+i
        if(m[k])continue
        const samples=[copy[k-W],copy[k+W]??0,copy[k+(i? -1:W-1)],copy[k+(i===W-1?1-W:1)]].filter(v=>v>0)
        if(samples.length)m[k]=samples.reduce((a,b)=>a+b)/samples.length
      }
    }
  }
  charts.set(c,maps)
  return maps
}

export function scalp(c:Cage,p:Portrait,source:number){
  const maps=chart(c),base=maps[source]
  const a=maps[p.look==='ning'?2:0],b=maps[p.look==='jun'?3:1]
  const delta=new Float32Array(base.length)
  for(let i=0;i<base.length;i++)delta[i]=a[i]+(b[i]-a[i])*p.frame-base[i]
  return (q:[number,number,number],cap:number,along:number)=>{
    const x=q[0],y=q[1]-cy,z=q[2]-cz,r=Math.sqrt(x*x+y*y+z*z)
    if(r<34||r>194)return
    const u=(1+Math.atan2(x,z)/tau)*W,v=Math.min(H-.00001,(.5+Math.asin(y/r)/pi)*H)
    const i=Math.floor(u),j=Math.max(0,Math.floor(v)),fu=u-i,fv=v-j
    const k=j*W+i%W,l=j*W+(i+1)%W
    const at=(s:Float32Array)=>(s[k]*(1-fu)+s[l]*fu)*(1-fv)+(s[k+W]*(1-fu)+s[l+W]*fu)*fv
    const surface=at(base)
    if(surface<41)return
    const amount=ramp(q[1],-88,-31)*ramp(r-surface,61,13)
    const offset=Math.min(11,Math.max(-11,at(delta)))*amount
    let adjust=offset*(cap>=0?1:1-ramp(along,.38,1)*.55)
    if(cap>=0){
      // Embed only the root edge, leave enough clearance for the
      // lower-resolution head and the chord error of the distant cap.
      const safe=ramp(cap,0,1.28)*ramp(q[1],-71,-6)
      adjust+=Math.max(0,surface+4.2-r)*safe
    }
    const factor=1+adjust/r
    q[0]=factor*x;q[1]=factor*y+cy;q[2]=factor*z+cz
  }
}
