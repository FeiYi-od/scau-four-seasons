// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {advance,heightBlocker,notices,project,projectHeight} from '../src/systems/community/motion'
import {stature} from '../src/systems/community/stature'
import {returnBallPoint} from '../src/systems/returnBallPath'

await ready()
const id='room.runner'
function hall(height?:number){
  const def=compile([{file:'room',data:{schema:1,id:'room',map:'room',title:'矮廊',spawn:'room.start',entities:[
    {id:'room.start',name:'入口',p:[5,.012,3],anchor:{target:[0,1,0]}},
    {id:'room.slab',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[14,.2,28]}},
    {id:'room.beam',name:'横梁',p:[0,1.77,0],body:{mode:'fixed',shape:'box',size:[1,.3,3]}},
    {id:'room.screen',name:'矮墙',p:[-3,.73,0],body:{mode:'fixed',shape:'box',size:[1,1.46,.1]}},
    {id,name:'同学',p:[-3,.014,2],resident:{outfit:'court',lines:['你好。'],voice:null}}
  ]}}],'room')
  const e=def.entities.find(e=>e.id===id)!
  if(height!==undefined)Object.assign(e.resident!,{appearance:{height}})
  const w=new World(def),p=w.physics
  const step=()=>p.step(()=>{})
  const check=(top:number)=>{
    const c=p.object(id).collider(0),ground=p.p(id)[1],y=c.translation().y-ground
    assert(Math.abs(c.radius()-.238)<1e-6)
    assert(Math.abs(y-c.halfHeight()-c.radius()-.014)<1e-6)
    assert(Math.abs(y+c.halfHeight()+c.radius()-top)<1e-6)
  }
  const edit=(height?:number)=>{
    const m=w.state.social!.people[id]
    if(height===undefined)Reflect.deleteProperty(m,'appearance')
    else Object.assign(m,{appearance:{height}})
    projectHeight(w,id,m)
  }
  const hit=(y:number)=>{
    const [x,floor,z]=p.p(id)
    return p.cast([x-.8,floor+y,z],[x+.8,floor+y,z],.005)?.id===id
  }
  return {w,p,check,step,edit,hit}
}

test('residents / legacy body and save remain foot anchored after a temporary height edit',t=>{
  const {w,p,check,edit,step}=hall()
  t.after(()=>w.dispose())
  step()
  assert.equal(stature(w,id),undefined)
  check(1.704)
  assert(Math.abs(p.object(id).collider(0).halfHeight()-.607)<1e-6)
  const save=JSON.parse(JSON.stringify(w.save()))
  edit(205);check(2.05)
  w.load(save)
  check(1.704)
  const m=w.state.social!.people[id]
  m.crouch=1;projectHeight(w,id,m);step()
  check(1.354)
})

test('residents / live override, crouch, lace and incoming restore use the same measured capsule and aim queries',t=>{
  const {w,p,check,edit,hit,step}=hall(145)
  t.after(()=>w.dispose())
  const m=w.state.social!.people[id]
  const sees=()=>notices(w,id,m,'mark',[-3,.014,-2],1.44)
  step();check(1.45)
  assert(!hit(1.82)&&!sees())
  edit(205)
  // A second command can inspect a new hit volume before a physics tick.
  check(2.05)
  assert(hit(1.82)&&sees())
  const incoming=structuredClone(w.state.social!)
  for(const cm of [145,175,205]){
    edit(cm)
    const scale=cm/176
    for(const depth of [0,.4,1]){
      m.crouch=depth
      projectHeight(w,id,m);step();check(cm/100-.35*scale*depth)
    }
    assert(!sees())
    delete m.crouch
    m.lace={at:0,cause:1,story:'walk'}
    projectHeight(w,id,m,100);step();check(cm/100-.859*scale)
    delete m.lace
    projectHeight(w,id,m);step()
    assert.deepEqual(returnBallPoint(.26,scale),[0,.122,-.46])
    assert(Math.abs(returnBallPoint(.82,scale)[1]-1.32*scale)<1e-6)
  }
  Object.assign(m,{appearance:{}})
  projectHeight(w,id,m);check(1.45)
  assert(!hit(1.82))
  // World.load installs the incoming social subtree after projecting it.
  w.society.restore(incoming)
  check(2.05)
  assert(hit(1.82))
  w.society.restore(w.state.social!)
  check(1.45)
  assert(!hit(1.82))
  assert.deepEqual(p.p(id).map(n=>Math.round(n*1000)),[-3000,14,2000])
})

test('residents / a low beam permits the short walker and blocks a tall stride or in-place growth',t=>{
  const {w,p,step,edit}=hall(205)
  t.after(()=>w.dispose())
  const m=w.state.social!.people[id]
  m.p=[0,.014,2.3];p.warp(id,m.p);step()
  function walk(){
    for(let i=0;i<110;i++){
      advance(w,id,m,[0,.014,-4],1.2)
      project(w,id,m);step()
    }
  }
  walk()
  assert(m.p[2]>1.73)
  edit(145)
  walk()
  assert(m.p[2]<.6)
  assert.equal(heightBlocker(w,id,145),null)
  assert.equal(heightBlocker(w,id,205),'room.beam')
  assert.equal(heightBlocker(w,id),'room.beam')
  assert.equal(stature(w,id),1.45)
})
