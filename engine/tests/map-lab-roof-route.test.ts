// SPDX-License-Identifier: MIT
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {stairs} from '../src/kernel/stairs'
import {clamp,dist,look,plane} from '../src/kernel/math'
import type {Entity,Vec} from '../src/content/schema'

const file='scripts/inspection/eastlab/roof/flight.fixture.json'
const data:{entities:Entity[];status:string;route:Vec[]}=JSON.parse(readFileSync(file,'utf8'))
const {route,entities}=data
const start=route[1]
const model=compile([{file,data:{schema:1,map:'flight',id:'flight',title:'南翼通顶路线验证',
  spawn:'flight.start',entities:[...entities,{id:'flight.start',name:'五楼梯厅',p:start,anchor:{target:route[2]}}]}}],'flight')
await ready()

test('East Lab roof / actual risers, not a continuous walking proxy',()=>{
  const added=entities.filter(e=>e.tags?.includes('game.roof'))
  assert.equal(data.status,'game-addition')
  assert.equal(stairs(added).length,0)
  const treads=added.filter(e=>/^east\.access\.run[01]\.t\d+$/.test(e.id))
  assert.equal(treads.length,24)
  let top=21.59
  for(const e of treads){
    const b=e.body
    assert.ok(b&&b.mode==='fixed'&&b.shape==='box')
    assert.ok(Math.abs(e.p[1]+b.size[1]/2-top-3.866/24)<.00002)
    top=e.p[1]+b.size[1]/2
  }
  assert.ok(Math.abs(top-25.456)<.00002)
})

test('East Lab roof / climb fifth-floor turn, reach the open roof and descend with ordinary controls',()=>{
  const w=new World(model)
  const contacts=new Set<string>()
  try{
    w.advance(30)
    const follow=(points:Vec[])=>{
      for(const target of points){
        const a=w.actor
        for(let j=0;plane(a.p,target)>.093||Math.abs(a.p[1]-target[1])>.248;j++){
          assert.ok(j<180,JSON.stringify({p:a.p,target}))
          w.request({type:'look',yaw:look(a.p,target),pitch:-.105},'agent')
          w.request({type:'move',forward:clamp(1.6*plane(a.p,target),.18,1),right:0},'agent')
          for(let i=0;i<4;i++){
            const before=a.p.slice() as Vec
            const events=w.step()
            assert.ok(!events.some(e=>e.type==='actor.recovered'||e.type==='command.rejected'))
            assert.ok(a.grounded&&dist(a.p,before)<.15)
          }
        }
        const support=w.physics.support(a.p,.25,.32)?.id
        if(support)contacts.add(support)
      }
      w.request({type:'move',forward:0,right:0},'agent');w.advance(24)
    }
    follow(route.slice(2))
    assert.ok(Math.abs(w.actor.p[1]-25.456)<.05)
    assert.ok(w.physics.support(w.actor.p)?.id.startsWith('east.access.deck.'))
    follow(route.slice(1,-1).reverse())
    assert.ok(dist(w.actor.p,start)<.2)
    assert.equal([...contacts].filter(id=>/^east\.access\.run[01]\.t\d+$/.test(id)).length,24)
    assert.ok(contacts.has('east.access.sill')&&contacts.has('east.access.turn'))
  }finally{w.dispose()}
})
