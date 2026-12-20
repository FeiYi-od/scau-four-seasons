// SPDX-License-Identifier: MIT
// A low alley under a real bridge or doorway must not win a road-height fit.
// Screen the measured surface against the full renderer, the contact wall
// layer and the approach corridor that belongs to the entrance compiler.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {hash} from '../../../src/content/compiler'
import {Rays,type Observation} from '../../qa/support-pages'
import {HEIGHT} from '../../../src/kernel/protocol'
import type {Vec,WorldDef} from '../../../src/content/schema'
import type {SurfaceData,ContactPage} from '../../../src/content/surface'
import {path,sidewalk,type Stamp} from './source'

type Candidate={key:number;x:number;z:number;before:number;target:number;address:Stamp}
type Door={width:number;route?:{centers:Vec[];halfDepth:number;outside:[number,number]}}
function distance(x:number,z:number,a:number,b:number,u:number,v:number){
  const dx=u-a,dz=v-b,t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
  return (x-a-t*dx)**2+(z-b-t*dz)**2
}
export function verges(def:WorldDef,s:SurfaceData,rows:Candidate[]){
  const h=s.shape,a=def.atlas!
  const bytes=readFileSync('content/authoring/structures/entrances.json.gz')
  const index=JSON.parse(gunzipSync(bytes,{maxOutputLength:32<<20}).toString())
  assert.equal(index.geometry,a.geometry.sha256);assert.equal(index.contact,a.contact.sha256)
  const reserved=new Set<number>()
  for(const {width,route} of index.items as Door[]){
    if(!route)continue
    const [dx,dz]=route.outside,[x,y,z]=route.centers.at(-1)!,d=route.halfDepth+.94
    const points=[...route.centers,[x+dx*d,y,z+dz*d]]
    const radius=width/2+h.step*Math.SQRT2
    for(let k=1;k<points.length;k++){
      const [a,,b]=points[k-1],[u,,v]=points[k]
      for(let i=Math.ceil((Math.min(a,u)-radius-h.x)/h.step);i*h.step+h.x<=Math.max(a,u)+radius;i++)
      for(let j=Math.ceil((Math.min(b,v)-radius-h.z)/h.step);j*h.step+h.z<=Math.max(b,v)+radius;j++){
        if(distance(h.x+i*h.step,h.z+j*h.step,a,b,u,v)<=radius*radius)reserved.add(i+j*s.cols)
      }
    }
  }
  function entrance(x:number,z:number){
    const i=(x-h.x)/h.step,j=(z-h.z)/h.step
    // Every cell sharing the sample, including the cancellation stencil
    // around coarse survey corners, has to remain clear of door ownership.
    for(let m=Math.ceil(i)-1;m<=Math.floor(i)+1;m++)for(let n=Math.ceil(j)-1;n<=Math.floor(j)+1;n++)
      if(reserved.has(m+n*s.cols))return true
    return false
  }
  const walls=new Map<ContactPage,Float32Array>()
  function blocked({x,z,target,before}:Candidate){
    // This is the footprint of a terrain vertex. Expanding it by a
    // character radius would leave the old high curb hovering alongside
    // a parapet. The wall keeps its original full contact geometry.
    const r=.01
    for(const i of [x-r,x+r])for(const j of [z-r,z+r]){
      for(const row of s.pages.get(s.cell(i,j))??[]){
        if(!row.kind.startsWith('wall-'))continue
        if(!walls.has(row))walls.set(row,s.triangles(row))
        const p=walls.get(row)!
        for(let k=0;k<p.length;k+=9){
          if(Math.max(p[k+1],p[k+4],p[k+7])<Math.min(target,before)||
             Math.min(p[k+1],p[k+4],p[k+7])>Math.max(target,before)+HEIGHT)continue
          for(let m=0;m<9;m+=3){
            const n=(m+3)%9
            if(distance(x,z,p[k+m],p[k+m+2],p[k+n],p[k+n+2])<=r*r)return true
          }
        }
      }
    }
    return false
  }
  const taps:Observation[]=rows.map(r=>({p:[r.x,r.target,r.z],tick:0,part:'feet',air:false,faces:[]}))
  new Rays(def,taps,false).read()
  const rejected=new Map<number,string>()
  for(const [i,r] of rows.entries()){
    const {key,x,z,address}=r
    if(entrance(x,z)){rejected.set(key,'door');continue}
    if(blocked(r)){rejected.set(key,'wall');continue}
    const faces=taps[i].faces
    const match=faces.find(f=>f.page>=0&&a.pages[f.page][11]===address.page&&f.chunk===address.chunk&&f.face===address.face)
    if(!match||Math.abs(match.y-r.target)>.01){rejected.set(key,'mismatch');continue}
    const cover=faces.some(f=>f!==match&&f.kind!==9&&f.y>Math.min(r.target,r.before)-.1&&f.y<Math.max(r.target,r.before)+HEIGHT&&
      !(f.kind===5||f.kind===0&&[sidewalk,path].includes(f.rgb))&&f.up>.5)
    if(cover)rejected.set(key,'cover')
  }
  return {rejected,entrances:hash(bytes)}
}
