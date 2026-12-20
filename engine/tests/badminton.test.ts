// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import type {Vec} from '../src/content/schema'
import {returnToServe,badmintonStart,createBadminton,stepBadminton,swingBadminton,validBadminton,
  type BadmintonFact,type BadmintonShot} from '../src/systems/badminton'
import {advance,fly,launch,predict,type Shuttle} from '../src/systems/badmintonFlight'

const center:Vec=[19.42,2.71,-16.3]
const setup=()=>({b:createBadminton(center,0),a:{...badmintonStart(center),v:[0,0,0] as Vec}})

test('shuttle loses horizontal speed under drag, crosses the net and falls at the predicted point',()=>{
  const {b}=setup(),p=b.shuttle.p
  const q:Shuttle={p:[...p],v:launch(p,[center[0]+5,center[1],center[2]-1],center,'clear',true)}
  const launchSpeed=Math.hypot(...q.v)
  const outcome=predict(q,center)
  assert(!outcome.hitsNet)
  assert(outcome.at>90&&outcome.at<outcome.ticks)
  assert(Math.abs(outcome.landing[0]-center[0]-5)<.08)
  let crossed=false
  for(let n=1;n<=outcome.ticks;n++){
    const hit=advance(q,center,crossed)
    if(hit==='crossed')crossed=true
    if(n===outcome.ticks)assert.equal(hit,'landed')
  }
  assert(crossed)
  assert.deepEqual(q.p,outcome.landing)
  assert(Math.hypot(...q.v)<launchSpeed*.4)
  for(let i=0;i<400;i++)fly(q)
  assert(q.v[1]<-7&&q.v[1]>-7.6)
})

test('net and out use the actual swept flight even if the landing marker disagrees',()=>{
  for(const net of [false,true]){
    const {b,a}=setup()
    const [x,y,z]=center
    b.phase='flight';b.last='player';b.rally=b.best=1;b.shot='clear'
    b.landing=[x+4,y,z];b.landingAt=60
    b.shuttle=net?{p:[x-.1,y+1.44,z],v:[32,0,0]}:{p:[x+6.8,y+.023,z],v:[1,-3,0]}
    b.crossed=!net
    const events=stepBadminton(b,a,1)
    assert.equal(events[0].type,net?'badminton.net':'badminton.landed')
    assert.equal(events[1].reason,net?'下网':'出界')
    assert.deepEqual(b.score,[0,1])
    for(let i=2;i<117;i++)stepBadminton(b,a,i)
    assert(Math.abs(b.shuttle.p[1]-y-.013)<1e-5)
    assert.deepEqual(b.score,[0,1])
  }
})

function match(play:BadmintonShot){
  const {b,a}=setup(),events:BadmintonFact[]=[]
  for(let tick=0;tick<5500&&b.phase!=='finished';tick++){
    a.v=[0,0,0]
    returnToServe(b,a.p,tick,a.v)
    for(const i of [0,2])a.p[i]+=a.v[i]/90
    if(b.ready)swingBadminton(b,a,tick,b.phase==='serve'?'clear':play,1)
    events.push(...stepBadminton(b,a,tick))
    assert(validBadminton(b))
  }
  return {b,events}
}
test('cross smashes win a close match; the opponent varies lanes and punishes static clears',()=>{
  const attack=match('smash'),defend=match('clear')
  assert.equal(attack.b.winner,'player')
  assert(attack.b.score[1]>0)
  assert(attack.b.best>=3)
  assert.equal(attack.events.filter(e=>e.type==='badminton.finished').length,1)
  assert.equal(defend.b.winner,'opponent')
  assert(defend.events.some(e=>e.side==='opponent'&&e.shot==='drop'))
})

test('a legal early command buffers one stroke, a remote swing misses; JSON continuation is deterministic',()=>{
  const {b,a}=setup()
  assert(swingBadminton(b,a,0,'clear'))
  assert(!swingBadminton(b,a,1,'smash'))
  for(let i=1;i<200;i++)stepBadminton(b,a,i)
  assert.equal(b.last,'opponent')
  assert(swingBadminton(b,a,200,'drop'))
  const copy=JSON.parse(JSON.stringify(b))
  assert(validBadminton(copy))
  const facts:BadmintonFact[]=[]
  for(let i=200;i<400;i++){
    const step=stepBadminton(b,a,i)
    assert.deepEqual(step,stepBadminton(copy,a,i));facts.push(...step)
  }
  assert(facts.some(e=>e.type==='badminton.missed'))
  assert.deepEqual(JSON.parse(JSON.stringify(b)),JSON.parse(JSON.stringify(copy)))
  for(const patch of [{shuttle:{p:[0,0],v:[1,2,3]}},{player:null},{best:-1},{phase:'land'},{landing:[NaN,1,2]}])
    assert(!validBadminton({...b,...patch}))
})
