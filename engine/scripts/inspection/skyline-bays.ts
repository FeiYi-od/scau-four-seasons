// SPDX-License-Identifier: MIT
// Recover the plain background extrusions only. Wall diagonals cross
// chunk and even page boundaries. Never infer a complete wall from a
// triangle in a single stream packet.
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {SpatialPages} from '../../src/adapters/mapGeometryPages'
import {wallCode} from '../../src/view/shellPlan'

const atlas=compile(loadSources('campus'),'campus').atlas!
const file='src/adapters/skylineBays.json'
const reader=new SpatialPages(atlas,'.')
function* scan(){
  for(const [level,x,z,,,,,,,,,page] of atlas.pages){
    const r=reader.locate({level,x,z,page,chunk:0,sourceFace:0})
    for(const block of reader.blocks(r))if(!block.part[5]&&block.ink instanceof Uint8Array)
      yield {...block,ink:block.ink}
  }
}
type Point=[number,number,number]
type Face={page:string; chunk:number; f:number; xyz:Point[]; top:boolean; foot:Point; height:number; away:Point; color:number}
type Side={a:Face;b:Face;w:number;obstructed:boolean}
const swatch=(b:Uint8Array,i:number)=>b[i]*65536+b[i+1]*256+b[i+2]
const shell=(k:number,c:number)=>k===1&&[0xaba395,0xaba391,0xa7a095].includes(c)
const dxz=([x,,z]:Point,[u,,v]:Point)=>Math.hypot(x-u,z-v)
const key=([x,,z]:Point)=>[Math.round(x*100),Math.round(z*100)].join(',')
const halves=new Map<string,Face[]>()
let total=0
for(const {ref,part,position:v,ink,chunk} of scan()){
  if(ref.level)continue
  for(let f=0;f<part[0];f++){
    const color=swatch(ink,f*12)
    if(!shell(ink[f*12+3],color))continue
    total++
    const xyz:Point[]=[]
    for(let i=f*9;i<f*9+9;i+=3)
      xyz.push([part[1]+part[4]*v[i],part[2]+part[4]*v[i+1],part[3]+part[4]*v[i+2]])
    for(let j=0;j<3;j++){
      const left=xyz[j],right=xyz[(j+1)%3],away=xyz[(j+2)%3]
      if(dxz(left,right)>.002)continue
      const foot=left[1]<right[1]?left:right,height=Math.abs(left[1]-right[1])
      const top=away[1]>foot[1]+height/2
      const id=[key(foot),key(away)].sort().join('/')
      const list=halves.get(id)??[]
      list.push({page:ref.page,chunk,f,xyz,top,foot,height,away,color})
      halves.set(id,list)
      break
    }
  }
}
const ends=new Map<string,Side[]>(),sides:Side[]=[]
for(const faces of halves.values()){
  if(faces.length!==2)continue
  const [a,b]=faces
  if(a.top===b.top||a.color!==b.color||Math.abs(a.height-b.height)>.004||
     Math.abs(a.away[1]-b.foot[1]-(a.top?b.height:0))>.004||
     Math.abs(b.away[1]-a.foot[1]-(b.top?a.height:0))>.004||
     dxz(a.foot,b.away)>.002||dxz(b.foot,a.away)>.002)continue
  const w=dxz(a.foot,b.foot)
  if(w<.1)continue
  const side={a,b,w,obstructed:false}
  sides.push(side)
  for(const k of [key(a.foot),key(b.foot)]){
    const list=ends.get(k)??[]
    list.push(side)
    ends.set(k,list)
  }
}

// Check every detail band for parallel labels, window frames, verandas,
// attached blocks, etc. Conservative even if the detail is not loaded.
const cells=new Map<number,Set<Side>>()
for(const s of sides)for(let j=0;j<=Math.ceil(s.w/4);j++){
  const t=Math.min(1,j*4/s.w),a=s.a.foot,b=s.b.foot
  const x=Math.floor((a[0]*(1-t)+b[0]*t)/12),z=Math.floor((a[2]*(1-t)+b[2]*t)/12)
  for(let i=x-1;i<=x+1;i++)for(let k=z-1;k<=z+1;k++){
    const id=i*1000+k,list=cells.get(id)??new Set<Side>()
    list.add(s);cells.set(id,list)
  }
}
for(const {part,position:v,ink} of scan()){
  for(let f=0;f<part[0];f++){
    const i=f*9,k=ink[f*12+3]
    if(shell(k,swatch(ink,f*12)))continue
    const x=part[1]+part[4]*(v[i]+v[i+3]+v[i+6])/3
    const z=part[3]+part[4]*(v[i+2]+v[i+5]+v[i+8])/3
    const near=cells.get(Math.floor(x/12)*1000+Math.floor(z/12))
    if(!near)continue
    const y=part[2]+part[4]*(v[i+1]+v[i+4]+v[i+7])/3
    for(const s of near){
      if(s.obstructed)continue
      const a=s.a.foot,b=s.b.foot,x0=x-a[0],z0=z-a[2]
      const ux=(b[0]-a[0])/s.w,uz=(b[2]-a[2])/s.w,u=x0*ux+z0*uz
      if(Math.abs(ux*z0-uz*x0)>.81||u<.35||u>s.w-.35)continue
      const h=y-a[1]-(b[1]-a[1])*u/s.w
      if(h>3.82&&h<s.a.height-.34)s.obstructed=true
    }
  }
}

const pages:Record<string,Record<string,number[]>>={}
const visited=new Set<Side>()
let loops=0,covered=0,facades=0,bays=0,split=0
for(const side of sides){
  if(visited.has(side))continue
  const queue=[side],loop:Side[]=[]
  while(queue.length){
    const s=queue.pop()!
    if(visited.has(s))continue
    visited.add(s);loop.push(s)
    for(const corner of [s.a,s.b])
      for(const t of ends.get(key(corner.foot))!)if(!visited.has(t))queue.push(t)
  }
  if(loop.length<3||loop.some(s=>[s.a,s.b].some(f=>ends.get(key(f.foot))!.length!==2||
    f.color!==side.a.color||Math.abs(f.height-side.a.height)>.006)))continue
  if(loop.some(s=>s.obstructed)){covered++;continue}
  // Horizontal bays share one floor datum around the entire footprint.
  // A long warped ridge cannot take rectangular bays. Keep the raw solid
  // in that case rather than bending or clipping windows to follow a slope.
  // Canonicalize each shared jamb before quantization. Two independent
  // packets can disagree by half a millimetre across a rounding boundary.
  const jambs=new Map<string,number>()
  for(const s of loop)for(const c of [s.a,s.b])jambs.set(key(c.foot),c.foot[1])
  const low=Math.min(...jambs.values())
  const high=Math.max(...jambs.values())
  const height=side.a.height
  if(high-low>2.8||height<8||height>30)continue
  const base=high+2.94,usable=height-(base-low)-.35
  const floors=Math.max(1,Math.round(usable/3.5))
  if(usable/floors<2.85||usable/floors>4.32)continue
  let drawn=false
  for(const {a,b,w} of loop){
    if(w<3.02||w>155)continue
    const count=Math.max(1,Math.round(w/(a.color===0xaba391?3.14:3.66)))
    if(count>36||floors>7)continue
    const deltaX=b.foot[0]-a.foot[0],deltaZ=b.foot[2]-a.foot[2]
    const near=(Math.abs(deltaX)>Math.abs(deltaZ)?deltaX:deltaZ)>0?a:b
    // Seed one facade, rather than hashing a floating plane equation in
    // screen derivatives (unstable at distance and on mobile GPUs).
    const phase=(Math.imul(Math.round(near.foot[0]*10),199)^Math.imul(Math.round(near.foot[2]*10),149)^
      Math.round(w*100))&255
    for(const f of [a,b]){
      const row=((pages[f.page]??={})[f.chunk]??=[])
      row.push(f.f,phase,...f.xyz.map(p=>{
        const datum=jambs.get(key(p))!
        const y=datum+(p[1]-datum>height*.5?height:0)
        return wallCode(dxz(p,near.foot)<.003?0:count,(y-base)*floors/usable,floors)
      }))
    }
    facades++;bays+=count*floors;drawn=true
    if(a.page!==b.page||a.chunk!==b.chunk)split++
  }
  if(drawn)loops++
}
const summary={total,paired:sides.length,covered,loops,facades,bays,split,pages:Object.keys(pages).length}
const out=JSON.stringify({geometry:atlas.geometry.sha256,summary,pages})+'\n'
if(process.argv.includes('--write'))writeFileSync(file,out)
else if(readFileSync(file,'utf8')!==out)throw Error('Stale skyline bay finish')
console.log(summary)
