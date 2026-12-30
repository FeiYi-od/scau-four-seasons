// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {EntryPlan} from '../src/content/entrance'
import {type ContactPage,surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {clamp,look,plane} from '../src/kernel/math'
import type {Vec} from '../src/content/schema'
import {fitYuquanWalls} from '../src/content/yuquanWalls'

const game=compile(loadSources('campus'),'campus'),campus=surfaceFor(game)!
const kind='relief-steps-205495144',source='src/campus/terrain743/decks.py#path_deck'
const host='campus.landmark.yuquan-bridge',page='50be594b8b6b083f'
const slate=[119,124,124,0]
function setup(){
  const installed=campus.layers?.relief?.entries?.spec
  const active=installed?.sites.some(site=>site.kind===kind)
  // The upstream source commit and its later packet both run this test.
  const plan:EntryPlan=active?structuredClone(installed!):{
    previous:'0'.repeat(64),sites:[{host,kind,source,anchor:[page,9,5006,679],count:48}],recipes:[source],
    coarse:[],trees:[],blocks:[{page,chunk:9,size:785,fragment:5006,before:793,extension:[],edits:[
      [370,slate,[11100,2285,7050,13400,1946,7150,13350,2262,8400],[2156,2158,2153],0],
      [372,slate,[13350,2262,8400,10950,2157,9550,11100,2285,7050],[2153,2172,2156],0],
      [379,slate,[13400,2191,7150,11100,2530,7050,13350,2508,8450],[2403,2401,2398],0],
      [383,slate,[13350,2508,8450,11100,2530,7050,10950,2402,9550],[2398,2401,2417],0],
      [384,slate,[10950,2402,9550,11100,2530,7050,11100,2285,7050],[2417,2401,2156],0],
      [385,slate,[10950,2402,9550,11100,2285,7050,10950,2157,9550],[2417,2156,2172],0],
      [388,slate,[13500,1335,5900,11100,2285,7050,11250,1375,4550],[2203,2156,2259],0],
      [390,slate,[13400,1946,7150,11100,2285,7050,13500,1335,5900],[2158,2156,2203],0],
      [397,slate,[11100,2530,7050,13400,2191,7150,13500,1580,5900],[2401,2403,2448],0],
      [399,slate,[13500,1580,5900,11250,1620,4550,11100,2530,7050],[2448,2504,2401],0],
      [400,slate,[11100,2530,7050,11250,1620,4550,11250,1375,4550],[2401,2504,2259],0],
      [401,slate,[11100,2530,7050,11250,1375,4550,11100,2285,7050],[2401,2259,2156],0],
      [373,slate,[15550,2223,9850,13250,2217,9700,13350,2262,8400],[2210,2191,2153],0],
      [374,slate,[13250,2217,9700,10950,2157,9550,13350,2262,8400],[2191,2172,2153],0],
      [381,slate,[10950,2402,9550,13250,2462,9700,13350,2508,8450],[2417,2436,2398],0],
      [382,slate,[13250,2462,9700,15550,2468,9850,13350,2508,8450],[2436,2455,2398],0],
      [458,slate,[10950,2157,9550,15550,2223,9850,15550,2468,9850],[2172,2210,2455],0],
      [459,slate,[10950,2157,9550,15550,2468,9850,10950,2402,9550],[2172,2455,2417],0],
      [668,slate,[12150,2718,-10550,14450,2690,-10400,14400,2744,-9150],[2676,2663,2672],0],
      [669,slate,[14450,2690,-10400,16750,2705,-10250,14400,2744,-9150],[2663,2650,2672],0],
      [676,slate,[16750,2950,-10250,14450,2935,-10400,14400,2989,-9150],[2895,2908,2917],0],
      [677,slate,[14450,2935,-10400,12150,2963,-10550,14400,2989,-9150],[2908,2921,2917],0],
      [684,slate,[12150,2963,-10550,16750,2950,-10250,16750,2705,-10250],[2921,2895,2650],0],
      [685,slate,[12150,2963,-10550,16750,2705,-10250,12150,2718,-10550],[2921,2650,2676],0]
    ]}]
  }
  const s={pages:campus.pages,cell:campus.cell.bind(campus),triangles:(row:ContactPage)=>campus.triangles(row,true)}
  const changes=new Map<ContactPage,Float32Array>()
  return {s,plan,changes,active}
}

test('Yuquan Road / only restore both ends and their west joint, retaining pre-entry contacts',()=>{
  const {s,plan,changes,active}=setup()
  fitYuquanWalls(s,undefined,changes)
  assert.equal(changes.size,0)
  fitYuquanWalls(s,plan,changes)
  assert.equal(changes.size,2)
  for(const [row,next] of changes){
    const old=campus.triangles(row,true)
    const south=row.key==='surface.wall-ground.-14.-7'
    const first=south?124:65
    const at=Array.from(next.keys()).filter(i=>next[i]!==old[i])
    const seam=south?[104*9+4,104*9+7,105*9+7,108*9+1,109*9+1,109*9+4]:[]
    assert.deepEqual(at,[...seam,...[1,4,7,10,13,16].map(i=>9*first+i)])
    assert.deepEqual(at.map(i=>Math.round(next[i]*100)),south?
      [-120,-169,-169,-120,-169,-120,-166,-109,-158,-166,-117,-109]:[-16,-21,-70,-65,-16,-70])
    for(const i of seam){
      assert.equal(Math.round(old[i-1]*100),-44580)
      assert.equal(Math.round(old[i+1]*100),-20190)
      assert.equal(Math.round((next[i]-old[i])*100),-26)
    }
    if(active)assert.deepEqual(campus.triangles(row),next)
  }
  assert.throws(()=>fitYuquanWalls(s,plan,changes),/wall/)
})

test('Yuquan Road / both banks are atomic, paired to original walls, sheets and owner',()=>{
  const {s,plan,changes}=setup()
  const stale={...s,triangles:(row:ContactPage)=>{
    const data=s.triangles(row).slice()
    if(row.key==='surface.wall-ground.-14.-8')data[65*9]+=.05
    return data
  }}
  assert.throws(()=>fitYuquanWalls(stale,plan,changes),/wall/)
  const edit=plan.blocks.find(b=>b.page===page&&b.chunk===9)!.edits.find(e=>e[0]===676)!
  edit[3][1]++
  assert.throws(()=>fitYuquanWalls(s,plan,changes),/seam/)
  edit[3][1]--
  plan.sites.find(site=>site.kind===kind)!.host='campus.landmark.other'
  assert.throws(()=>fitYuquanWalls(s,plan,changes),/source/)
  assert.equal(changes.size,0)
})

test('Yuquan Road / reject a stale west wall or open joint before installing either bank',()=>{
  const {s,plan,changes}=setup()
  const block=plan.blocks.find(b=>b.page===page&&b.chunk===9)!
  for(const [face,corner] of [[370,0],[383,1],[400,0]]){
    const edit=block.edits.find(e=>e[0]===face)!
    edit[3][corner]++
    assert.throws(()=>fitYuquanWalls(s,plan,changes),/west seam|plate/)
    edit[3][corner]--
  }
  const moved={...s,triangles:(row:ContactPage)=>{
    const data=s.triangles(row).slice()
    if(row.key==='surface.wall-ground.-14.-7')data[109*9+1]+=.01
    return data
  }}
  assert.throws(()=>fitYuquanWalls(moved,plan,changes),/wall/)
  assert.equal(changes.size,0)
})

test('Yuquan Road / walk to the west foot and back while the raised east deck stays solid',async()=>{
  if(!campus.layers?.relief?.entries?.sites.has(kind))return
  await ready()
  const w=new World(game,true)
  try{
    w.run({type:'cycle',pace:'paused'})
    w.run({type:'weather',mode:'clear',seconds:0})
    const ground=(x:number,z:number):Vec=>[x,campus.height(x,z)+.009,z]
    const west=ground(-446,-202),east=ground(-436.5,-199.5)
    w.physics.refresh(east)
    w.physics.ensure(east)
    assert.equal(w.physics.standBlocker(east,['player']),'surface.relief-steps-205495144.-14.-7')
    // Follow the outside of the rail, 29 cm capsule radius, starting at
    // the shore. Each direction uses normal movement after a single visit.
    const approach=ground(-446.33402,-196.502355)
    for(const [from,to] of [[approach,west],[west,approach]]){
      assert(w.physics.canStand(from))
      assert(!w.run({type:'visit',p:from,yaw:look(from,to)}).some(e=>e.type==='command.rejected'))
      w.advance(30)
      assert(plane(w.actor.p,from)<.01)
      for(let i=0;i<350&&plane(w.actor.p,to)>.035;i++){
        w.request({type:'look',yaw:look(w.actor.p,to),pitch:-.15},'agent')
        w.request({type:'move',forward:clamp(plane(w.actor.p,to)*1.7,.12,1),right:0},'agent')
        for(const e of w.step())assert(!['actor.recovered','actor.travelled','actor.blocked','command.rejected'].includes(e.type))
        assert(w.actor.grounded&&!w.actor.water)
      }
      w.run({type:'move',forward:0,right:0})
      w.advance(15)
      assert(plane(w.actor.p,to)<.06)
      assert(Math.abs(w.actor.p[1]-to[1])<.015)
    }
  }finally{w.dispose()}
})
