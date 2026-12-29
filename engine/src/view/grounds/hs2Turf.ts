// SPDX-License-Identifier: MIT
import seams from './hs2Turf.json'

// The soil and the older slabs share the same grade field but have
// different triangulations. A long soil edge can bridge a recessed
// landing even when all its own corners follow the survey. Fit the
// shared vertices after draping, without moving the walking surface.
// See scripts/inspection/sitefit/bake_huashan_turf.py.
// Also cover the pool drive. The half-mm Z field spans 524 m.
const west=-1363,maxZ=-76
const key=(x:number,z:number)=>Math.round((x-west)*2000)*1048576+Math.round((z+600)*2000)
let limits:Map<number,readonly [number,number]>|undefined
function levels(){
  if(limits)return limits
  limits=new Map()
  let id=0
  for(const [step,from,to] of seams)limits.set(id+=step,[from/2000,to/2000])
  return limits
}

export function bedHuashanTurf(p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number){
  const span=32768*q
  if(ox+span<west||ox-span> -870||oz+span< -600||oz-span>maxZ)return
  const table=levels()
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    if(ink[j+3]!==4||ink[j]!==153||ink[j+1]!==183||ink[j+2]!==97)continue
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    if(x<west||x> -870||z< -600||z>maxZ)continue
    const row=table.get(key(x,z))
    // Coincident XZ with another layer or a revised ground survey.
    if(!row||Math.abs(oy+p[i+1]*q-row[0])>.00026)continue
    const next=Math.floor((row[1]-oy)/q+1e-6)
    if(next>=-32768&&next<p[i+1])p[i+1]=next
  }
}

// At the No. 3 court the lawn has nine segments per long edge, while the
// path keeps a single triangle edge. Rounding X and Z independently to mm
// leaves eight open slivers. The primitive integer direction of each edge
// puts all eight intermediate samples on the exact same line as the path.
// All copies share the same XZ. Preserve Y, the endpoints and face ordinals.
const rim=[
  // start XZ (mm), step XZ (mm), steps between the surveyed endpoints
  [8600,15900,34,3,100],
  [13500,16300,33,5,100],
  [16800,16800,16,3,200],
] as const
export function alignCourtLawn(p:Int16Array,ink:Uint8Array){
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    if(ink[j+3]!==4||ink[j]!==153||ink[j+1]!==183||ink[j+2]!==97)continue
    for(const [x,z,dx,dz,n] of rim){
      const part=Math.round((p[i]-x)*9/(dx*n))
      if(part<1||part>=9||p[i]!==x+Math.round(dx*n*part/9)||
         p[i+2]!==z+Math.round(dz*n*part/9))continue
      const k=Math.round(n*part/9)
      p[i]=x+dx*k;p[i+2]=z+dz*k
      break
    }
  }
}
