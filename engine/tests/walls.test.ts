// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {barriers,inside,local,role,SceneMatch,type Result,type Site} from '../scripts/inspection/walls/audit'
import {prove} from '../scripts/inspection/walls/reproduce'
import type {Tap} from '../scripts/qa/support-tracks'

function example():Result{
  const visual=[
    [0,0,.08,1.6,0,.08,1.6,3,.08],[0,0,.08,1.6,3,.08,0,3,.08],
    [0,0,-.08,1.6,3,-.08,1.6,0,-.08],[0,0,-.08,0,3,-.08,1.6,3,-.08]
  ].map((vertices,i)=>({vertices,error:0,source:'scene/'+i}))
  return {id:'probe',site:'sample',stats:{},stage:'candidate',visual,
    panel:{obj:1,mesh:0,node:'楼梯墙',family:'2F',a:[0,0],b:[1.6,0],thickness:.16,
      top:3,bottom:0,color:'aa6644',faces:visual.map((f,i)=>[i,0,i,...f.vertices])},
    clear:[{station:.8,side:1,y:0,floor:1,name:'2F',from:[.8,0,.7],to:[.8,0,-.7],support:'slab'}]}
}
const trace=():Tap[]=>Array.from({length:31},(_,tick)=>({tick,p:[.8,0,.61-.04*tick],part:'feet'}))

test('Only unique, ordered visual triangle matches survive quantisation',()=>{
  const {panel,visual}=example()
  const match=new SceneMatch([panel])
  const add=(i:number,delta=0)=>{
    const {vertices:[a,b,c,d,e,f,g,h,k],source}=visual[i]
    match.project(a+delta,b,c,d,e,f,g,h,k,()=>source)
  }
  add(0,-.004)
  add(1)
  add(2)
  add(3,.006)
  assert.equal(match.unique(panel).length,3)
  add(3)
  assert.equal(match.unique(panel).length,4)
  add(1)
  assert.equal(match.unique(panel).length,3)
})

test('Doors, glass, signs and trim cannot redirect a wall proof',()=>{
  const {panel}=example()
  assert(role(panel))
  for(const node of ['楼梯玻璃','楼梯门','室内门扇','立面百叶','梯间窗','TXT_立面','墙柜','活动隔墙','外墙 glass'])
    assert(!role({...panel,node}),node)
  assert(!role({...panel,thickness:.01}))
  assert(!role({...panel,top:2.1}))
})

test('Local frames preserve ENU orientation, floor holes and layer-specific barriers',()=>{
  const site:Site={id:'x',panels:[],counts:{},files:{},nav:{
    placement:{angle:Math.PI/2,scale:2,translation:[10,20,5]},floors:[],
    walls:[['low',0,0,2,0,0,1,.1],['high',0,0,2,0,2,3,.1]]}}
  const [a,b]=local([6,-22],site.nav.placement)
  assert(Math.abs(a-1)<1e-10&&Math.abs(b-2)<1e-10)
  assert(inside([a,b],[[0,0],[3,0],[3,3],[0,3]]))
  assert(!inside([a,b],[[0,0],[.4,0],[.4,2],[0,2]]))
  assert.deepEqual(barriers([a,b],1.5,site),[])
  assert.equal(barriers([1,.1],.8,site)[0].name,'low')
  assert(barriers([1,.1],2.2,site)[0].gap<0)
  assert(barriers([1,.5],2.2,site)[0].gap>0)
})

test('Proof needs entry and exit through the paired faces and full capsule clearance',()=>{
  const row=example(),t=trace()
  const p=prove(row,t)!
  assert.equal(p.entry.tick,14)
  assert.equal(p.exit.tick,18)
  assert(p.before.p[2]>.36&&p.beyond.p[2]<-.36)
  assert(!prove({...row,stage:'blocked'},t))
  assert(!prove({...row,visual:row.visual.slice(0,3)},t))
  assert(!prove(row,t.slice(0,22))) // torso passed, capsule still intersects
  assert(!prove(row,t.slice(11)))
  const wrongFloor=example()
  wrongFloor.clear[0].y=3
  assert(!prove(wrongFloor,t))
  const wrongSide=example()
  wrongSide.clear[0].side=-1
  assert(!prove(wrongSide,t))
})

test('Proof rejects skipped ticks, jumps through a panel, corner grazes and out-and-back paths',()=>{
  const row=example()
  const edge=trace()
  for(const q of edge)q.p[0]=.3
  assert(!prove(row,edge))
  const wet=trace()
  wet[12].wet=true
  assert(!prove(row,wet))
  const leap=trace()
  for(const q of leap)q.air=true
  assert(!prove(row,leap))
  const skip=trace()
  skip.splice(14,1)
  assert(!prove(row,skip))
  const jump=trace()
  jump.splice(10,10)
  jump.forEach((q,i)=>q.tick=i)
  assert(!prove(row,jump))
  const retreat=trace()
  for(let i=18;i<retreat.length;i++)retreat[i].p=[...retreat[34-i].p]
  assert(!prove(row,retreat))
})
