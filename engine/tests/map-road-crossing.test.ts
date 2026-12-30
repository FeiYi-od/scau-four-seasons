// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {groundProbe} from '../src/adapters/mapGroundSite'
import {compile} from '../src/content/compiler'
import {freshRoads} from '../src/content/compileAtlas'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {WaterField} from '../src/content/water'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {RoadPlanner} from '../src/systems/roadPlanner'
import {roadSupport} from '../scripts/inspection/sitefit/roadSupport'

const def=compile(loadSources('campus'),'campus')
const s=surfaceFor(def)!,g=s.roads!,p=new RoadPlanner(s,def.entities)
const old=freshRoads(def.atlas!)!
const dx=2.44,dz=-40.16,len=Math.hypot(dx,dz)
const pin=(x:number,z:number):Vec=>[x,p.surfaceAt(x,z),z]
const at=(along:number,across=0)=>pin(-441.51+(along*dx-dz*across)/len,-196.61+(along*dz+dx*across)/len)
const key='surface.relief-steps-205495144.'
const close=(a:number,b:number,mm=1)=>assert(Math.abs(a-b)<mm/1000,a+' != '+b)

test('Yuquan / the signed deck, route, survey, Agent and live contact agree without moving the floor below',async()=>{
  const water=new WaterField(def.entities,s)
  await ready()
  const w=new World(def,true)
  try{
    for(const offset of [-2.25,0,2.25])for(const u of [.35,1,2,3.75,7,10,15,19,20,21,22,25,30,33,36,38,39,40]){
      const q=at(u,offset),[x,y,z]=q
      const levels=s.levels(x,z),deck=levels.find(r=>r.id.startsWith(key))!
      assert.ok(deck)
      const check=roadSupport(s,x,z)
      assert.equal(check.id,deck.id)
      assert.equal(check.water,false)
      assert.equal(s.describe(q).bridge,'205495144.0')
      close(check.y,deck.y)
      close(s.roadHeight(x,z),deck.y)
      close(g.upper(x,z)!,deck.y)
      close(y,deck.y)
      w.physics.refresh(q)
      w.physics.ensure(q)
      close(w.physics.support(q,.12,.17,['player'])!.y,y)
      if(u===20){
        const low=s.height(x,z)
        assert(y-low>2)
        const probe=groundProbe(def,s,water,[x,z],y)
        close(probe.terrain!.rawY,low)
        assert.equal(probe.navigation?.bridge,'205495144.0')
        close(probe.navigation!.y,y)
        close(w.physics.support([x,low,z],.12,.17,['player'])!.y,low)
      }
    }
  }finally{w.dispose()}
  for(const r of [-9,-7,7,9]){
    const [x,,z]=at(20,r)
    assert.equal(g.upper(x,z),undefined)
    assert.equal(s.isWet(x,z),true)
    assert.equal(g.at(x,z),old.at(x,z))
  }
})

test('Yuquan / local and longer paths use the 7.2 m right of way in both directions',()=>{
  for(const [a,b] of [[at(-4),at(len+4)],[pin(-437.87,-179.12),pin(-432.3,-272.72)]]){
    for(const [start,end] of [[a,b],[b,a]])for(const opt of [{},{walkClearance:true},{riding:true},{riding:true,wide:true}]){
      const path=p.route(start,end,opt)
      assert.ok(path&&path.distance<Math.hypot(a[0]-b[0],a[2]-b[2])*1.07)
      let visits=0
      for(let i=1;i<path.points.length;i++){
        const [x,,z]=path.points[i-1],[m,,n]=path.points[i]
        const pieces=Math.ceil(Math.hypot(x-m,z-n)*4)
        for(let j=0;j<pieces;j++){
          const u=x+(m-x)*j/pieces,v=z+(n-z)*j/pieces
          if(v< -236||v> -197)continue
          visits++
          assert(Math.abs((u+441.51)*dz-(v+196.61)*dx)/len<2.5)
          assert(!s.isWet(u,v))
          assert(g.survey!(u,v)?.id.startsWith(key))
        }
      }
      assert(visits>150)
    }
  }
})

test('Yuquan / only validated cells reopen, and the coarse portals equal a fresh eight-metre reduction',()=>{
  const width=g.meta.cols,w=(width-1)/8,raw=(k:number)=>(g.cost[k]&63)||255
  let opened=0
  for(let z=-246;z<-188;z++)for(let x=-454;x<-428;x++){
    const k=g.cell(x,z)
    if(g.cost[k]===old.cost[k])continue
    assert(g.survey!(x,z)?.id.startsWith(key))
    assert.equal(old.cost[k]&128,0)
    assert(Math.abs((x+441.51)*dz-(z+196.61)*dx)/len<3.08)
    if(!(old.cost[k]&63)){
      assert.equal(old.cost[k],64)
      opened++
    }
    for(const u of [-.5,.5])for(const v of [-.5,.5]){
      assert(!s.isWet(x+u,z+v))
      close(g.upper(x,z)!,g.upper(x+u,z+v)!,101)
    }
  }
  assert(opened>=6)
  assert.equal(old.at(-439,-233)&63,0)
  assert(g.at(-439,-233)&63)
  let doors=0
  for(let z=-248;z<=-184;z+=8)for(let x=-456;x<=-424;x+=8){
    const k=g.cell(x,z),origin=(x-g.meta.x+(z-g.meta.z)*w)/8
    for(const j of [0,1]){
      const along=j?1:width,across=j?width:1
      let best=255
      for(let i=0;i<8;i++)best=Math.min(best,Math.max(raw(k+i*along),raw(k+i*along-across)))
      const idx=origin*2+j
      assert.equal(g.portals[idx],best)
      if(old.portals[idx]===255&&best<255)doors++
    }
  }
  assert(doors>0)
})
