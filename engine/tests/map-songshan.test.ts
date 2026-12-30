// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {exactArrival} from '../src/content/places'
import {surfaceFor} from '../src/content/surface'
import {diningTop} from '../src/content/songshan'
import {priorDistrict} from '../src/content/districtRevision'
import {simulationKey} from '../src/content/compatibility'
import {dist,look,plane} from '../src/kernel/math'
import {vehicleQ} from '../src/systems/riding'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {chairPath} from '../src/systems/chairStep'
import {deskLandings} from '../src/systems/transfer'
import type {Vec} from '../src/content/schema'

const campus=compile(loadSources('campus'),'campus'),s=surfaceFor(campus)!
const lobby='district.ss002.entry',hall='district.ss002.hall',plaza='district.ss001.entry'
function beforeSongshan(){
  const refits=loadSources('campus').find(p=>p.atlas)!.upgrades!.filter(r=>r.district?.entrance||r.district?.asset==='five')
  const parent=refits.reverse().reduce((d,g)=>priorDistrict(d,g.district!,g.from[0]).parent,campus)
  const other=(r:{id:string})=>parent.index[r.id]?.pack!=='campus.songshan'
  const key=simulationKey({...parent,entities:parent.entities.filter(other),paths:parent.paths.filter(other)})
  assert.equal(key,'58a678f7264b63d18aec40e70b174d6825996985b0323719264b583a4ba2d72a')
  return key
}
const own=campus.entities.filter(e=>campus.index[e.id].pack==='campus.songshan')
const chairs=own.filter(e=>/^ss002\.west\.table\.\d+\.[we][123]$/.test(e.id))
const site=(id:string)=>own.find(e=>e.id===id)!

test('Songshan / named entrances, both historic street stops and a fixed furniture pack',()=>{
  for(const [id,query] of [[lobby,'SS-002'],[lobby,'绿榕园'],[hall,'绿榕园二楼'],[plaza,'SS-001'],[plaza,'华宏']]){
    assert(exactArrival(query)(site(id)),query)
  }
  for(const id of ['campus.dining','campus.market']){
    assert(campus.entities.find(e=>e.id===id)?.anchor?.travel)
  }
  assert.equal(own.filter(e=>e.anchor?.travel).length,3)
  assert.equal(own.filter(e=>/^ss002\.west\.table\.\d+$/.test(e.id)).length,18)
  assert.equal(own.filter(e=>e.id.startsWith('ss002.west.counter.')).length,6)
  assert.equal(chairs.length,108)
  assert(chairs.every(e=>e.body?.mode==='fixed'))
  assert.equal(chairs.filter(e=>e.seat).length,69)
})

test('Songshan / east wing has one exposed surface per section and no grass under its plinth',()=>{
  // The angled edge runs from (-327.285,83.615) to (-293.335,82.67).
  // At x=-326 it is at 83.5792, already north of z=83.58.
  const seam=83.615-1.285*.945/33.95
  for(const [x,z,y] of [[-320,81,11.09],[-320,85,7.935],[-292,84,7.935],
    [-326,seam-.025,11.09],[-326,seam+.025,7.935],[-326,83.58,7.935]]){
    const hits=s.levels(x,z)
    const tops=hits.filter(t=>t.id.startsWith('surface.songshan-wing-floor.'))
    assert.equal(tops.length,1,JSON.stringify({x,z,hits}))
    assert(Math.abs(tops[0].y-y)<.002,JSON.stringify({x,z,y,hits}))
    assert(!hits.some(t=>t.id.startsWith('surface.ground.')))
  }
  const levels=s.levels(-365.61,121)
  assert(levels.some(h=>Math.abs(h.y-.211)<.01)&&levels.some(h=>Math.abs(h.y-diningTop)<.01))
  assert(!levels.some(h=>h.id.startsWith('surface.ground.')))
})

await ready()
test('Songshan / either landing is a deliberate action, with or without navigation',()=>{
  const w=new World(campus,true)
  try{
    const prompt=()=>w.floorTransfer
    w.run({type:'travel',id:lobby});w.advance(24)
    assert.equal(prompt()?.id,hall)
    w.run({type:'look',yaw:look(site(lobby).p,site(lobby).anchor!.target)+Math.PI,pitch:0});w.advance(2)
    assert(!prompt())
    const marker=w.run({type:'mark',id:hall}).find(e=>e.type==='navigation.marked')
    assert(marker)
    assert.equal(prompt()?.id,hall)
    assert(w.run({type:'travel',id:hall}).some(e=>e.type==='navigation.arrived'&&e.cause===marker.id))
    w.advance(25)
    assert(!prompt()&&!w.actor.destination&&w.actor.grounded)
    assert(Math.abs(w.actor.p[1]-diningTop)<.05)
    w.run({type:'look',yaw:look(site(hall).p,site(hall).anchor!.target)+Math.PI,pitch:0});w.advance(3)
    assert.equal(prompt()?.id,lobby)
    w.run({type:'travel',id:lobby});w.advance(20)
    assert.equal(prompt()?.id,hall)
    assert(plane(w.actor.p,site(lobby).p)<.08)
  }finally{w.dispose()}
})

test('Songshan / change destination upstairs and continue the marked journey via the lower door',()=>{
  const w=new World(campus,true)
  try{
    for(const [from,to] of [[lobby,plaza],[plaza,lobby],[plaza,hall],[lobby,'campus.market']]){
      const r=w.space.route({id:to},'walk',site(from).p)
      assert(r.reachable&&!r.approach,from+' to '+to)
      assert.equal(r.transfer?.destination,to===hall?hall:undefined)
      assert(r.via.includes('walk.'+lobby))
    }
    for(const target of [plaza,'navigation.pin',lobby]){
      w.run({type:'travel',id:hall});w.advance(20)
      const pin:Vec=[-334.44,-.943,99.54]
      const marker=w.run(target==='navigation.pin'?{type:'pin',p:pin}:{type:'mark',id:target})
        .find(e=>e.type==='navigation.marked')!
      w.advance(5)
      assert(marker&&w.floorTransfer?.id===lobby)
      const plan=w.space.route({id:target})
      assert(plan.reachable&&plan.transfer?.destination===lobby)
      assert(!w.space.progress(plan).arrived&&!w.space.arrived(target))
      const events=w.run({type:'travel',id:lobby})
      assert.equal(events.some(e=>e.type==='navigation.arrived'&&e.cause===marker.id),target===lobby)
      w.advance(8)
      assert.equal(w.actor.destination,target===lobby?null:target)
      if(target!==lobby){
        const last=w.space.route({id:target})
        assert(!w.floorTransfer&&last.reachable&&!last.transfer&&!last.approach)
        if(target==='navigation.pin')assert.deepEqual(w.state.pin,pin)
        else assert(w.space.arrived(target,site(plaza).p))
      }
    }
    w.run({type:'travel',id:hall});w.advance(20)
    w.run({type:'mark',id:plaza})
    w.run({type:'travel',id:'campus.dining'});w.advance(10)
    assert.equal(w.actor.destination,null)
  }finally{w.dispose()}
})

test('Songshan / every advertised seat has a real approach, including both ends of the room',()=>{
  const w=new World(campus,true)
  try{
    w.run({type:'travel',id:hall});w.advance(12)
    let checked=0,sat=0
    for(const id of w.seats.byKey.keys()){
      if(!id.startsWith('ss002.'))continue
      const seat=w.seats.resolve(id)!
      const {host,p:dock,yaw}=seat
      const via=[...deskLandings(w.physics,host,dock,yaw,1)].find(o=>!chairPath(w.physics,{host,dock,yaw,via:o.via}))
      assert(via,id)
      checked++
      if(!/\.(01|09|17|18)\.[we]1\.sit$/.test(id))continue
      w.run({type:'debug.pose',p:via.via,yaw:look(via.via,dock)},'debug');w.advance(6)
      const phase=()=>w.actor.transition
      w.run({type:'sit',id});assert(phase(),id)
      w.advance(phase()!.duration+8)
      assert(w.actor.seated,id)
      w.run({type:'stand'});assert(phase(),id)
      w.advance(phase()!.duration+8)
      assert(!w.actor.seated&&!phase()&&w.actor.grounded&&Math.abs(w.actor.p[1]-diningTop)<.06,id)
      const out=w.space.route({id:plaza})
      assert(out.reachable&&out.transfer?.destination===lobby,id)
      sat++
    }
    assert.equal(checked,69)
    assert(sat>=6)
  }finally{w.dispose()}
})

test('Songshan / refit only unclaimed market bikes on a pre-apron save',()=>{
  const w=new World(campus,true)
  try{
    const ids=['001','002','097','098','099','100','101'].map(n=>'fleet.stock.'+n)
    const borrowed=ids[2]
    assert(!w.run({type:'summon',id:borrowed}).some(e=>e.type==='command.rejected'))
    w.advance(45)
    const keep=w.physics.pose(borrowed)
    for(const id of ids)if(id!==borrowed){
      const e=w.defs.get(id)!,v=w.state.vehicles[id]
      v.pitch=e.ride!.parkPitch!
      v.roll=0
      w.physics.warp(id,e.p,vehicleQ(v.yaw,v.pitch))
    }
    const save=w.save()
    save.version='1'.repeat(64)
    save.compatibility=beforeSongshan()
    assert.equal(w.resume(save),'upgrade')
    for(const id of ids){
      const bay=w.physics.fleet.fittedBay(id)!
      if(id===borrowed){
        assert(dist(keep.p,bay.p)>1)
        assert(dist(w.position(id),keep.p)<.001)
        assert.deepEqual(w.state.vehicles[id],save.state.vehicles[id])
      }else{
        assert(dist(w.position(id),bay.p)<.001,id)
        assert.equal(w.state.vehicles[id].pitch,bay.pitch)
      }
    }
  }finally{w.dispose()}
})

test('Songshan / restore displaced pedestrians without accepting a buried terrain hit',()=>{
  const w=new World(campus,true)
  try{
    const before=beforeSongshan()
    const cases:[number,number,string][]=[[-320,83.9,plaza],[-365.64,121,lobby],[-372.3,101.18,lobby]]
    for(const [x,z,gate] of cases){
      w.run({type:'travel',id:gate});w.advance(15)
      const save=w.save()
      save.version='1'.repeat(64)
      save.compatibility=before
      const old:Vec=[x,s.height(x,z)+.015,z]
      save.state.actor.p=old
      assert.equal(w.resume(save),'upgrade')
      w.advance(20)
      assert(w.actor.grounded&&plane(w.actor.p,site(gate).p)<.08,gate)
      assert(!w.physics.standBlocker(w.actor.p,['player']))
    }
  }finally{w.dispose()}
})
