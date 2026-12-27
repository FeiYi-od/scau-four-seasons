// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {bridgeKind,bridgeSite,railDigest,railKind,validateNingyinRail} from '../src/content/ningyinRail'
import type {Vec} from '../src/content/schema'
import {surfaceFor,unpack} from '../src/content/surface'
import {clamp,dist,vadd} from '../src/kernel/math'
import {Physics,ready} from '../src/kernel/physics'
import {HZ,rest,type Vehicle} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {advanceChassis,parkingPose} from '../src/systems/chassis'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const X=-576.812,Z=-335.4524,A=15.29,lanes=[-.951,0,.951]
const step='surface.'+bridgeKind+'.',rail='surface.'+railKind+'.'
const top=(x:number,z:number):Vec=>[x,Math.max(...s.levels(x,z).map(q=>q.y)),z]

test('Ningyin signed pages keep the rail separate from both stone supports',()=>{
  const layer=s.layers!.relief!,site=layer.entries!.sites.get(bridgeKind)!
  assert(bridgeSite(site))
  assert(!bridgeSite({...site,fillCM:600}))
  assert(!bridgeSite({...site,anchor:[site.anchor[0],24,922,1190]}))
  const {header:h,data}=unpack<Parameters<typeof validateNingyinRail>[0]>(gunzipSync(readSpatialAsset(layer.file)))
  assert.equal(validateNingyinRail(h,data).length,h.pages.length-2)
  assert.throws(()=>validateNingyinRail({...h,supports:[...h.supports,railKind]},data),/Unbound/)
  assert.throws(()=>validateNingyinRail({...h,pages:h.pages.filter(r=>r[2]!==railKind)},data),/Incomplete/)
  let at=0
  for(const row of h.pages){
    const end=at+18*row[3]
    if(row[2]===railKind){
      assert.equal(createHash('sha256').update(data.subarray(at,end)).digest('hex'),railDigest(row))
      const changed=new Uint8Array(data)
      changed[end-1]^=1
      assert.throws(()=>validateNingyinRail(h,changed),/Stale/)
    }
    at=end
  }
})

test('both sides of the arch match 136 visible stones and 68 wheeling-strip stations',()=>{
  const skin=skins([-596,-340,-557,-330],-3.5,3.5)
  for(const side of [-1,1]){
    const cut=(i:number)=>X+side*A*Math.acos(i/17-1)/Math.PI
    for(let i=0;i<34;i++)for(const d of lanes){
      const x=(cut(i)+cut(i+1))/2,z=Z+d
      const y=skin(x,z,c=>c===0xcfbfac00||c===0xc6c7bf00||c===0xd8ceba00)
      const hit=s.levels(x,z).find(q=>q.id.startsWith(step))
      assert(hit&&Math.abs(hit.y-y)<.014,'stone '+[x,d,y,hit?.y])
      assert(s.height(x,z)<=hit.y&&skin(x,z,()=>true)<hit.y+.014,'buried stone '+[x,d])
    }
  }
  for(const z of [Z-2,Z+2]){
    assert(!s.levels(X,z).some(q=>q.id.startsWith(step)||q.id.startsWith(rail)))
  }
})

test('continuous bank-to-bank walks, real rail returns and exact on-bridge saves',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const d of lanes){
      const z=Z+d
      const path=traverse(w,top(-596.94,z),top(-551.13,z),true)
      const reason=[d,path.error,...path.end.p].join(' ')
      assert.equal(path.stage,'complete',reason)
      assert.deepEqual(path.blockedBy,[],reason)
      assert.equal(path.air,0,reason)
      assert(path.peak<.055&&path.rise<.04,reason)
      const deck=path.frames!.filter(({p:[x]})=>x>-593.9&&x<-560.1)
      assert(deck.length>2000&&deck.every(f=>f.support?.startsWith(step)&&Math.abs(f.p[2]-z)<.03),reason)
    }
    // Both joins to the old wall and the exact X=-576 tile seam.
    for(const side of [-1,1]){
      for(let i=-151;i<=151;i++){
        const x=X+i/10,a=top(x,Z),b:Vec=[x,a[1],Z+side*2.6]
        const wall=w.physics.traceWalk(a,b,['player'])
        assert(wall,'missing rail '+[x,side])
      }
      const a=top(X,Z)
      const across=traverse(w,a,[X,a[1],Z+side*3])
      assert.equal(across.error,'blocked')
      assert(across.blockedBy.some(q=>q.id.startsWith(side<0?rail:'surface.wall-fine.')))
      assert(across.end.grounded&&(across.end.p[2]-Z)*side>1.23&&(across.end.p[2]-Z)*side<1.38)
      const water=w.physics.water.at(X,Z+side*5)
      assert(water&&water.body.id==='campus.water.m481.m287'&&Math.abs(water.level+3.8298)<.001)
      const below=w.physics.support([X,water.level,Z+side*5],.2,1.25,['player'])
      assert(below?.id.startsWith('surface.ground.')&&below.y<water.level)
    }
    for(const d of lanes){
      const p=top(X,Z+d)
      p[1]+=.15
      w.request({type:'debug.pose',p,yaw:0,pitch:0},'debug')
      w.request({type:'move',forward:0,right:0})
      for(let i=0;i<72;i++)w.step()
      const save=w.save()
      assert.equal(w.resume(save),'exact')
      for(let i=0;i<36;i++)w.step()
      assert(w.actor.grounded&&dist(w.actor.p,save.state.actor.p)<.01&&Math.abs(w.actor.p[1]-2.302)<.01)
    }
  }finally{w.dispose()}
})

test('the original wheeling strip carries a two-wheeler in both directions',async()=>{
  await ready()
  const e=def.entities.find(q=>q.id==='fleet.blue')!
  for(const dir of [-1,1]){
    const a=dir===1?-595.65:-556,end=dir===1?-556:-595.65,yaw=-dir*Math.PI/2
    const start:Vec=[a,s.height(a,Z),Z]
    const p=new Physics(def,vadd(start,[6,0,6]))
    try{
      p.ensure(start)
      const pose=parkingPose(p,e,start,yaw)
      assert(pose)
      const v:Vehicle={yaw,speed:0,support:0,roll:pose.roll,pitch:pose.pitch,steer:0,steerRate:0,
        side:1,lastBell:-HZ,odometer:0,wheelTravel:0,frontTravel:0}
      let foot=pose.p
      for(let i=0;i<28*HZ&&(end-foot[0])*dir>.16;i++){
        p.ensure(foot)
        const move={...rest(),forward:clamp((3-v.speed)*.97),brake:v.speed>4}
        const q=advanceChassis(p,e,v,foot,move,0,true,()=>undefined)
        p.world.step()
        assert(!q.blocked,q.blocked?.id+' at '+foot)
        assert(Math.abs(q.foot[1]-foot[1])<.035&&Math.abs(q.foot[2]-Z)<.02,'impact at '+foot)
        // The original draped western saddle can briefly unload both hubs.
        if(Math.abs(foot[0]-X)<10)assert.notEqual(v.axles?.air,3,'lost arch '+foot)
        foot=q.foot
      }
      assert(Math.abs(end-foot[0])<.17,'stalled at '+foot)
    }finally{p.dispose()}
  }
})
