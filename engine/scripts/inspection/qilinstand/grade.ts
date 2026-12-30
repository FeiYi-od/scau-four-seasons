// SPDX-License-Identifier: MIT
// Regenerate the west stand's local cut against the installed campus, including
// after installation. Only this asset's previous survey is unprojected.
import {writeFileSync} from 'node:fs'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {SiteCut} from '../../../src/content/siteCuts'
import {surfaceFor} from '../../../src/content/surface'
import {drape} from '../../../src/view/botany/ground'
import {pavingUnder} from '../../../src/view/botany/paving'
import {alignJoints} from '../../../src/view/joints'
import owners from '../library/terrain-owners.json'

const file=process.argv[2]
if(!file)throw Error('Supply an output path for the Qilin South west stand survey')
const campus=compile(loadSources('campus'),'campus')
const surface=surfaceFor(campus)!,layers=surface.layers!,atlas=campus.atlas!
const asset='qilinstand',cuts=layers.cuts!.all.filter(c=>c.asset!==asset)
const previous=layers.cuts!.all.find(c=>c.asset===asset)
const original=surface.grid.slice()
for(const [k,before,after] of previous?.survey?.grid??[]){
  if(original[k]!==after)throw Error('Changed ground above the stand survey at '+k)
  original[k]=before
}

// The 2 m support grid straddles the bank. Keep x=1018 (path) and x=1026
// (running lanes). The three intermediate columns lie under the concrete
// steps, the grey apron and the first red lane respectively, in centimetres.
const {x:ox,z:oz,step}=surface.shape
if(step!==2)throw Error('Review the Qilin South support grid')
const reserved=new Set(cuts.flatMap(c=>[...c.grid,...c.survey?.grid??[]].map(([k])=>k)))
const grid:SiteCut['grid']=[]
// Extend just the apron column one sample past each end to settle the seam.
for(let z=-176;z<=-132;z+=step){
  for(const [x,after] of [[1020,-1694],[1022,-1725],[1024,-1716]]){
    if((z===-176||z===-132)&&x!==1022)continue
    const k=(z-oz)/step*surface.cols+(x-ox)/step,before=original[k]
    if(!Number.isInteger(k)||reserved.has(k)||before<=after||before-after>200||
      Math.abs(surface.height(x,z,original)*100-before)>.01)
      throw Error('Review overlapping survey, road or grade at '+[x,z])
    grid.push([k,before,after])
  }
}

// Keep the original relief beyond the ends and behind the retaining wall.
// Clipping, instead of moving a few corners, also removes the long edges
// spanning from the sidewalk all the way across the new seating.
type V=[number,number,number]
const cx=1021.35,cz=-153.58,a=.00654886,c=Math.cos(a),s=Math.sin(a)
const east=([x,,z]:V)=>(x-cx)*c-(z-cz)*s
const north=([x,,z]:V)=>-(x-cx)*s-(z-cz)*c
const cutsAt=[(p:V)=>east(p)+2.60,(p:V)=>.90-east(p),
  (p:V)=>north(p)+20,(p:V)=>20-north(p)]
function mix(a:V,b:V,t:number):V{
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
}
function split(polygon:V[],distance:(p:V)=>number){
  const inside:V[]=[],outside:V[]=[]
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length],da=distance(a),db=distance(b)
    if(da>=0)inside.push(a)
    if(da<=0)outside.push(a)
    if(da*db<0){
      const hit=mix(a,b,da/(da-db))
      inside.push(hit);outside.push(hit)
    }
  }
  return {inside,outside}
}
const bank:V[][]=[],returns:V[][]=[]
function area([a,b,c]:V[]){
  return ((b[2]-a[2])*(c[0]-a[0])-(c[2]-a[2])*(b[0]-a[0]))/2
}
// When the old hillside stands above the outside step, face that exposed
// edge into the stand. The model already closes the part below each tread.
function cheek(p:V,q:V,sign:number){
  if(east(p)>east(q))[p,q]=[q,p]
  const x=east(p),w=east(q)-x
  if(w<1e-7)return
  for(let i=0;i<4;i++){
    const left=Math.max(x,-2.52+.84*i),right=Math.min(x+w,i===3 ? .90 :-1.68+.84*i)
    if(right-left<1e-7)continue
    const h=-17.04+.4*(3-i)
    let a=mix(p,q,(left-x)/w),b=mix(p,q,(right-x)/w)
    if(Math.max(a[1],b[1])<=h)continue
    if(a[1]<h)a=mix(a,b,(h-a[1])/(b[1]-a[1]))
    if(b[1]<h)b=mix(b,a,(h-b[1])/(a[1]-b[1]))
    const lo:V=[a[0],h,a[2]],hi:V=[b[0],h,b[2]]
    if(b[1]>h+1e-7)returns.push(sign>0?[lo,hi,b]:[lo,b,hi])
    if(a[1]>h+1e-7)returns.push(sign>0?[lo,b,a]:[lo,a,b])
  }
}
let removed=0
function clip(triangle:V[]){
  let inner=triangle
  const strips:V[][]=[]
  for(const boundary of cutsAt){
    const {inside,outside}=split(inner,boundary)
    if(inside.length<3)return false
    inner=inside
    if(outside.length>=3)strips.push(outside)
  }
  removed+=Math.abs(area(triangle))
  for(const strip of strips)for(let i=2;i<strip.length;i++){
    const face=[strip[0],strip[i-1],strip[i]]
    const size=area(face)
    if(Math.abs(size)<1e-10)continue
    bank.push(size>0?face:face.reverse())
    removed-=Math.abs(size)
  }
  for(let i=0;i<inner.length;i++){
    const p=inner[i],q=inner[(i+1)%inner.length]
    for(const sign of [-1,1])if(Math.abs(north(p)-20*sign)<1e-7&&Math.abs(north(q)-20*sign)<1e-7)
      cheek(p,q,sign)
  }
  return true
}
// A streamed GLB hides faces only after the ground renderer fits its soil
// vertices, so the retained boundary must match the complete, draped fan.
// Project these edits on an isolated survey, including on a first installation.
for(const [k,,after] of grid)original[k]=after
const survey:typeof surface=Object.create(surface.west?.survey??surface,{grid:{value:original}})
const pages=new SpatialPages(atlas,'.'),render:SiteCut['render']=[]
for(const ref of pages.near(cx,cz,24)){
  for(const {chunk,fragment,part,position,ink} of pages.blocks(ref)){
    const [faces,x,y,z,unit,material]=part
    if(ref.level!==0||material!==0||!(ink instanceof Uint8Array))continue
    const drop:SiteCut['render'][number]['drop']=[],pos=position.slice()
    const paint=ink.slice(),page=ref.page
    layers.elevation?.adjust(page,fragment,pos)
    layers.cuts?.render(page,chunk,fragment,pos,true)
    layers.roadbed?.render(page,chunk,fragment,pos)
    alignJoints(surface.shape.joins,pos,x,y,z,unit)
    layers.fit?.render(page,chunk,fragment,pos,paint)
    surface.alignRoad?.(pos,x,y,z,unit)
    const covered=pavingUnder(atlas,page,chunk)
    drape(survey,pos,paint,x,y,z,unit,0,layers.roadbed?.protect(page,chunk,covered)??covered)
    for(let i=0;i<faces;i++){
      if(paint[i*12+3]!==4)continue
      const face=[i*9,i*9+3,i*9+6].map((j):V=>[x+pos[j]*unit,y+pos[j+1]*unit,z+pos[j+2]*unit])
      if(!clip(face))continue
      for(const cut of cuts)for(const row of cut.render){
        if(row.page!==ref.page||row.chunk!==chunk)continue
        if(row.lower.some(([v])=>Math.floor(v/3)===i)||row.drop.some(([first,n])=>i>=first&&i<first+n))
          throw Error('Shared west bank face with '+cut.site)
      }
      const tail=drop.at(-1)
      if(tail&&tail[0]+tail[1]===i)tail[1]++
      else drop.push([i,1])
    }
    if(drop.length)render.push({page:ref.page,chunk,fragment,faces,drop,lower:[]})
  }
}
if(Math.abs(removed-3.50*40)>.00001||!returns.length)
  throw Error('Resurvey the west bank, cut area in square metres: '+removed)
for(const {owner,bounds:[x,z,x1,z1],pages} of owners){
  if(owner!==asset&&(x<=1026&&x1>=1018&&z<=-132&&z1>=-176||render.some(r=>pages.includes(r.page))))
    throw Error('Review terrain reservation with '+owner)
}
// Relief signs the ordered parent stack. A cut sampled from a pre-bake
// trial remains useful for inspection, but cannot seed another trial.
writeFileSync(file,JSON.stringify({geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,
  road:layers.roadbed!.file!.sha256,relief:layers.relief?.file.sha256,
  grid,render,bank,returns})+'\n',{flag:'wx'})
console.log({nodes:grid.length,fragments:render.length,bank:bank.length,returns:returns.length})
