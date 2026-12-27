// SPDX-License-Identifier: MIT
// Registered edges of the lane shared by the 11 service apron, the
// lower parking court and the approach to the parcel counter at 9.
import type {SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
type Quad=(a:P,b:P,c:P,d:P,ink:number,kind:number,hit?:'step'|'wall')=>void
const cap=(a:number)=>Math.max(0,Math.min(1,a))
const ease=(a:number)=>{const t=cap(a);return t*t*(3-2*t)}
const lerp=(l:number,r:number,t:number)=>l+(r-l)*t
// Z, building-side kerb X, clear lane width, walk including the coping.
// Reference B24–31. The drive apron uses pale square pavers up to the lip.
const cuts=[
  [-339.395,-1059.813,7.49,1.36],[-337.1,-1058.17,6.68,1.67],
  [-334.62,-1056.39,5.84,1.84],[-332.12,-1054.54,5.61,1.86],
  [-329.32,-1052.168,5.56,1.86],[-327.02,-1050.406,5.50,1.85],
  [-324.44,-1048.451,5.41,1.81],[-321.36,-1046.136,5.36,1.70],
  [-318.20,-1043.958,5.30,1.53],[-315.13,-1042.156,5.28,1.41],
  [-312.43,-1040.986,5.3,1.34],[-309.6,-1040.113,5.36,1.40],
  [-306.83,-1039.403,5.46,1.55],[-304.02,-1038.934,6.37,1.76],
  [-302.158,-1038.622,7.706,2.02]
]
const first=cuts[0][0],last=cuts[cuts.length-1][0]
function profile(z:number,k:number){
  let j=1
  while(j+1<cuts.length&&z>cuts[j][0])j++
  const a=cuts[j-1],b=cuts[j],l=cuts[Math.max(0,j-2)],r=cuts[Math.min(cuts.length-1,j+1)]
  const d=b[0]-a[0],t=cap((z-a[0])/d)
  const u=d*(b[k]-l[k])/(b[0]-l[0]),v=d*(r[k]-a[k])/(r[0]-a[0])
  return lerp(a[k],b[k],t*t*(3-2*t))+t*(1-t)*((1-t)*u-t*v)
}
export const frontX=(z:number)=>profile(z,1)
const direction=(z:number)=>{
  const a=Math.max(first,z-.47),b=Math.min(last,z+.47)
  return lerp((frontX(b)-frontX(a))/Math.max(.001,b-a),-.028,ease((z+307.02)/4.862))
}
const frame=(z:number)=>{
  const sx=direction(z),nx=1/Math.hypot(1,sx),nz=-sx*nx
  return {x:frontX(z),nx,nz,width:profile(z,2),walk:profile(z,3)}
}
export function parkingBed(g:SurfaceData,x:number,z:number){
  const base=g.height(x,z)+.112
  const factor=ease((x+1045.047)/3.289)*ease((z+329.48)/1.13)*ease((-313.78-z)/1.7)
  const plane=-.747+.052*Math.min(0,z+323.77)
  return lerp(base,Math.max(base,plane),factor)
}
const floor=(g:SurfaceData,x:number,z:number)=>g.height(x,z)+.111
function section(g:SurfaceData,z:number){
  const {x,nx,nz,width,walk}=frame(z)
  const drive=ease((z+327.71)/1.67)*ease((-315.437-z)/1.12)
  const lip=lerp(.113,.029,drive)
  const at=(u:number,extra=0):P=>{
    const a=x+nx*u,b=z+nz*u
    const h=lerp(floor(g,x,z)+lip,parkingBed(g,a,b)+.015,cap((u-.16)/(walk-.16)))
    const level=lerp(h,floor(g,x,z)+lip+.008*u,ease((-326.3-z)/.74)+ease((z+315.4)/.96))
    return [a,Math.max(floor(g,a,b)+.008,level)+extra,b]
  }
  const rear=(u:number):P=>{
    const p=at(walk),Z=p[2]
    const b=lerp(p[0],-1031.773,u)
    return [b,lerp(p[1],parkingBed(g,b,Z)+.005,ease(u*5)),Z]
  }
  // B026–027. The outer soil grid drops towards the shore in two cells.
  // Sample the running lane for the kerb and return to the bank behind it.
  const seat=floor(g,x-nx*(width-1.45),z-nz*(width-1.45))+.147
  const follow=ease((z-first)/1.6)*ease((-321-z)/2)
  const edge=(u:number,h=0):P=>{
    const a=x-nx*(width+u),b=z-nz*(width+u)
    const bank=Math.max(floor(g,a,b)+.147,floor(g,x-nx*width,z-nz*width)+.136-.022*u)
    return [a,lerp(bank,seat-.022*u,follow*ease((1.402-u)/1.22))+h,b]
  }
  return {at,edge,rear,walk,width,z}
}
export function courtSidewalk(g:SurfaceData,put:Quad){
  // Three original drains on the lake side and their counterparts.
  // Keep each bar in the road plane as the kerbs diverge.
  for(const z of [-331.35,-325.619,-312.05]){
    for(const side of [0,1]){
      const bar=(a:number,b:number,h:number):P=>{
        const {x,nx,nz,width}=frame(z),offset=side?b-width:-b
        const u=x+nx*offset-nz*a,v=z+nz*offset+nx*a
        return [u,g.height(u,v)+.113+h,v]
      }
      put(bar(-.373,.079,0),bar(.373,.079,0),bar(.373,.43,0),bar(-.373,.43,0),0x383732,104)
      for(let j=0;j<13;j++){
        const d=-.363+j*.058
        put(bar(d,.085,.007),bar(d+.029,.085,.007),bar(d+.029,.423,.007),bar(d,.423,.007),0x767469,104)
      }
    }
  }
  const n=86
  let a=section(g,first)
  for(let i=1;i<=n;i++){
    const b=section(g,lerp(first,last,i/n))
    const z=(a.z+b.z)/2
    const apron=z>=-327.36&&z< -315.3
    const trim=i%5===1?0xcac2b0:i%3===0?0xb9b3a8:0xc5c2b4
    const brick=apron?0xdcd5ca:z< -327.36?0xa6b5a9:0xb8b5a9
    put(a.at(0,-.193),b.at(0,-.193),b.at(0,-.012),a.at(0,-.012),0x8d8b82,104)
    put(a.at(0,-.012),b.at(0,-.012),b.at(.017),a.at(.017),0xe3ddce,104,'step')
    put(a.at(.017),b.at(.017),b.at(.159),a.at(.159),trim,104,'step')
    put(a.at(.159),b.at(.159),b.at(b.walk),a.at(a.walk),brick,106,'step')
    const joint=(p:P,q:P,d=.022):P=>[lerp(p[0],q[0],d),lerp(p[1],q[1],d)+.003,lerp(p[2],q[2],d)]
    const seam=(u:number,v:number)=>{
      const p=a.at(u,.003),q=a.at(v,.003)
      put(p,q,joint(a.at(v),b.at(v)),joint(a.at(u),b.at(u)),0x7d8075,104)
    }
    if(i%2===0)seam(.006,.159)
    if(!apron)seam(.167,Math.min(a.walk,b.walk))
    // Fill the complete parking apron behind the footway. Paving and
    // wheel sampling use the same elevation. No grass beneath the cars.
    if(z>=-327.65&&z<-313.14){
      for(let j=0;j<12;j++){
        const q=j/12,r=(j+1)/12
        put(a.rear(q),b.rear(q),b.rear(r),a.rear(r),j%4===0?0xd8d0c3:0xded7cc,106,'step')
      }
    }else{
      const p=a.at(a.walk),q=b.at(b.walk)
      const p1=a.at(a.walk+.147,.012),q1=b.at(b.walk+.147,.012)
      put(p,q,q1,p1,0xb0a99b,104,'step')
      const bed=(m:ReturnType<typeof section>,off:number):P=>{
        const [x,,z]=m.at(m.walk+off)
        return [x,g.height(x,z)+.226,z]
      }
      if(z< -327.65){
        const span=Math.max(.194,Math.min(2.84,(-1048.17-Math.max(p[0],q[0]))*1.1))
        put(p1,q1,bed(b,span),bed(a,span),0xa4b365,4,'step')
      }
    }
    // The waterside planting strip occupies the part of the old wide
    // road outside the new coping. Its heel remains on dry ground.
    put(a.edge(0,-.256),b.edge(0,-.256),b.edge(0,-.014),a.edge(0,-.014),0x959282,104)
    put(a.edge(0,-.014),b.edge(0,-.014),b.edge(.018),a.edge(.018),0xd6cebe,104,'step')
    put(a.edge(.018),b.edge(.018),b.edge(.182),a.edge(.182),trim,104,'step')
    for(let j=0;j<5;j++){
      const L=(l:typeof a,k:number)=>{
        const d=.182+k*.61,v=l.edge(d)
        v[1]-=.18*ease(k-4)+.055*ease((l.z+303.62)/1.46)
        return v
      }
      put(L(a,j),L(b,j),L(b,j+1),L(a,j+1),i%4===1?0x99a967:0x929f55,4,'step')
    }
    a=b
  }
}
