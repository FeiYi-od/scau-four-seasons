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
