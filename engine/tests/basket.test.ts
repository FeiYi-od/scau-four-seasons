// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Raycaster,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {driveLane,driver} from '../scripts/qa/cabin-lane'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Activity,Entity,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {Playback} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {context} from '../src/authoring/discovery'
import {mountAddon} from '../src/content/addons'
import {readAssertions,verifyAssertions} from '../src/authoring/assertions'
import {dist,look,plane,vadd,xyz} from '../src/kernel/math'
import {basketPoint,basketPlates} from '../src/systems/basket'
import {vehicleDirectory} from '../src/systems/vehicleDirectory'
import {vehicleBody} from '../src/systems/riding'
import type {Fact} from '../src/kernel/events'

await ready()
const campus=compile(loadSources('campus'),'campus')
const field=(id:string)=>structuredClone(campus.entities.find(e=>e.id===id)!)
const id='street.scooter',item='parcel'
const carriers=['blue','yellow','cycle','moped'] as const
type Key=typeof carriers[number]
function fixture(key:Key,side=1,blocked=false){
  const bike=field('fleet.'+key),s=bike.ride!,ball=field('sport.ball')
  delete bike.view;delete ball.view;delete ball.tags
  bike.id=id;ball.id=item;bike.yaw=0
  bike.p=vehicleBody([0,.003,0],s,0,0);s.parking=['park'];s.noRide=[]
  const z=s.basket!.floor[2]
  const origin:Vec=[side*.79,0,z]
  ball.p=[side*1.42,.13,z]
  const extra:Entity[]=blocked?[{id:'screen',name:'wall',p:[side*.345,1,z],body:{mode:'fixed',shape:'box',size:[.011,2,.93]}}]:[]
  const pack={schema:1,map:'trial',id:'trial',title:'配送练习',spawn:'start',entities:[
    {id:'start',name:'start',p:origin,anchor:{target:ball.p}},
    {id:'park',name:'park',p:[3,.003,-6],anchor:{target:[3,1,-7]}},
    {id:'ground',name:'floor',p:[0,-.25,0],body:{mode:'fixed',shape:'box',size:[410,.5,410]}},
    bike,ball,...extra],rules:[{id:'delivery',on:{type:'basket.entered',subject:id,target:item},
      do:[{op:'increment',key:'loads',amount:1}]}]}
  return {s,bike,ball,pack,make:()=>compile([{data:pack,file:'trial.json'}],'trial')}
}
function testDrive(key:Key,side=1,blocked=false,steps?:Activity['steps']){
  const {make,s,bike,pack}=fixture(key,side,blocked)
  if(steps)Object.assign(pack,{actions:[{id:'ride.back',title:'带球出门',description:'把同一颗球取回',icon:'ride',steps}]})
  const def=make(),w=new World(def)
  const log:Fact[]=[]
  w.events.subscribe(batch=>log.push(...batch))
  const basket=()=>basketPoint(s,w.state.vehicles[id],w.position(id))
  const aim=()=>w.run({type:'look',yaw:look(w.actor.p,basket()),pitch:-.51})
  const use=()=>w.run({type:'use'})
  const present=()=>{
    w.advance(17)
    assert.equal(w.focus()?.id,item)
    use();w.advance(88)
    aim();w.advance(116)
    assert.equal(w.actor.held,item)
  }
  const load=()=>{
    present()
    assert.deepEqual(w.storageFocus(),{id,name:'车筐',inside:true})
    const start=w.position(item)
    use()
    // Releasing changes gravity and contact filters, not the transform.
    assert(dist(start,w.position(item))<.01)
    assert.deepEqual(w.basketContents(id),[])
    w.advance(113)
    assert.deepEqual(w.basketContents(id),[item])
    assert(start[1]-w.position(item)[1]>.06)
    assert(w.physics.object(item).isDynamic())
    assert.equal(w.physics.object(item).gravityScale(),1)
  }
  return {w,log,aim,basket,s,bike,present,load,use,def}
}

for(const key of carriers)for(const side of [-1,1]){
  test(key+' / walk-up controls can load a round object, mount, drive and park, side '+side,()=>{
    const {w,log,load,basket,use,def}=testDrive(key,side)
    try{
      load()
      assert.equal(w.basketFocus()?.id,item)
      assert.equal(w.focus()?.id,id)
      assert.equal(w.describeActor().retrieve,item)
      assert.equal(w.state.flags.loads,1)
      const report=vehicleDirectory(w)().items[0]
      assert.deepEqual(report.basket,[item])
      report.basket!.length=0
      use();w.advance(311)
      assert.equal(w.actor.riding,id)
      w.run({type:'move',forward:1,right:0});w.advance(key==='cycle'?360:290)
      w.run({type:'move',forward:1,right:.21});w.advance(121)
      assert(w.state.vehicles[id].odometer>23)
      assert(Math.abs(w.state.vehicles[id].steer)>.01)
      assert(plane(basket(),w.position(item))<.128)
      w.run({type:'move',forward:0,right:0,brake:true});w.advance(189)
      use();w.advance(253)
      assert.equal(w.actor.riding,null)
      assert.deepEqual(w.basketContents(id),[item])
      assert.equal(w.state.flags.loads,1)
      assert.deepEqual(log.filter(e=>e.type==='command.rejected'||e.type==='actor.blocked'||e.type==='basket.left'),[])
      const entered=log.filter(e=>e.type==='basket.entered')
      assert.equal(entered.length,1)
      assert.equal(entered[0].origin,'physics')
      assert.equal(entered[0].cause,log.find(e=>e.type==='grip.released')?.id)
      const twin=new World(def)
      try{
        const tape=new Playback(twin,w.recording)
        tape.advance(tape.remaining)
        assert.deepEqual(twin.basketContents(id),[item])
        assert(dist(twin.position(item),w.position(item))<.002)
      }finally{twin.dispose()}
    }finally{w.dispose()}
  })
}

for(const key of ['cycle','moped'] as const)test(key+' / the actual wired basket clears the whole ball drop, including the light',async()=>{
  const {s,ball}=fixture(key),b=s.basket!
  const raw=Uint8Array.from(gunzipSync(readFileSync('public/models/'+key+'.glb.gz')))
  const {scene}=await new GLTFLoader().parseAsync(raw.buffer,'')
  scene.updateMatrixWorld()
  const fork=scene.getObjectByName('Steering') as Mesh
  assert(ball.body?.shape==='ball')
  const r=ball.body.radius,point=new Vector3(...b.floor)
  const from=point.clone().add(new Vector3(0,.54,0))
  const floor=new Raycaster(from,new Vector3(0,-1,0)).intersectObject(fork,true)[0].point
  assert(floor.distanceTo(point)<.001)
  // Cast at the actual uppermost horizontal wire. The envelope is the
  // free opening on the inside of that wire, not the outside dimension.
  for(const sign of [-1,1])for(const axis of [0,1]){
    const d=new Vector3().setComponent(axis*2,sign)
    const y=point.clone().add(new Vector3(0,b.height,0))
    const hit=new Raycaster(y,d).intersectObject(fork,true)[0]
    assert(Math.abs(hit.distance-b.rim[axis]/2)<.002,'rim '+hit.distance)
  }
  // Project all triangles onto the ball's path. A clear ray down the
  // middle alone would miss an overhanging lamp or a loose bracket.
  const ballCentre=point.clone(),tri=new Triangle(),near=new Vector3()
  let gap=Infinity
  scene.traverse(o=>{
    if(!(o instanceof Mesh))return
    const g=o.geometry,pos=g.getAttribute('position'),idx=g.index!
    for(let i=0;i<idx.count;i+=3){
      tri.a.fromBufferAttribute(pos,idx.getX(i)).applyMatrix4(o.matrixWorld)
      tri.b.fromBufferAttribute(pos,idx.getX(i+1)).applyMatrix4(o.matrixWorld)
      tri.c.fromBufferAttribute(pos,idx.getX(i+2)).applyMatrix4(o.matrixWorld)
      if(Math.max(tri.a.y,tri.b.y,tri.c.y)<b.floor[1]-.004)continue
      for(let n=0;n<=32;n++){
        ballCentre.y=point.y+r+n*.01
        gap=Math.min(gap,tri.closestPointToPoint(ballCentre,near).distanceTo(ballCentre)-r)
      }
    }
  })
  assert(gap>=-.002,'cargo shape clips the model by '+(-gap*1000).toFixed(2)+' mm')
  if(key==='cycle')return
  const lamp=fork.getObjectByName('VehicleHeadlamp') as Mesh
  const wheel=fork.getObjectByName('FrontWheel') as Mesh
  assert(lamp&&wheel)
  const axis=new Vector3(...s.steeringAxis).normalize()
  const casing:number[]=[],fender:number[]=[],p=new Vector3()
  const colors=fork.geometry.getAttribute('color'),pos=fork.geometry.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i).applyMatrix4(fork.matrixWorld)
    if(p.z<-.5&&p.y>.52&&p.y<.72&&Math.abs(p.x)>.035&&colors.getX(i)>.1)casing.push(i)
    if(p.z<-.41&&p.y>.36&&p.y<.46&&Math.abs(p.x)<.056)fender.push(i)
  }
  assert(casing.length>60&&fender.length>20)
  const w=driveLane(field('fleet.moped'),{degrees:90,dir:1,distance:.26,height:.24,obstacle:'curb'})
  try{
    const v=w.state.vehicles[driver]
    w.run({type:'move',forward:0,right:1},'player');w.advance(43)
    assert(v.steer<-.57)
    w.run({type:'move',forward:1,right:1},'player')
    let pitch=0,minGap=Infinity
    for(let i=0;i<124;i++){
      w.step()
      pitch=Math.max(pitch,v.pitch)
      scene.rotation.set(v.pitch,v.yaw,v.roll,'YXZ')
      fork.quaternion.setFromAxisAngle(axis,v.steer)
      wheel.rotation.x=-v.frontTravel/s.wheelRadius
      scene.updateMatrixWorld()
      const y=(i:number)=>p.fromBufferAttribute(pos,i).applyMatrix4(fork.matrixWorld).y
      minGap=Math.min(minGap,Math.min(...casing.map(y))-Math.max(...fender.map(y)))
    }
    assert(pitch>.18&&w.actor.p[1]>.22)
    assert(minGap>.065,'lamp and mudguard clearance '+minGap+' m')
  }finally{w.dispose()}
})

test('basket / a restored load is still physical, with no duplicate arrival on read or restore',()=>{
  const {w,log,load,basket,def}=testDrive('yellow')
  try{
    load()
    const save=w.save(),start=w.position(item)
    const fresh=new World(def)
    try{
      fresh.load(save)
      assert.deepEqual(fresh.basketContents(id),[item])
      for(let i=0;i<7;i++)assert.equal(fresh.basketFocus()?.id,item)
      assert.deepEqual(fresh.save().state,save.state)
      fresh.advance(38)
      assert.equal(fresh.state.flags.loads,1)
      assert(dist(start,fresh.position(item))<.008)
    }finally{fresh.dispose()}
    w.load(save)
    w.run({type:'grab',id:item},'agent')
    assert.equal(w.actor.held,item)
    assert.deepEqual(w.basketContents(id),[])
    assert(dist(start,w.position(item))<.032)
    w.advance(117)
    assert.equal(w.storageFocus()?.inside,true)
    assert(w.position(item)[1]>basket()[1]+.238)
    assert.equal(log.filter(e=>e.type==='basket.left').length,1)
    assert.equal(w.state.flags.loads,1)
  }finally{w.dispose()}
})

test('basket / a wall blocks offering and retrieving, even for explicit Agent commands',()=>{
  const {w,present,basket}=testDrive('blue',1,true)
  try{
    present()
    assert(!w.storageFocus())
    w.run({type:'drop'})
    w.physics.warp(item,vadd(basket(),[0,.235,0]))
    w.advance(178)
    assert.deepEqual(w.basketContents(id),[item])
    assert(!w.basketFocus())
    assert(w.run({type:'grab',id:item},'agent').some(e=>e.type==='command.rejected'))
    assert.equal(w.actor.held,null)
  }finally{w.dispose()}
})

test('basket / a glancing hit on the inside of the front lip can rebound into the basket',()=>{
  const {w,load,log}=testDrive('blue')
  try{
    load()
    const p=w.physics
    p.object(item).applyImpulse(xyz([0,2.67,-1.68]),true)
    w.advance(4)
    assert(p.velocity(item)[2]>0)
    w.advance(26)
    assert.deepEqual(w.basketContents(id),[])
    w.advance(165)
    assert.deepEqual(w.basketContents(id),[item])
    assert.deepEqual(log.filter(e=>e.type.startsWith('basket.')).map(e=>e.type),
      ['basket.entered','basket.left','basket.entered'])
    assert.equal(w.state.flags.loads,2)
  }finally{w.dispose()}
})

test('basket / a hard upward impulse ejects the real body and the unused collision work retires',()=>{
  const {w,load,log,s}=testDrive('blue')
  try{
    load()
    const p=w.physics,o=p.object(id)
    assert.equal(basketPlates(s.basket!).length,5)
    assert.equal(p.baskets.active,1)
    assert.equal(o.numColliders(),3)
    // A steeper impulse crosses the front lip before travelling forward.
    p.object(item).applyImpulse(xyz([0,4,-1]),true)
    w.advance(168)
    assert.equal(log.filter(e=>e.type==='basket.left').length,1)
    assert.deepEqual(w.basketContents(id),[])
    assert(plane(w.position(item),w.position(id))>2.3,JSON.stringify(w.position(item)))
    assert.equal(p.baskets.active,0)
    assert.equal(o.numColliders(),1)
    assert(o.collider(0).collisionGroups()&4)
    assert(o.collider(0).collisionGroups()&16)
  }finally{w.dispose()}
})

test('basket / phone summon accepts a carried item and relocates a separate parked load once',()=>{
  const {w,log,load,basket}=testDrive('blue')
  try{
    load()
    const start=w.position(id)
    w.run({type:'summon',id})
    w.advance(106)
    assert(dist(start,w.position(id))>.5)
    assert(plane(basket(),w.position(item))<.065)
    assert.deepEqual(w.basketContents(id),[item])
    assert(!log.some(e=>e.type==='basket.left'))
    assert.equal(w.state.flags.loads,1)
  }finally{w.dispose()}
  const second=testDrive('yellow')
  try{
    second.present()
    second.w.run({type:'summon',id})
    assert.equal(second.w.actor.held,item)
    assert(second.log.some(e=>e.type==='vehicle.summoned'))
    assert(second.w.run({type:'ride',id}).some(e=>e.type==='command.rejected'&&e.data?.reason==='actor-busy'))
  }finally{second.w.dispose()}
})

test('basket / one open fork volume is inherited by every instance of the authored models',()=>{
  const eligible=campus.entities.filter(e=>e.ride?.basket&&!e.ride.cart&&!e.ride.cabin)
  assert.deepEqual(campus.entities.filter(e=>e.ride?.basket&&e.ride.cart).map(e=>e.id),['fleet.cart'])
  const expected=campus.entities.filter(e=>e.ride&&!e.ride.cabin&&carriers.some(c=>c===e.view?.asset))
  assert(expected.length>260)
  assert.deepEqual(eligible.map(e=>e.id),expected.map(e=>e.id))
  for(const key of carriers)assert(eligible.some(e=>e.view?.asset===key))
  for(const change of ['inverted','behind','wide','no-pivot'] as const){
    const {s,make}=fixture('blue')
    if(change==='inverted')s.basket!.height=.01
    if(change==='behind')s.basket!.floor[2]=.28
    if(change==='wide')s.basket!.rim[0]=.9
    if(change==='no-pivot')delete s.steeringPivot
    assert.throws(make,/vehicle-fit/)
  }
})

const carrying={vehicle:id,item}
const lift:NonNullable<Activity['steps']>[number]={
  label:'从车筐取回球',on:{type:'basket.left',subject:id,target:item},holding:item}
test('activities / catch, carry, park and collect the original ball across a snapshot',()=>{
  const {w,load,use,log,def,basket,aim}=testDrive('blue',1,false,[
    {label:'抓球',on:{type:'grip.taken',target:item},holding:item},
    {label:'放进筐',on:{type:'basket.entered',subject:id,target:item},inBasket:carrying},
    {label:'骑上车',on:{type:'vehicle.mounted',target:id},riding:true,inBasket:carrying},
    {label:'下车',on:{type:'vehicle.dismounted',target:id},riding:false,inBasket:carrying},lift])
  try{
    w.run({type:'action',id:'ride.back'})
    load()
    assert.equal(w.state.challenge?.stage,2)
    const save=w.save()
    w.load(save)
    use();w.advance(260)
    assert.equal(w.state.challenge?.stage,3)
    use();w.advance(252)
    assert.equal(w.state.challenge?.stage,4)
    // Dismount by the saddle, then walk to the rim. There is no pickup through the steering column.
    const approach:Vec=[w.actor.p[0],0,basket()[2]]
    w.run({type:'look',yaw:look(w.actor.p,approach),pitch:-.36})
    w.run({type:'move',forward:.55,right:0})
    for(let i=0;i<118&&plane(w.actor.p,approach)>.10;i++)w.step()
    w.run({type:'move',forward:0,right:0})
    aim();w.advance(55)
    assert.equal(w.basketFocus()?.id,item)
    w.run({type:'grab',id:item})
    assert.equal(w.state.challenge,null)
    const end=log.filter(e=>e.type==='activity.completed')
    assert.equal(end.length,1)
    assert.deepEqual(w.events.trace(end[0].id,3).path.map(e=>e.type),['basket.left','activity.waypoint','activity.completed'])
    assert.ok(def.refs[item].includes('ride.back')&&def.refs[id].includes('ride.back'))
  }finally{w.dispose()}
})
test('activities / a real ejection is not a pickup and an empty bike cannot pass a loaded check',()=>{
  const drop=testDrive('blue',1,false,[lift])
  const riding=testDrive('blue',1,false,[{label:'载球上车',on:{type:'vehicle.mounted',target:id},inBasket:carrying}])
  try{
    drop.load()
    drop.w.run({type:'action',id:'ride.back'})
    drop.w.physics.object(item).applyImpulse(xyz([0,4,-2]),true)
    drop.w.advance(97)
    assert(drop.log.some(e=>e.type==='basket.left'))
    assert.equal(drop.w.actor.held,null)
    assert.equal(drop.w.state.challenge?.stage,0)
    riding.w.run({type:'action',id:'ride.back'})
    riding.aim()
    riding.w.advance(30);riding.w.run({type:'ride',id});riding.w.advance(255)
    assert.equal(riding.w.actor.riding,id)
    assert.equal(riding.w.state.challenge?.stage,0)
  }finally{drop.w.dispose();riding.w.dispose()}
})
test('activities / linking checks ownership, grippability and the actual size of the opening',()=>{
  const {pack,make,ball}=fixture('blue')
  const step={label:'检查',on:{type:'zone.entered'},inBasket:carrying,holding:item}
  Object.assign(pack,{actions:[{id:'ride.back',title:'帮忙',description:'带球',icon:'box',steps:[step]}]})
  assert.throws(make,/incompatible-load|held and loose/)
  step.holding='ground'
  assert.throws(make,/missing-capability|needs grip/)
  Reflect.deleteProperty(step,'holding')
  const def=make()
  assert(def.refs[id].includes('ride.back')&&def.refs[item].includes('ride.back'))
  if(ball.body?.shape==='ball')ball.body.radius=.51
  assert.throws(make,/incompatible-load|accepts this loose/)
})

test('author / discover both ends of a portable basket contract and verify the contents, including after restore',()=>{
  const {pack}=fixture('blue')
  const definition={schema:1,id:'delivery.portable',ports:{bike:'ride.basket',parcel:'cargo.ball'},
    content:{title:'旅程',actions:[{id:'delivery.portable.check',title:'取球',description:'带上原球',
      icon:'ride',steps:[{label:'把球带上车',on:{type:'vehicle.mounted',target:'$bike'},
        inBasket:{vehicle:'$bike',item:'$parcel'}}]}]}}
  const link={schema:1,map:'trial',addon:definition.id,requires:['trial'],bindings:{bike:id,parcel:item}}
  const sources=[{file:'content/packs/trial.json',data:pack},
    mountAddon(link,definition,'content/installs/trial.delivery.portable.json','content/addons/delivery.portable.json')]
  const def=compile(sources,'trial')
  const {w,load,log}=testDrive('blue')
  const fresh=new World(def)
  const checks=(equals:boolean,target=item)=>readAssertions([{kind:'inBasket',vehicle:id,item:target,equals}],12)
  try{
    const matches=(world:World,key:string)=>context(world,[sources[0]],{schema:1,fitsBasket:key})
    assert.deepEqual(matches(w,item).items.map(e=>e.id),[id])
    assert.deepEqual(matches(w,id).items.map(e=>e.id),[item])
    assert.ok(matches(w,id).items[0].capabilities.includes('cargo.ball'))
    assert.ok(matches(w,item).items[0].capabilities.includes('ride.basket'))
    assert.equal(matches(w,item).items[0].basket?.loaded,false)
    assert.equal(matches(w,item).items[0].basket?.state,'loose')
    assert.throws(()=>matches(w,'ground'),/not-basket-partner/)
    assert.throws(()=>verifyAssertions(w,log,0,checks(false,'ground')),/invalid-basket-pair/)
    assert.throws(()=>readAssertions([{kind:'inBasket',vehicle:id,item,equals:1}],1),/invalid-assertion/)
    const absent=verifyAssertions(w,log,0,checks(false))[0]
    assert('actual' in absent&&absent.actual===false)
    load()
    const saved=w.save()
    w.load(saved)
    assert.equal(matches(w,id).items[0].basket?.loaded,true)
    assert.equal(matches(w,id).items[0].basket?.state,'loaded')
    const host=w.cargo(id)
    assert(host?.kind==='basket')
    host.contents.length=0;host.rim[0]=0
    const cargo=w.cargo(item,id)
    assert(cargo?.kind==='item'&&cargo.loaded)
    assert(w.defs.get(id)!.ride!.basket!.rim[0]>.2)
    w.run({type:'grab',id:item})
    assert.equal(matches(w,item).items[0].basket?.state,'held')
    w.load(saved)
    const result=verifyAssertions(w,[],w.state.tick,checks(true))[0]
    assert('actual' in result&&result.actual===true)
    assert(result.sources.some(r=>r.id===item)&&result.sources.some(r=>r.id===id))
    assert.throws(()=>verifyAssertions(w,log,0,checks(false)),/assertion-state/)
    const ref=def.index['delivery.portable.check']
    assert.equal(ref.file,'content/addons/delivery.portable.json')
    assert.equal(ref.origin,'content/installs/trial.delivery.portable.json#/bindings')
    assert(def.refs[item].includes('delivery.portable.check'))
    assert.equal(context(fresh,sources,{schema:1,fitsBasket:item}).items[0].basket?.loaded,false)
  }finally{w.dispose();fresh.dispose()}
})
