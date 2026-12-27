// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {rimPanels} from '../src/adapters/mapGroundRims'
import {compile} from '../src/content/compiler'
import {rimReplacement} from '../src/content/groundRims'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {allowance,drape} from '../src/view/botany/ground'
import {pavingUnder} from '../src/view/botany/paving'
import {soilFans} from '../src/view/grounds/soilFans'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!
const pages=new SpatialPages(world.atlas!,'.'),layer=s.layers!.relief!
const page='adf2197a42edc0e2',stone='4351b8a8f49c40d2',east='440f30025b9812b5'

function read(key:string,k:number,sourceFace:number){
  const block=pages.blocks(pages.locate({page:key,chunk:k,sourceFace}))[k]
  const {part,position}=block,panels=rimPanels(layer,block)
  // Compare exact edges in millimetres, retaining half-mm frame positions.
  const tri=(v:ArrayLike<number>,i:number)=>[0,3,6].map(a=>[0,1,2].map(j=>
    part[j+1]*1000+v[i+a+j]*(part[4]*1000)))
  const raw=(id:number)=>tri(position,id*9)
  const faces=(id:number)=>panels?.get(id)?.map(t=>tri(t.position,t.offset))??[]
  return {block,panels,raw,faces}
}
const lawn=read(page,13,3057),entry=read(page,5,2992),curb=read(stone,64,5)
const turn=read(east,0,9),end=read(east,15,0)
const has=(faces:number[][][],a:number[],b:number[])=>faces.some(t=>
  t.some((v,i)=>String(v)===String(a)&&String(t[(i+1)%3])===String(b)))

test('Songshan slope / both sides of the 996 mm spike meet the split kerb and soil',()=>{
  const rock=curb.faces(5),grass=lawn.faces(3057),peak=lawn.raw(69)[2],split=[-327000,5508,-172506]
  assert.deepEqual(peak,[-329700,5568,-171800])
  assert.equal(lawn.raw(3057)[2][1]-peak[1],996)
  assert(has(rock,peak,split)&&has(grass,split,peak))
  const low=[split[0],5326,split[2]]
  assert(has(rock,split,low)&&has(grass,low,split))
  for(const i of [59,69,3048,3050,3058,3059]){
    const [tri]=lawn.faces(i)
    assert(tri.some(v=>String(v)==='-329600,5624,-170900'))
    assert(tri.every(v=>v[1]<5800))
  }
  assert(Math.abs(s.height(-327,-172.506)-5.508)<.002)
})

test('Songshan slope / preserve mixed apron and separate building entrance above the soil',()=>{
  const lip=entry.faces(2992),[a,b]=entry.raw(416),[,c,hinge]=entry.raw(2992)
  assert(has(lip,b,a)&&has(lip,hinge,c))
  assert(has(lip,c,[-334966,5410,-179264]))
  assert.equal(entry.panels!.get(2992)![0].replacement,false)
  assert.equal(entry.panels!.has(416),false)
  const {ink,position,fragment}=entry.block,paint=ink.slice()
  assert(paint instanceof Uint8Array)
  s.layers!.fit!.render(page,5,fragment,position.slice(),paint)
  assert.deepEqual([3,7,11].map(i=>paint[12*416+i]),[102,100,100])
  assert.deepEqual(s.levels(-332,-180.31).map(r=>Math.round(r.y*1000)),[5424,5940])
})

test('Songshan slope / walk follows all 17 stone and asphalt spans through the turn',()=>{
  const panels=lawn.faces(164)
  for(const [i,j]of [[3070,1],[3071,0],[3073,1],[3074,0],[3076,1],[3077,0],[3079,1],[3080,0],[3081,0]]){
    const t=lawn.raw(i)
    assert(has(panels,t[j+1],t[j]),'asphalt '+i)
  }
  for(const [source,i,j]of [[curb,4,0],[curb,3,0],[curb,2,0],[curb,1,1],
      [lawn,399,0],[turn,10,1],[turn,9,0],[end,0,1]] as const){
    const t=source.raw(i),strip=source.faces(i)
    assert(has([...panels,...strip],t[j+1],t[j]),'stone '+i)
    for(const tri of strip)for(const [l,v] of tri.entries()){
      const b=tri[(l+1)%3]
      if(v[0]!==b[0])assert(has([...panels,...strip,t],b,v))
    }
  }
  for(const id of [3099,3100]){
    const [a,b]=lawn.raw(id)
    assert(has(lawn.faces(420),b,a))
  }
})

test('Songshan slope / retain earlier attachments and reject stale local coordinates',()=>{
  for(const [source,i,recipe,cut]of [[lawn,452,'ground_rims',false],[lawn,3057,'songshan_foot',true],
      [lawn,164,'songshan_course',true],[entry,2992,'songshan_foot',false],[curb,5,'songshan_foot',true],
      [turn,9,'songshan_course',false],[end,0,'songshan_course',false]] as const){
    const face=source.panels!.get(i)![0]
    assert.equal(face.replacement,cut)
    assert(face.source.recipe.startsWith('tools/terrain_survey/'+recipe+'.py#'))
    const {ref,chunk}=source.block
    const stale=structuredClone(layer.groundEdges!.rims!.get(ref.page,chunk)!)
    stale[6].find(row=>row[1]===i)![3][1]++
    assert.throws(()=>rimReplacement(stale),/Unverified Songshan foot/)
  }
})

test('Songshan lane / both courses continue from the old hole across the buried lawn',()=>{
  const parents=[3097,205,208,209],panels=parents.flatMap(i=>lawn.faces(i))
  assert.equal(panels.length,5)
  for(const i of parents){
    const [face]=lawn.panels!.get(i)!
    assert.equal(face.replacement,i!==3097)
    assert.equal(face.source.recipe,'tools/terrain_survey/songshan_lane.py#join')
  }
  for(const i of [3089,3090,3091,3092]){
    const [a,b]=lawn.raw(i)
    assert(has(panels,b,a))
  }
  for(const tri of panels)for(const [i,a]of tri.entries()){
    const b=tri[(i+1)%3]
    assert(has([...panels,...[3089,3090,3091,3092,3097,3098,204].map(lawn.raw)],b,a))
  }
  assert(layer.groundEdges!.rims!.detail.get(stone)?.includes(58))
})

test('Songshan lane / the final drape clears the active asphalt, preserving protected corners',()=>{
  const {fragment,part,ref,position,ink}=lawn.block
  const [,x,y,z,q]=part,p=position.slice(),paint=ink.slice()
  assert(paint instanceof Uint8Array)
  s.layers?.elevation?.adjust(page,fragment,p)
  s.layers?.cuts?.render(page,13,fragment,p)
  s.layers?.roadbed?.render(page,13,fragment,p)
  s.layers?.fit?.render(page,13,fragment,p,paint)
  s.alignRoad?.(p,x,y,z,q)
  layer.render(s,p,paint,x,y,z,q)
  const cover=pavingUnder(world.atlas!,page,13)
  const a=drape(s,p,paint,x,y,z,q,allowance(ref.bounds[3]),s.layers?.roadbed?.protect(page,13,cover)??cover)
  const ready=soilFans(s,page,13,fragment,part,a.position,a.ink,a.parents)!
  const [,,,,,,shifts]=layer.groundEdges!.get(page,13)!
  const tips=new Set<number>()
  let index=-1
  for(let i=0;i<shifts.length;i+=2){
    index+=shifts[i]
    if(index<42)continue // the three pre-existing stone welds
    const j=3*index
    assert.equal(ready.ink[12*Math.floor(index/3)+3],4)
    assert.equal(ready.position[j],a.position[j])
    assert.equal(ready.position[j+2],a.position[j+2])
    assert.equal(ready.position[j+1]-a.position[j+1],shifts[i+1])
    assert(shifts[i+1]<0&&shifts[i+1]>=-16)
    tips.add(ready.position[j]*65536+ready.position[j+2])
  }
  assert.equal(tips.size,441)
  const height=(id:number,u:number,v:number)=>{
    const [a,b,c]=[0,3,6].map(d=>[0,1,2].map(j=>part[j+1]*1000+ready.position[id*9+d+j]*2))
    const area=(a:number[],b:number[],c:number[])=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])
    const pt=[u,0,v],w=[area(pt,b,c),area(a,pt,c),area(a,b,pt)]
    assert(w.every(d=>d<=0)&&area(a,b,c)<0)
    return (a[1]*w[0]+b[1]*w[1]+c[1]*w[2])/area(a,b,c)
  }
  for(const [turf,asphalt,u,v]of [[1639,188,-331290,-176127],[1565,179,-329530,-177416],
      [1722,184,-324946,-176585],[2016,203,-328871,-173647]])
    assert(height(asphalt,u,v)-height(turf,u,v)>=8)
  assert.equal(height(1357,-327000,-179000),5380)
})
