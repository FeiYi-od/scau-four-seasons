// SPDX-License-Identifier: MIT
// node --import tsx scripts/inspection/sitefit/openingWitness.ts voids.json NEW.json
// On the report's reference build append --replay CURRENT-WITNESS.json.
// This tests identical headings and XZ on the old engine; never export these
// as the reference build's own aperture or material survey.
// Replay a ground_voids witness on the actual loaded support, not a substitute
// height field. Parking is tested at this XZ along both directions of the road;
// it does not move the player or vehicle, and does not certify a whole route.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {z} from 'zod'
import {SpatialPages,type Block} from '../../../src/adapters/mapGeometryPages'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {XZ} from '../../../src/content/roads'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {parkingPose} from '../../../src/systems/chassis'
import {vehicleClearance} from '../../../src/systems/riding'

const n=z.number(),id=z.int().nonnegative(),vec=z.tuple([n,n,n])
const rim=z.object({page:z.string().regex(/^[0-9a-f]{16}$/),chunk:id,face:id,fragment:id,band:id.max(1),
  ink:z.string().regex(/^[0-9a-f]{8}$/),edge:z.tuple([vec,vec]),side:id.max(2)})
const site=z.object({id:z.string(),rank:id.positive(),point:vec,way:z.object({id:z.string()}).nullable(),rim:z.array(rim).min(1)})
const schema=z.object({schema:z.literal(1),world:z.string(),source:z.string(),geometry:z.string(),
  reference:z.string().optional(),sites:z.array(site),summary:z.object({sites:id})})

export function heading(line:XZ[],x:number,z:number){
  let gap=Infinity,yaw:number|undefined
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],dx=line[i][0]-a,dz=line[i][1]-b,l=dx*dx+dz*dz
    if(!l)continue
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/l))
    const d=Math.hypot(a+t*dx-x,b+t*dz-z)
    if(d<gap){gap=d;yaw=Math.atan2(-dx,-dz)}
  }
  return yaw
}

function native(b:Block,r:z.infer<typeof rim>){
  const [count,x,y,z,q,material]=b.part
  assert(b.ref.level===r.band&&b.fragment===r.fragment&&r.face<count)
  const offset=r.face*9
  const edge=[r.side,(r.side+1)%3].map(j=>[x,y,z].map((v,k)=>
    Math.round(2000*(v+b.position[offset+3*j+k]*q))/2000))
  const paint=material===0&&[0,1,2].every(j=>Buffer.from(b.ink.subarray(r.face*12+j*4,r.face*12+j*4+4)).toString('hex')===r.ink)
  return {q,edge,paint,original:paint&&edge.every((p,i)=>p.every((v,j)=>v===r.edge[i][j]))}
}

const subject=z.object({world:z.string(),vehicle:z.string(),sha256:z.string(),
  rows:z.array(z.object({id:z.string(),point:vec,parking:z.array(z.object({angle:n})).max(2)}))})

export async function openingWitness(def:WorldDef,input:unknown,replay?:z.infer<typeof subject>){
  const doc=schema.parse(input),s=surfaceFor(def)!,atlas=def.atlas!
  assert((replay?doc.reference:doc.world)===def.version&&doc.geometry===atlas.geometry.sha256&&doc.source===atlas.source,'Stale ground opening source')
  assert.equal(doc.sites.length,doc.summary.sites)
  assert.equal(new Set(doc.sites.map(r=>r.id)).size,doc.sites.length)
  const pages=new SpatialPages(atlas,'.'),roads=s.roads!
  const lines=new Map(roads.meta.roads.map(w=>[w[0],w[4]]))
  const vehicle='fleet.so7'
  if(replay)assert(replay.world===doc.world&&replay.vehicle===vehicle&&replay.rows.length===doc.sites.length)
  await ready()
  const world=new World(def,true),p=world.physics
  try{
    const e=world.defs.get(vehicle)!
    assert(e?.ride?.cabin)
    const rows=doc.sites.map((row,index)=>{
      const {way,point:[x,y,z]}=row,point:Vec=[x,s.height(x,z),z]
      const requested=replay?.rows[index]
      if(requested){
        assert.equal(requested.id,row.id)
        assert.deepEqual(requested.point,row.point)
      }else assert(Math.abs(y-point[1])<.0001,'Stale bed at '+row.id)
      p.refresh(point);p.ensure(point)
      const floor=p.support(point,.38,.43,['player'])
      const foot:Vec=[x,(floor?.y??point[1])+.011,z]
      const standing=floor?p.outside(foot)??p.standBlocker(foot,['player'])??null:'no-floor'
      const wet=!!(s.isWet(x,z)||p.waterAt(foot))
      const deck=!!(roads.crossingAt?.(x,z)||roads.bridge(x,z)||roads.nearDeck(x,z)||roads.upper(x,z)!==undefined)
      const yaw=requested?requested.parking[0]?.angle:way?heading(lines.get(way.id)??[],x,z):undefined
      const support=p.support(point,.38,.43,['player',vehicle])
      const parking=yaw===undefined?[]:[yaw,yaw+Math.PI].map(angle=>{
        if(!support)return {angle,blocked:'no-floor'}
        const at:Vec=[x,support.y,z]
        if(wet||p.dryEdge(at))return {angle,blocked:'water'}
        const fit=parkingPose(p,e,at,angle)
        if(!fit)return {angle,blocked:'wheel-support'}
        const blocked=vehicleClearance(p,e,fit.p,angle,fit.pitch,0,true,fit.roll)??
          vehicleClearance(p,e,fit.p,angle,fit.pitch,0,false,fit.roll)
        return {angle,blocked,foot:fit.p}
      })
      const edges=replay?undefined:row.rim.map(r=>native(pages.blocks(pages.locate({page:r.page,chunk:r.chunk,sourceFace:r.face}))[r.chunk],r))
      return {id:row.id,rank:row.rank,point:replay?point:row.point,edges,floor,standing,wet,deck,footOnly:roads.footOnly(x,z),parking}
    })
    return {schema:1,world:def.version,replay:replay?.world,vehicle,rows}
  }finally{world.dispose()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [input,output,mode,source]=process.argv.slice(2)
  assert(output&&(!mode||(mode==='--replay'&&source)),'Expected voids.json NEW.json [--replay CURRENT-WITNESS.json]')
  const raw=readFileSync(input),def=compile(loadSources('campus'),'campus')
  const sha256=createHash('sha256').update(raw).digest('hex')
  const replay=mode?subject.parse(JSON.parse(readFileSync(source,'utf8'))):undefined
  if(replay)assert.equal(sha256,replay.sha256,'Wrong replay source')
  const data=await openingWitness(def,JSON.parse(raw.toString('utf8')),replay)
  writeFileSync(output,JSON.stringify({...data,sha256})+'\n',{flag:'wx'})
  console.log(data.world.slice(0,12),data.rows.length,'openings,',data.rows.filter(r=>r.parking.length).length,'on a mapped way')
}
