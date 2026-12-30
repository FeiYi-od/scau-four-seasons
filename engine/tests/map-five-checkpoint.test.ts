// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {compile,hash} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {priorDistrict} from '../src/content/districtRevision'
import {simulationKey} from '../src/content/compatibility'
import {freshRoads,readSpatialAsset} from '../src/content/compileAtlas'
import {ContactLayers} from '../src/content/contactLayers'
import {Cover} from '../src/content/cover'
import {Finishes} from '../src/content/finishes'
import type {Vec} from '../src/content/schema'
import {registerSurface,surfaceFor,SurfaceData,type FileRef} from '../src/content/surface'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {sealedCourses} from '../src/kernel/fiveRecovery'
import {dist} from '../src/kernel/math'
import {beforeFive} from './fixtures/preArt'

const source=loadSources('campus'),d=compile(source,'campus')
const receipt=source.find(i=>i.atlas)!.upgrades!.find(r=>r.district?.asset==='five')!
const row=receipt.district!
const keys=['piaoxiang73','heyuan77','house15','sanjiao89','heishan90']

test('five sites / only the signed set of models, routes and previous simulation can migrate',()=>{
  assert.equal(d.compatibility,receipt.to)
  assert.deepEqual(receipt.from,[beforeFive])
  assert.deepEqual(row.members,keys)
  const {parent}=priorDistrict(d,row,beforeFive)
  assert.equal(simulationKey(parent),beforeFive)
  assert(!parent.entities.some(e=>d.index[e.id]?.pack===row.pack))
  assert(!parent.paths.some(p=>d.index[p.id]?.pack===row.pack))
  for(const [asset,parcel] of [['heyuan77','205491391'],['house15','383469181']]){
    const id='campus.plot.'+parcel,arrival='district.'+asset+'.arrival'
    assert(d.entities.find(e=>e.id===id)!.plot!.entries.includes(arrival))
    assert(!parent.entities.find(e=>e.id===id)!.plot!.entries.includes(arrival))
  }
  for(const members of [keys.slice(1),[...keys].reverse(),[...keys,keys[0]],['hs031',...keys.slice(1)]]){
    assert.throws(()=>priorDistrict(d,{...row,members},beforeFive),/invalid-checkpoint-district/)
  }
  for(const change of [{pack:'campus.world'},{previousLayer:'a'.repeat(64)},{previousRelief:'a'.repeat(64)}])
    assert.throws(()=>priorDistrict(d,{...row,...change},beforeFive),/invalid-checkpoint-district/)
  const routes=d.paths.map(p=>p.site===keys[0]?{...p,destination:'district.heyuan77.arrival'}:p)
  assert.throws(()=>priorDistrict({...d,paths:routes},row,beforeFive),/invalid-checkpoint-district/)
  assert.throws(()=>priorDistrict({...d,spawn:'district.heyuan77.arrival'},row,beforeFive),/invalid-checkpoint-district/)
})

test('five sites / inherited ground regions remain ordered and a single packet still stops at 64',()=>{
  const local=receipt.onGroundChange!
  assert.equal(local.length,5)
  const immediate=d.upgrades!.find(u=>u.from.includes(beforeFive))
  assert.deepEqual(immediate,{from:[beforeFive],onGroundChange:local})
  const longest=d.upgrades!.map(u=>u.onGroundChange??[]).sort((a,b)=>b.length-a.length)[0]
  assert.equal(longest.length,60+local.length)
  assert.deepEqual(longest.slice(-local.length),local)
  for(const [i,change] of local.entries()){
    const arrival='district.'+keys[i]+'.arrival'
    assert('fallback' in change&&change.fallback===arrival)
    const at=d.entities.find(e=>e.id===arrival)!.p
    assert(at.every((x,j)=>x>=change.bounds[0][j]&&x<=change.bounds[1][j]))
    for(const prior of longest.slice(0,60)){
      const [lo,hi]=prior.bounds
      assert(lo.some((v,j)=>v>change.bounds[1][j]||hi[j]<change.bounds[0][j]),arrival)
    }
  }
  const inputs=loadSources('campus')
  inputs.find(i=>i.atlas)!.upgrades!.find(r=>r.district?.asset==='five')!.onGroundChange=Array(65).fill(local[0])
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-ground/)
})

// A Blender refit that moves a wall or opens a doorway must revisit its
// recovery contour too. Sample the actual signed mesh between corners.
test('five sites / closed recovery boundaries still follow installed walls',()=>{
  const s=surfaceFor(d)!
  for(const {key,ring,bottom,top} of sealedCourses){
    const y=(bottom+top)/2,segments:number[][]=[]
    const pages=new Set([...s.pages.values()].flatMap(rows=>rows.filter(r=>r.kind==='five-'+key+'-wall')))
    for(const page of pages){
      const v=s.triangles(page)
      for(let i=0;i<v.length;i+=9){
        if(Math.min(v[i+1],v[i+4],v[i+7])>y||Math.max(v[i+1],v[i+4],v[i+7])<y)continue
        for(let j=0;j<3;j++){
          const a=i+3*j,b=i+3*((j+1)%3)
          if(v[a+1]===v[b+1])segments.push([v[a],v[a+2],v[b]-v[a],v[b+2]-v[a+2]])
        }
      }
    }
    for(let i=0;i<ring.length;i++){
      const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length]
      const n=Math.ceil(Math.hypot(u-x,v-z)/.2)
      for(let j=0;j<n;j++){
        const px=x+(u-x)*j/n,pz=z+(v-z)*j/n
        assert(segments.some(([a,b,dx,dz])=>{
          const t=Math.min(1,Math.max(0,((px-a)*dx+(pz-b)*dz)/(dx*dx+dz*dz)))
          return Math.hypot(px-a-t*dx,pz-b-t*dz)<.02
        }),key+' '+[px,pz])
      }
    }
  }
})

// Build the actual previous physical world, without a second archive. The
// sole change in the relief stream was the last entry in its parent list.
// Compare the reconstructed, uncompressed bytes to the 6fb7354d capture.
function predecessor(){
  const {parent}=priorDistrict(d,row,beforeFive)
  const atlas=parent.atlas!,layers=atlas.layers!
  const [five,live]=d.atlas!.layers!.slice(-2)
  const inflate=(file:FileRef)=>gunzipSync(readSpatialAsset(file))
  const raw=inflate(live),size=raw.readUInt32LE(0)
  const entry=Buffer.from(','+JSON.stringify([five.path,five.sha256]))
  const offset=raw.indexOf(entry)
  assert(offset>=4&&offset+entry.length<4+size)
  // scripts/campus/common.py aligns the JSON directory to four bytes.
  const end=4+size,header=Buffer.concat([raw.subarray(0,offset),raw.subarray(offset+entry.length,end)])
  const padding=Buffer.alloc((4-header.length%4)%4,32)
  const old=Buffer.concat([header,padding,raw.subarray(end)])
  old.writeUInt32LE(header.length-4+padding.length)
  assert.equal(hash(old),'2e7323738ee57d8424fc30b55a6e5d38dec777feb033782f44dbafac5422828d')
  layers.at(-1)!.bytes=2027179
  const contacts=new ContactLayers(atlas,[...layers.slice(0,-1).map(inflate),old])
  const finishes=new Finishes(inflate(atlas.finishes!),{geometry:atlas.geometry.sha256,contact:atlas.contact.sha256})
  registerSurface(parent,new SurfaceData(inflate(atlas.contact),freshRoads(atlas),new Cover(inflate(atlas.cover!)),finishes,contacts))
  parent.version=hash(JSON.stringify({...parent,version:''}))
  return parent
}

test('five sites / genuine old footholds survive handoff without changing the input or losing navigation',async()=>{
  await ready()
  const old=new World(predecessor(),true),next=new World(d,true)
  try{
    old.advance(36)
    const base=old.save()
    const points:Vec[]=[[1393,-19.943,325],[993,-17.413,-348],[-750,-3.942,87],
      [-289,.574,94],[-258,-4.678,484]]
    for(const [i,p] of points.entries()){
      old.load(base)
      assert(old.run({type:'visit',p,yaw:0}).some(e=>e.type==='actor.travelled'),keys[i])
      old.advance(28)
      assert(old.actor.grounded&&dist(old.actor.p,p)<.05)
      const input=old.save(),copy=structuredClone(input)
      assert.equal(old.resume(input),'exact')
      assert.equal(next.resume(input),'upgrade')
      assert.deepEqual(input,copy)
      const landing=next.position('district.'+keys[i]+'.arrival')
      assert(dist(next.actor.p,p)<2||dist(next.actor.p,landing)<.1)
      for(let frame=0;frame<30;frame++)assert(!next.step().some(e=>e.type==='actor.recovered'))
      assert(next.actor.grounded&&!next.actor.water&&!next.physics.standBlocker(next.actor.p,['player']),keys[i])
      assert.equal(next.resume(next.save()),'exact')
    }
    // The old collision mesh still supports a human-sized capsule here.
    // Test the sealed volumes separately from doors and open eaves.
    const closed:[string,number,number][]=[
      ['house15',-730,89],['sanjiao89',-285,90],['heyuan77',958,-364],
      ['piaoxiang73',1397,341],['heishan90',-219,477.5]
    ]
    for(const [key,x,z] of closed){
      old.load(base)
      const ground=old.physics.stream!.data.height(x,z),p:Vec=[x,ground+.015,z]
      assert(old.run({type:'visit',p,yaw:0}).some(e=>e.type==='actor.travelled'),key)
      old.advance(28)
      const input=old.save(),copy=structuredClone(input)
      assert(old.actor.grounded&&dist(old.actor.p,p)<.05,key)
      assert.equal(next.resume(input),'upgrade')
      assert.deepEqual(input,copy)
      const at=next.position('district.'+key+'.arrival')
      assert(dist(next.actor.p,at)<.08,key)
      const last=input.state.lastSafe.p
      assert(dist(next.state.lastSafe.p,at)<.08||dist(last,p)>1&&dist(next.state.lastSafe.p,last)<.01,key)
      assert(!next.physics.standBlocker(next.actor.p,['player']),key)
      assert(next.run({type:'visit',p,yaw:0}).some(e=>e.type==='command.rejected'&&e.data?.reason==='landing-blocked'),key)
      assert(dist(next.actor.p,at)<.08,key)
    }
    for(const [key,x,y,z] of [['house15',-730,15.582,89],['heyuan77',958,-3.688,-364]] as const){
      old.load(base)
      assert(old.run({type:'visit',p:[x,y,z],yaw:0}).some(e=>e.type==='actor.travelled'),key)
      old.advance(28)
      assert.equal(next.resume(old.save()),'upgrade')
      assert(Math.hypot(next.actor.p[0]-x,next.actor.p[2]-z)<.01,key)
      assert(next.physics.support(next.actor.p)?.id.startsWith('surface.five-'+key+'-floor.'),key)
      assert(!next.physics.standBlocker(next.actor.p,['player']),key)
      next.advance(30)
      assert(next.actor.grounded,key)
    }
    old.load(base)
    const bike='fleet.commuter.hs-067-09',target='district.tsexpress.aisle'
    old.run({type:'summon',id:bike});old.advance(30)
    old.run({type:'mark',id:target})
    const input=old.save()
    assert.equal(input.state.actor.destination,target)
    assert.equal(next.resume(input),'upgrade')
    assert.equal(next.actor.destination,target)
    assert(dist(next.position(bike),input.objects[bike].p)<.001)
    assert.deepEqual(next.state.vehicles,input.state.vehicles)
    const surface=next.save()
    assert.throws(()=>next.resume({...input,compatibility:'e'.repeat(64)}),/incompatible-save/)
    assert.deepEqual(next.save(),surface)
  }finally{next.dispose();old.dispose()}
})
