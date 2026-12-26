// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{after} from 'node:test'
import {readFileSync} from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {entityLayout} from '../../src/systems/layout'
import {campusContacts} from '../src/campusContacts'
import {Ground,type Box,dist} from '../src/ground'
import {Game,blank,Person} from '../src/sim'

await ready()
const def=compile(loadSources('campus'),'campus'),w=new World(def)
const boxes:Box[]=[]
for(const e of def.entities){
  const b=e.body
  if(b?.mode==='fixed'&&b.shape==='box')boxes.push([e.id,...e.p,...b.size,b.rotation??e.yaw??0])
}
const file=(key:string)=>JSON.parse(readFileSync('local/v15/web/'+key+'.json','utf8'))
const trim=file('clearance')
const g=new Ground(surfaceFor(def)!,boxes,file('apron'),false,trim)
for(const [id,faces] of Object.entries<number[][]>(trim.structures))w.physics.installWalkSurface('prop.'+id,faces)
for(const [id,faces] of Object.entries<number[][]>(trim.crowns))w.physics.installWalkSurface('crown.'+id,faces)
const sync=campusContacts(w,g)
const query=(id:string)=>Array.from(g.names).filter(([,n])=>n===id).map(([h])=>g.world.getCollider(h))
after(()=>{w.dispose();g.world.free()})

test('Narrow-phase shapes agree on both sides of a handoff, including every gate stone, rim, bin, door and hump',()=>{
 let stone=0,door=0,hoop=0,hump=0
 const originals=new Map<string,R.Collider[]>()
 w.physics.world.forEachCollider(c=>{
   const id=w.physics.id(c)
   const list=originals.get(id)??[]
   list.push(c);originals.set(id,list)
 })
 for(const e of def.entities){
   const b=e.body
   if(e.ring)hoop++
   else if(b?.mode==='fixed'&&b.shape==='lathe')stone++
   else if(!e.ride&&b?.mode==='kinematic')door++
   else continue
   const src=originals.get(e.id)!,copies=query(e.id)
   assert.equal(copies.length,src.length,e.id)
   for(const [i,c] of copies.entries()){
     assert.equal(c.shape.type,src[i].shape.type)
     assert.deepEqual(c.translation(),src[i].translation())
     assert.deepEqual(c.rotation(),src[i].rotation())
   }
 }
 for(const {id} of w.physics.speedHumps){
   assert(query(id)[0].shape instanceof R.TriMesh)
   hump++
 }
 assert(stone>=54&&door>=46&&hoop>=2&&hump>=5)
})

test('Both worlds mount the same surveyed parts, with no missing or empty fixture',()=>{
 const ids=new Set<string>()
 w.physics.world.forEachCollider(c=>{if(w.physics.id(c).startsWith('prop.'))ids.add(w.physics.id(c))})
 assert(ids.size>70)
 for(const [id,src] of Object.entries(trim.sources)){
   assert.equal(def.models[id].sha256,src)
 }
 for(const [id,faces] of Object.entries<number[][]>(trim.structures)){
   const key='prop.'+id
   assert(ids.has(key)&&faces.length&&query(key).length===1,key)
   const c=query(key)[0]
   assert(c.shape instanceof R.TriMesh)
   assert(c.shape.indices.length>0)
 }
})

test('Room arrangements do not leave the other layout solid',()=>{
 const variants=def.entities.filter(e=>e.body?.mode==='fixed'&&entityLayout(e.tags))
 assert(variants.length>=2)
 for(const n of [0,1,0]){
   w.physics.applyLayouts(Object.fromEntries(variants.map(e=>[entityLayout(e.tags)!.key,n])))
   sync(true)
   for(const e of variants)assert.equal(query(e.id)[0].isEnabled(),entityLayout(e.tags)!.index===n,e.id)
 }
})

test('A case blocks a walking capsule, clears its original position when carried, and is solid at its new location',()=>{
 const id='kit.case',body=w.physics.object(id),c=query(id)[0],start=body.translation()
 const end={x:start.x+.27,y:start.y+.38,z:start.z+2}
 const named=(at:typeof start)=>g.world.castRay(new R.Ray({...at,y:at.y+.7},{x:0,y:-1,z:0}),.8,true,undefined,undefined,undefined,undefined,obj=>obj.handle===c.handle)
 assert(named(start))
 try{
   w.actor.held=id
   sync(true)
   assert(!named(start))
   body.setTranslation(end,true)
   w.actor.held=null
   sync(true)
   assert(!named(start)&&named(end))
   const p={x:end.x,y:end.y-.21,z:end.z+1.1}
   g.slide(p,0,-1.1,1.58,true)
   assert(p.z>end.z+.42)
 }finally{
   body.setTranslation(start,true)
   w.actor.held=null
   sync(true)
 }
})

test('The pavilion stone has a real crown in both query worlds',()=>{
 const at={x:101.59,y:3,z:462.14}
 g.focus([at]);w.physics.ensure([at.x,at.y,at.z]);w.physics.world.step()
 for(const world of [g.world,w.physics.world]){
   const hit=world.castRayAndGetNormal(new R.Ray(at,{x:0,y:-1,z:0}),2,false)
   assert(hit&&hit.normal.y>.9&&Math.abs(3-hit.timeOfImpact-2.62)<.02)
 }
})
const s=new Game(g,undefined,undefined,false)
function ascent(x:number,z:number,yaw:number,move:number,pull:'continue'|'hang'|'release'='continue'){
 const p=s.p=new Person(0,x,z,yaw)
 s.tick=0;s.events=[];s.refresh()
 p.y=g.floor(x,z,1.3,2);p.last=p.point()
 let action=false,caught=false,stopped=false
 for(let i=0;i<240;i++){
   const second=!action&&p.climb?.phase==='hang'&&pull!=='continue'
   const actions=i===0?['jump']:second?[pull==='release'?'cancel':'jump']:[]
   if(second)action=true
   s.step({...blank(),yaw,move:stopped?0:move,actions})
   if(p.climb)caught=true
   if(caught&&!p.climb)stopped=true
   if(i>74&&!p.climb&&p.grounded)break
 }
 assert(p.grounded&&!p.climb&&g.safe(p,1.56),JSON.stringify({x,z,move,p:p.point(),grounded:p.grounded,phase:p.climb?.phase,events:s.events}))
 assert(!s.events.some(e=>e.name==='support.recover'))
 return {p,events:s.events.map(e=>e.name)}
}
test('One jump reaches the stone from both sides and oblique approaches. A second jump pulls up from stillness',()=>{
 for(const [x,z,yaw,m] of [[101.6,463,Math.PI,0],[101.6,464.2,Math.PI,1],[101.79,463.3,Math.PI,1],
   [101.25,463.04,Math.PI,1],[101.5,461.3,0,1],[100.9,463.9,Math.PI-24*Math.PI/180,1]]){
   const {p,events}=ascent(x,z,yaw,m,m?'continue':'hang')
   assert(events.includes('ledge.hang')&&events.includes('ledge.done'),[x,z,...events].join())
   assert(p.y>2.45&&p.y<=2.66&&dist(p,{x:101.59,z:462.15})<.77)
   assert(Math.abs(g.floor(p.x,p.z,p.y+.055)-p.y)<.008)
 }
})
test('Letting go drops back at the foot of the stone. A retreating jump and an outside miss never attach',()=>{
 const {p,events}=ascent(101.6,463,Math.PI,0,'release')
 assert(events.includes('ledge.drop')&&!events.includes('ledge.done')&&p.y<.24)
 for(const [x,z,m] of [[101.6,463,-1],[102.84,463.5,1]]){
   const {events}=ascent(x,z,Math.PI,m)
   assert(!events.includes('ledge.begin'))
 }
})
