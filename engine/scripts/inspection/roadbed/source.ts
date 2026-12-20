// SPDX-License-Identifier: MIT
// Read only the source actually used for the WSP. The alternate surveys
// have their own group offsets and must not be matched by colour alone.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import type {Vec} from '../../../src/content/schema'
import type {RoadCorrection} from '../../../src/content/roadbed'
import type {Atlas} from '../../../src/content/surface'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'

const expected={
  'base.json':'e7cb9e67b1cc8791b6e9a0210ccc1bdb12b12d9773fc8aa67714d35f4e424049',
  'groups.json':'eb4513988e412e89204eef63f1c50a4d6667234c630fd6d5797fadf394c85a78',
  'life.raw':'497d2ef4a03dd167b53b12a99fd3898a237fe24e1a19e2d4843bd0cd96e07c05',
  'streets.raw':'b6f0ff5cbce8312b6f4444091d5972a2066c31b5a4af6470cf9775031a626464',
  'under.f32':'6afe91c54e6beff869263a4eef49c2d8913599235076de3478cffbac991f2ea0'
}
function input(root:string,name:keyof typeof expected){
  const b=readFileSync(join(root,name))
  assert.equal(createHash('sha256').update(b).digest('hex'),expected[name],name)
  return b
}
export function tags(root:string){
  const roads=JSON.parse(input(root,'base.json').toString()).roads
  const info=new Map<string,Record<string,string>>()
  for(const way of roads)info.set(way.id+'.'+way.part,way.tags)
  return info
}
export const single=(tags?:Record<string,string>)=>tags&&!tags.bridge&&!tags.tunnel&&!tags.ford&&
  !tags.indoor&&!tags.layer&&tags.highway!=='steps'

export type Zone={x:number;z:number;r:number}
export type Stamp={page:string;chunk:number;face:number;group?:number;sourceFace?:number}
export type Triangle={x:number;y:number;z:number;dx:number;dy:number;dz:number;u:number;v:number;w:number;
  det:number;colour:number;kind:number;stamp:Stamp;slope:number}
type Hit=Triangle&{top:number}
export const pavement=0x747775
export const substrate=0xa39f93
export const turf=0x99b761
export const approach=0x797b77
export const sidewalk=0xb5ad99
export const avenue=0x777773
export const path=0xaa947a
const key=(x:number,z:number)=>65536*Math.floor(x/4)+Math.floor(z/4)

export function survey(atlas:Atlas,raw:string,gate=false){
  const survey=JSON.parse(readFileSync(join(raw,'inputs.json'),'utf8'))
  assert.equal(atlas.source,survey.rev)
  const under=input(raw,'under.f32')
  const groups=JSON.parse(input(raw,'groups.json').toString())
  const src:{group:number;sourceFace:number;p:Vec[];colour:number}[]=[]
  function append(name:'streets'|'life',colour:number){
    const bytes=input(raw,name+'.raw' as 'life.raw'|'streets.raw')
    let offset=0
    for(const [group,[n,season,x,y,z,sx,sy,sz]] of (groups[name] as number[][]).entries()){
      if(!season)for(let i=0;i<n;i+=3){
        const j=offset+14*i
        if(bytes[j+9]!==5||bytes.readUIntBE(j+6,3)!==colour)continue
        const p:Vec[]=[]
        for(let k=j;k<j+42;k+=14)p.push([x+sx*bytes.readInt16LE(k),z+sz*bytes.readInt16LE(k+4)-6.13,-y-sy*bytes.readInt16LE(k+2)])
        src.push({group,sourceFace:j/42,p,colour})
      }
      offset+=n*14
    }
    assert.equal(offset,bytes.length)
  }
  append('streets',pavement)
  if(gate)append('life',avenue)
  return {src,under,gate,pages:new SpatialPages(atlas,'.')}
}
export function profile(source:ReturnType<typeof survey>,zone:Zone,edits:RoadCorrection[]=[],collect?:(tri:Triangle,fragment:number)=>void){
  const {src,under,pages}=source,bins=new Map<number,Triangle[]>()
  let matched=0,error=0
  for(const ref of pages.near(zone.x,zone.z,zone.r))for(const block of pages.blocks(ref)){
    const {part:[n,bx,by,bz,h,m],ink,chunk}=block
    if(m!==0)continue
    const change=edits.find(t=>t.page===ref.page&&t.chunk===chunk)
    const p=change?block.position.slice():block.position
    if(change)for(const [i,before,after] of change.lower){
      assert.equal(p[3*i+1],before)
      p[3*i+1]=after
    }
    for(let face=0;face<n;face++){
      const j=9*face,c=12*face,kind=ink[c+3],colour=ink[c]*65536+ink[c+1]*256+ink[c+2]
      const x=bx+h*p[j],y=by+h*p[j+1],z=bz+h*p[j+2]
      const dx=h*(p[j+3]-p[j]),dy=h*(p[j+4]-p[j+1]),dz=h*(p[j+5]-p[j+2])
      const u=h*(p[j+6]-p[j]),v=h*(p[j+7]-p[j+1]),w=h*(p[j+8]-p[j+2])
      const det=dx*w-dz*u,slope=Math.hypot(dy*w-v*dz,v*dx-dy*u)/Math.abs(det)
      if(Math.abs(det)<1e-6||slope>.55)continue
      const l=x+Math.min(0,dx,u),r=x+Math.max(0,dx,u),a=z+Math.min(0,dz,w),b=z+Math.max(0,dz,w)
      if(l>zone.x+zone.r||r<zone.x-zone.r||a>zone.z+zone.r||b<zone.z-zone.r||r-l>128||b-a>128)continue
      if(kind!==5&&!(kind===0&&(colour===substrate||colour===sidewalk||colour===path))&&!(kind===4&&colour===turf))continue
      const stamp:Stamp={page:ref.page,chunk,face}
      if(kind===5&&(colour===pavement||source.gate&&colour===avenue)){
        let best=Infinity
        for(const candidate of src){
          if(candidate.colour!==colour)continue
          const [p,q,s]=candidate.p
          const original=(k:number)=>by+h*block.position[k]
          const gap=Math.max(Math.hypot(p[0]-x,p[1]-original(j+1),p[2]-z),
            Math.hypot(q[0]-x-dx,q[1]-original(j+4),q[2]-z-dz),
            Math.hypot(s[0]-x-u,s[1]-original(j+7),s[2]-z-w))
          if(gap<best){best=gap;stamp.group=candidate.group;stamp.sourceFace=candidate.sourceFace}
        }
        assert.ok(best<.01,'unmatched road '+JSON.stringify({stamp,best,x,y,z}))
        error=Math.max(error,best);matched++
      }
      const tri={x,y,z,dx,dy,dz,u,v,w,det,colour,kind,stamp,slope}
      collect?.(tri,block.fragment)
      for(let i=Math.floor(l/4);i<=Math.floor(r/4);i++)for(let k=Math.floor(a/4);k<=Math.floor(b/4);k++){
        const index=i*65536+k
        if(!bins.has(index))bins.set(index,[])
        bins.get(index)!.push(tri)
      }
    }
  }
  function column(x:number,z:number){
    const hits:Hit[]=[]
    for(const t of bins.get(key(x,z))??[]){
      const a=x-t.x,b=z-t.z,m=(a*t.w-b*t.u)/t.det,n=(b*t.dx-a*t.dz)/t.det
      if(m< -1e-6||n< -1e-6||m+n>1.000001)continue
      hits.push({...t,top:t.y+t.dy*m+t.v*n})
    }
    return hits.sort((a,b)=>b.top-a.top)
  }
  function at(x:number,z:number){return column(x,z)[0] as Hit|undefined}
  return {at,column,under,proof:{matched,error,source:{...expected,'life.raw':source.gate?expected['life.raw']:undefined}}}
}
