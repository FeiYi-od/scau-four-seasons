// SPDX-License-Identifier: MIT
// Position hints from the pinned upstream model, not a field survey. Scan
// every page for the two timber finishes. A new or partial instance must
// be investigated explicitly instead of silently changing the inventory.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import {compileAtlas} from '../../src/content/compileAtlas'
import {FixtureError} from '../../src/content/fixtures'
import {bindSlats,type Slats} from '../../src/content/slats'
import {PackSchema,type Entity} from '../../src/content/schema'
import type {Part} from '../../src/content/parts'
import type {SurfaceData} from '../../src/content/surface'
import {wave} from '../../src/kernel/math'
import {surveyFaces} from './triangles'

const pattern:Slats={width:1.79,count:6,pitch:.083,strip:.071,back:.327,heels:.437,
  seats:[{id:'left',x:-.34,row:4},{id:'right',x:.34,row:4}]}
const style='src/seasons/street.py#L190'
type Place={id:string;name:string;x:number;z:number;yaw:number;where:string;gap?:string}
function placements(){
  const rows:Place[]=[]
  for(const sign of [-1,1])for(const [i,z] of [244.4,251.32,267.3,280.3].entries()){
    const edge=sign<0?'west':'east'
    rows.push({id:'street.hall.'+edge+'-'+(i+1),name:'行政楼花径 · '+(sign<0?'西':'东')+'侧长椅 '+(i+1),
      x:-491.27+12.05*sign,z,yaw:sign*Math.PI/2,where:'src/seasons/street.py#L318'})
  }
  rows.push({id:'street.pond',name:'惠泽亭旁 · 木条长椅',x:-823.58,z:213.02,yaw:-Math.PI/2,
    where:'src/seasons/street.py#L336'})
  for(const [i,[x,z,angle]] of [[83.4,536.1,1.57],[94.12,508.48,0],[650.42,566,0],[699,554,0],[782,552,0]].entries()){
    const hall=i<2
    rows.push({id:hall?'street.apron.'+(i+1):'street.east.'+(i-1),
      name:(hall?'场馆原址':'泰山庭院')+' · 木条长椅 '+(hall?i+1:i-1),
      x,z,yaw:wave(Math.PI+angle),where:'src/campus/finish.py#L61',
      gap:i===1?'missing-surface':undefined})
  }
  return rows
}

// Require a genuine obstruction inside the missing bench footprint. If a
// later venue revision removes this column, ask the author to re-evaluate.
function overlap(surface:SurfaceData,x:number,z:number){
  for(const page of surface.pages.get(surface.cell(x,z))??[]){
    if(page.kind!=='shell')continue
    const v=surface.triangles(page)
    const inside=(k:number)=>Math.abs(v[k]-x)<pattern.width/2&&Math.abs(v[k+2]-z)<.32
    for(let k=0;k<v.length;k+=9){
      const heights=[v[k+1],v[k+4],v[k+7]]
      if(inside(k)&&inside(k+3)&&inside(k+6)&&Math.max(...heights)>1&&Math.min(...heights)<.2)return page.key
    }
  }
  throw Error('Former venue obstruction changed')
}

// Unlike the other original bins, this one lost all of its contacts at
// the venue cut. Read the full restored frame and fit only the fixed body.
// The overhanging lid projects 3 cm. It is not a door.
function recycle(source:string,place:Place){
  const x=place.x-1.87*Math.cos(place.yaw),z=place.z+1.87*Math.sin(place.yaw)
  const faces=surveyFaces(([,,,,x0,,z0,x1,,z1])=>{
    if(x+.3<x0||x-.3>x1||z+.6<z0||z-.6>z1)return
    return (u,v,w)=>Math.abs(u-x)<.25&&Math.abs(w-z)<.52&&v>.09&&v<1.17
  })
  assert.equal(faces.length,474,'Original recycling bin no longer matches')
  const points=faces.flatMap(f=>f.points)
  const base=points.filter(p=>p[1]<.18),lid=points.filter(p=>p[1]>1.02)
  const heights=points.map(p=>p[1]),bottom=Math.min(...heights),top=Math.max(...heights)
  const span=(j:number,group=base)=>{
    const values=group.map(p=>p[j]),a=Math.min(...values),b=Math.max(...values)
    return {mid:(a+b)/2,length:b-a}
  }
  const u=span(0),v=span(2),round=(a:number)=>Math.round(a*10000)/10000
  assert(Math.abs(u.length-.405)<.003&&Math.abs(v.length-.961)<.003)
  assert(Math.abs(u.mid-x)<.002&&Math.abs(v.mid-z)<.002)
  assert(Math.abs(span(0,lid).length-.465)<.003&&Math.abs(span(2,lid).length-1.012)<.003)
  assert(Math.abs(bottom-.1)<.003&&Math.abs(top-bottom-.973)<.04)
  const id=place.id+'.recycle',name='场馆原址 · 双桶分类箱'
  const body:Entity={id,name,p:[round(u.mid),round((top+bottom)*.5),round(v.mid)],
    body:{mode:'fixed',shape:'box',size:[round(u.length),round(top-bottom),round(v.length)]}}
  const pieces=[...new Set(faces.map(f=>f.source))].sort()
  const part:Part={id,host:id,name,kind:'solid',render:{source:source+':'+place.where,node:'src/seasons/street.py#L212',pieces}}
  return {body,part}
}

export function buildStreet(){
  const {surface,meta}=compileAtlas('content/campus/atlas.json')
  // The seat frame belongs to the WSP revision. The walking mesh can
  // subsequently move under it. Reconstruct its source datum using the
  // signed pre-entry grid, then check BOTH feet on today's actual levels
  // (including the high kerbs) in street.test.ts. Never rewrite a saved
  // slot height because a stone under a shoe was re-surveyed.
  const prior=surface.layers?.relief?.entries?.heights
  const hall=JSON.parse(readFileSync('content/venues/arena.json','utf8'))
  const {center:[ax,ay,az],size:[dx,dy,dz]}=hall.boxes.find((b:{id:string})=>b.id==='floor')
  const timber=surveyFaces(()=>()=>true,(r,g,b,k)=>k===0&&
    (r===130&&g===87&&b===55||r===149&&g===103&&b===68))
  const wide=timber.filter(({points:p})=>p.some(q=>p.some(t=>Math.hypot(q[0]-t[0],q[2]-t[2])>1.61)))
  const remaining=new Set(wide),entities:Entity[]=[],parts:Part[]=[],audit=[]
  for(const place of placements()){
    const {x,z,id,name,where,gap}=place
    const faces=wide.filter(({points})=>points.every(p=>Math.hypot(p[0]-x,p[2]-z)<1))
    for(const face of faces)assert(remaining.delete(face),id+': shared board')
    const pieces=[...new Set(faces.map(q=>q.source))].sort()
    const render={source:meta.source+':'+where,node:style,pieces}
    const floor=(u:number,v:number,seat:number)=>{
      const support=surface.levels(u,v).map(q=>prior&&q.id.startsWith('surface.ground.')
        ?surface.height(u,v,surface.grid,prior):q.y)
      if(Math.abs(u-ax)<dx/2&&Math.abs(v-az)<dz/2)support.push(ay+dy/2)
      // A support under the seat, never another storey above it.
      return Math.max(...support.filter(h=>h<seat))
    }
    try{
      const {seat,backrest,top,slope}=bindSlats(place,pattern,faces,floor)
      assert(!gap,id+': previously excluded, physically retest')
      entities.push(seat,backrest)
      parts.push({id,host:id,name,kind:'seat',render,slots:seat.seat!.slots.map(s=>id+'.'+s.id)})
      parts.push({id:backrest.id,host:backrest.id,name:backrest.name,kind:'solid',render})
      if(id==='street.apron.1'){
        const bin=recycle(meta.source,place)
        entities.push(bin.body)
        parts.push(bin.part)
      }
      audit.push({id,triangles:faces.length,top:top[1],slope,slots:seat.seat!.slots.length})
    }catch(e){
      if(!(e instanceof FixtureError)||e.issue!==gap)throw e
      const p=faces.length?Math.min(...faces.flatMap(f=>f.points.map(a=>a[1]))):surface.height(x,z)
      parts.push({id,name,kind:'seat',render,reason:'slats.'+gap,obstacle:overlap(surface,x,z),p:[x,Math.round(p*1e4)/1e4,z]})
      audit.push({id,triangles:faces.length,slots:0,gap})
    }
  }
  assert.equal(remaining.size,0,'unreviewed plank geometry')
  const pack=PackSchema.parse({schema:1,id:'campus.street',map:'campus',title:'校道木条长椅 · 原模型接触与位置',entities})
  return {pack,parts,audit}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {pack,parts,audit}=buildStreet()
  const file='content/campus/street.pack.json',inventory='content/campus/street.parts.json'
  if(process.argv.includes('--write')){
    writeFileSync(file,JSON.stringify(pack,null,2)+'\n')
    writeFileSync(inventory,'[\n'+parts.map(p=>JSON.stringify(p)).join(',\n')+'\n]\n')
  }else{
    assert.deepEqual(pack,JSON.parse(readFileSync(file,'utf8')))
    assert.deepEqual(parts,JSON.parse(readFileSync(inventory,'utf8')))
  }
  console.table(audit)
}
