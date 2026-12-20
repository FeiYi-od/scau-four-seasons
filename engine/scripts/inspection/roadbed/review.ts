// SPDX-License-Identifier: MIT
// Review the residual raster hits against rendered and physical stacks.
// No annotations here alter or retire a source face.
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {Rays,provenance,type Observation} from '../../qa/support-pages'
import {RADIUS,HEIGHT} from '../../../src/kernel/protocol'
import type {Vec} from '../../../src/content/schema'

type Candidate={x:number;z:number;id:string;visible:number;elevation:number;gap:number;page:string;chunk:number;face:number}
const [screen,out,stage,entries]=process.argv.slice(2).map(v=>resolve(v))
const report=JSON.parse(readFileSync(screen,'utf8'))
if(stage)process.chdir(stage)
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,a=def.atlas!
assert.equal(report.geometry,a.geometry.sha256);assert.equal(report.contact,a.contact.sha256)
type Entry={key:string;row:number;index:number;route?:{centers:Vec[]}}
const steps:Entry[]=[]
if(entries){
  const table=JSON.parse(gunzipSync(readFileSync(entries)).toString())
  assert.equal(table.geometry,a.geometry.sha256);assert.equal(table.contact,a.contact.sha256)
  for(const e of table.items)if(e.route)steps.push(e)
}
const hits:Candidate[]=report.hits
const samples:Observation[]=hits.map(({x,z})=>({p:[x,s.height(x,z),z],tick:0,air:false,part:'feet',faces:[]}))
new Rays(def,samples,false).read()
await ready()
const world=new World(def,true)
const count:Record<string,number>={}
function inspect(hit:Candidate,i:number){
  const {x,z,id,visible}=hit,{faces,p}=samples[i],y=p[1]
  const way=s.roads!.meta.roads.find(w=>w[0]===id)!
  let best=Infinity,tangent:[number,number]=[1,0]
  const line=way[4]
  for(let k=1;k<line.length;k++){
    const [u,v]=line[k-1],dx=line[k][0]-u,dz=line[k][1]-v,d=Math.hypot(dx,dz)
    if(!d)continue
    const k0=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(d*d)))
    const distance=Math.hypot(x-u-k0*dx,z-v-k0*dz)
    if(distance<best){best=distance;tangent=[dx/d,dz/d]}
  }
  const [dx,dz]=tangent
  const w=world.physics
  w.stream?.update([p])
  const support=w.support(p,.28,.45,['player'])
  const body=w.cast([x,y+RADIUS+.07,z],[x,y+HEIGHT-RADIUS,z],RADIUS,['player'],true)
  function trace(d:number){
    const q:Vec=[x+d*dx,y+.88,z+d*dz]
    return w.cast([x,y+.88,z],q,.18,['player'],true)
  }
  const plus=trace(1.35),minus=trace(-1.35)
  const shape=(v:typeof plus)=>v?.id.startsWith('surface.wall-')
  const cuts=[...new Set([body,plus,minus].filter(shape).map(q=>q!.id))]
  const road=faces.find(f=>f.page>=0&&a.pages[f.page][11]===hit.page&&f.chunk===hit.chunk&&f.face===hit.face)
  const stack=faces.filter(f=>Math.abs(f.y-y)<4&&f.kind!==9).map(f=>({
    y:f.y,kind:f.kind,rgb:f.rgb.toString(16),up:f.up,source:provenance(a.pages[f.page],f)
  }))
  const covered=stack.filter(f=>f.y>visible+.055&&Math.abs(f.y-y)<.26)
  const step=covered.some(f=>f.kind===40||f.kind===41)
  const tags=[...new Set(covered.map(f=>f.kind+'/'+f.rgb))]
  const rise=(u:number,v:number)=>s.height(x+u,z+v)-y
  const slopes=[rise(dx*.5,dz*.5),rise(-dx*.5,-dz*.5),rise(-dz*.5,dx*.5),rise(dz*.5,-dx*.5)]
  const drop=Math.max(Math.abs(slopes[0]),Math.abs(slopes[1]))
  const nearWater=[0,1,-1,2,-2].some(offset=>w.water.at(x-dz*offset,z+dx*offset))
  let entry:{key:string;index:number;row:number;distance:number}|undefined
  for(const e of steps)for(const [u,,v] of e.route!.centers){
    const q=(x-u)**2+(z-v)**2
    if(q<=9&&(!entry||q<entry.distance**2))entry={key:e.key,index:e.index,row:e.row,distance:Math.sqrt(q)}
  }
  const above=stack.find(f=>f.y>y+1.65&&f.up>.88)
  const category=!road?'source-replaced':Math.abs(y-visible)<.18?'resolved':
    support&&!support.id.startsWith('surface.')?'authored-floor':
    step?'tread':shape(body)?'occupied-wall':cuts.length&&above?'covered-wall':
    covered.length?'higher-surface':cuts.length?'near-wall':
    nearWater?'shore':entry?'entrance-proximity':visible>y?'below-road':'above-road'
  count[category]=(count[category]??0)+1
  return {...hit,category,entry,activeY:y,drop,slopes,nearWater,tags,support,body,plus,minus,stack}
}
try{
  const data=hits.map(inspect)
  console.log(count)
  writeFileSync(out,JSON.stringify({screen:report.version,version:def.version,count,data})+'\n')
}finally{world.dispose()}
