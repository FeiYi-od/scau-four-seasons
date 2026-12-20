// SPDX-License-Identifier: MIT
/** Isolate the source atlas and shop preview. No writes to game content, no
 * editing of a shared compiled surface, no changes to the WSP or live build. */
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,symlinkSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {geometryReader} from '../../../src/adapters/mapGeometry'
import {registerSurface,SurfaceData,surfaceFor,type ContactPage} from '../../../src/content/surface'
import {footSpace,planTransfer,seatEntries,seatApproach,seatPassage,type SeatLocation} from '../../../src/systems/transfer'
import {World} from '../../../src/kernel/world'
import {sitePreview} from './site'
import {shopMask,type ShopMask} from './mask'
import {ready} from '../../../src/kernel/physics'
import {clamp,look,plane} from '../../../src/kernel/math'
import type {Vec,WorldDef} from '../../../src/content/schema'

const root=resolve(process.argv[2])
const asset='public/models/ts13.glb.gz',file='content/packs/ts13.json'
const data=JSON.parse(readFileSync(join(root,file),'utf8'))
const index=JSON.parse(readFileSync(join(root,'source.json'),'utf8'))
function mount(){
  const tmp=mkdtempSync(join(root,'.test-'))
  try{
    mkdirSync(join(tmp,'public/models'),{recursive:true})
    for(const name of ['content','public/campus',...readdirSync('public/models').map(s=>'public/models/'+s)])
      symlinkSync(resolve(name),join(tmp,name))
    symlinkSync(join(root,asset),join(tmp,asset))
    return compile([...loadSources('campus'),{file,data}],'campus',{root:tmp})
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
async function inspect(def:WorldDef){
  const model=def.models.ts13
  assert.equal(model.sha256,index.export.sha256)
  assert.equal(model.triangles,index.export.drawn)
  assert.equal(model.nodes,index.export.nodes)
  const glb=gunzipSync(readFileSync(join(root,asset)))
  const g=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
  for(const o of index.objects)for(const hit of o.draw){
    const mesh=g.scene.getObjectByName(hit.node)
    assert.ok(mesh&&'geometry' in mesh)
    if(hit.instance!==undefined)assert.ok('count' in mesh&&hit.instance<Number(mesh.count))
    else assert.ok(hit.firstFace+hit.faces<=(mesh.geometry as {index:{count:number}}).index.count/3)
  }
  return {meshObjects:index.objects.length,baskets:index.objects.filter((o:{name:string})=>o.name.includes('手提篮')).length,
    seats:def.entities.filter(e=>e.seat&&e.id.startsWith('ts13.')).length,triangles:model.triangles,instances:model.instances}
}

// Transfer the upstream R78 shop_cut relief to the actual engine grid.
// In addition the obsolete dormitory stairs are still physical wall-ground
// triangles in this particular archive. Replace only faces inside the apron.
class ShopPreview extends SurfaceData{
  removed=new Set<number>()
  rules:ShopMask['physical']=[]
  override triangles(page:ContactPage){
    const a=super.triangles(page)
    const rule=this.rules.find(row=>row.id===page.key)
    if(!rule)return a
    assert.equal(a.length,9*rule.faces)
    let n=0
    for(let i=0;i<a.length;i+=9){
      if(rule.drop.some(([start,count])=>i/9>=start&&i/9<start+count))this.removed.add(i/9)
      else{a.copyWithin(n,i,i+9);n+=9}
    }
    return a.subarray(0,n)
  }
}
function isolate(def:WorldDef,mask:ShopMask){
  const s=surfaceFor(def)!,atlas=def.atlas!
  assert.equal(atlas.contact.sha256,'ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236')
  const preview=new ShopPreview(gunzipSync(readFileSync('public/'+atlas.contact.path)),s.roads,s.cover,s.finishes,s.layers)
  preview.rules=mask.physical
  const cuts=mask.grid.length
  for(const [i,before,after] of mask.grid){
    assert.equal(preview.grid[i],before)
    preview.grid[i]=after
  }
  registerSurface(def,preview)
  return {preview,cuts}
}
const aisle=(x:number,y=-10.9):Vec=>[x,y,500.039-(x-1013.32)*.003875]
function audit(def:WorldDef){
  const read=geometryReader(def),w=new World(def,true)
  try{
    return [1012,1019,1024].map(x=>{
      const p=aisle(x,x<1018?-10.921:-10.9)
      w.physics.ensure(p)
      const g=read({schema:1,point:p,limit:6})
      assert.ok(g.available)
      const support=w.physics.support(p,2.1,2)
      return {x,expectedY:p[1],currentY:support?.y,host:support?.id,
        blocker:w.physics.standBlocker(p,['player']),visible:g.layers.map(a=>a.y)}
    })
  }finally{w.dispose()}
}
function walk(def:WorldDef){
  const w=new World(def,true)
  try{
    w.run({type:'debug.pose',p:aisle(1007,-11.32),yaw:-Math.PI/2},'debug')
    w.advance(20)
    const route=[]
    for(const x of [1012,1016,1020,1024,1027,1020,1014,1007]){
      const dest=aisle(x)
      for(let i=0;i<110;i++){
        const d=plane(dest,w.actor.p)
        if(d<.15)break
        w.run({type:'look',yaw:look(w.actor.p,dest),pitch:-.09})
        w.run({type:'move',forward:clamp(d,.2,1),right:0})
        w.advance(5)
      }
      w.run({type:'move',forward:0,right:0});w.advance(15)
      const p=w.actor.p,support=w.physics.support(p)
      const block=w.physics.standBlocker(p,['player'])
      route.push({x,p:[...p],support,block,ok:plane(p,dest)<.24&&w.actor.grounded})
      if(!route.at(-1)!.ok)break
    }
    return route
  }finally{w.dispose()}
}
function clearance(w:World,s:SeatLocation){
  const p=w.physics,foot=p.support(s.p,.05,.15,[s.host]),options=seatEntries(s.p,s.yaw,seatApproach(p,s.host,s.p,s.yaw),true)
  const blocker=p.standBlocker(s.p,['player',s.host])
  const table=w.def.entities.filter(e=>/^ts13\.table\d+$/.test(e.id)).map(e=>{
    const dx=s.p[0]-e.p[0],dz=s.p[2]-e.p[2],u=Math.cos(e.yaw!),v=Math.sin(e.yaw!)
    assert.ok(e.body?.shape==='box')
    return {id:e.id,gap:Math.hypot(Math.max(0,Math.abs(dx*u-dz*v)-e.body.size[0]/2),
      Math.max(0,Math.abs(dx*v+dz*u)-e.body.size[2]/2))}
  }).sort((a,b)=>a.gap-b.gap)[0]
  const failures:Record<string,number>={}
  for(const q of options){
    const via=footSpace(p,q)
    const failure=via?seatPassage(p,via,s.p,s.host)??'clear':p.standBlocker(q,['player'])??'landing-support'
    failures[failure]=(failures[failure]??0)+1
  }
  return {id:s.slot,p:s.p,blocker,foot:foot?.id,deltaY:foot&&+(foot.y-s.p[1]).toFixed(4),
    table:table&&{id:table.id,centreToEdge:+table.gap.toFixed(4)},failures}
}
function seating(def:WorldDef){
  const w=new World(def,true),reachable:string[]=[],blocked:string[]=[],diagnostics=[]
  try{
    for(const key of w.seats.byKey.keys()){
      if(!key.startsWith('ts13.'))continue
      const s=w.seats.resolve(key)!
      w.physics.ensure(s.p)
      const detail=clearance(w,s)
      const out=planTransfer(w.physics,{p:s.p,yaw:s.yaw,pitch:0},'stand',s.host,key,s.p,s.yaw)
      const back=out&&planTransfer(w.physics,{p:out.walk,yaw:s.yaw+Math.PI,pitch:0},'sit',s.host,key,s.p,s.yaw)
      if(!out||!back){blocked.push(key);diagnostics.push({...detail,stage:out?'sit-plan':'stand-plan'});continue}
      w.run({type:'debug.pose',p:out.walk,yaw:s.yaw+Math.PI},'debug')
      w.advance(12)
      w.run({type:'sit',id:key});w.advance(160)
      if(w.actor.seated?.slot!==key){blocked.push(key);diagnostics.push({...detail,stage:'sit'});continue}
      w.run({type:'stand'});w.advance(160)
      if(w.actor.seated||!w.actor.grounded){blocked.push(key);diagnostics.push({...detail,stage:'stand'})}
      else reachable.push(key)
    }
  }finally{w.dispose()}
  return {reachable,blocked,diagnostics}
}
await ready()
const baseline=compile(loadSources('campus'),'campus')
const before=audit(baseline),def=mount(),geometry=await inspect(def)
const mask=shopMask(def)
assert.deepEqual(mask,JSON.parse(gunzipSync(readFileSync('content/authoring/shop/cut.json.gz')).toString()))
const {preview,cuts}=isolate(def,mask)
const route=walk(def)
let site
if(process.argv[3]){
  const dst=resolve(process.argv[3])
  const {data:sample,stats}=sitePreview(def,data,root,dst,mask)
  const studio=compile([{file,data:sample}],'ts13',{root:dst})
  const path=walk(studio)
  site={...stats,path,seating:seating(studio)}
}
const seats=seating(def)
console.log(JSON.stringify({before,geometry,cuts,mask:mask.digest,removed:[...preview.removed],route,seats,site},null,2))
assert.equal(preview.removed.size,mask.stats.contacts)
assert.equal(geometry.baskets,9)
assert.equal(geometry.seats,43)
assert.ok(seats.reachable.length,'No accessible TS13 seats')
assert.ok(route.some(row=>row.support?.id==='ts13.floor'),'missing shop support')
if(site)assert.ok(site.path.every(row=>row.ok),'TS13 standalone walk blocked')
assert.ok(route.every(row=>row.ok),'TS13 preview walk blocked')
