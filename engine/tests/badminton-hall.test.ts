// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {checkCommand} from '../src/kernel/protocol'
import {singlesTalk} from '../src/systems/singlesTalk'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {homeCourt} from '../src/systems/badmintonVenue'
import {createBadminton,stepBadminton,swingBadminton,serviceSide,validBadminton} from '../src/systems/badminton'

test('seven training courts use real floors, a single destination and the original return point',async()=>{
  await ready()
  const def=compile(loadSources('campus'),'campus')
  const w=new World(def)
  try{
    const courts=w.courts.filter(e=>e.tags?.includes('sport.singles'))
    assert.equal(courts.length,7)
    assert.equal(courts.filter(e=>e.anchor?.travel).length,1)
    assert.equal(homeCourt(courts,w.actor.p)?.id,'sport.bird.4')
    const start=[...w.actor.p]
    w.run({type:'travel',id:'sport.bird.4'})
    w.advance(15)
    assert.equal(homeCourt(courts,w.actor.p,true)?.id,'sport.bird.4')
    const seat=w.singlesSeat!
    assert.equal(seat.slot,'sport.bird.bench.11.seat0')
    assert(!w.seatChoice(seat.slot))
    assert.equal(w.courtPartner?.id,'sport.bird.4')
    const invited=w.run({type:'badminton',op:'invite'})
    assert(invited.some(e=>e.type==='badminton.invited'))
    assert(!invited.some(e=>e.type==='badminton.started'))
    w.advance(124)
    const waiting=w.state.badminton!
    assert.equal(waiting.phase,'invite')
    assert.equal(waiting.rally,0)
    assert.equal(singlesTalk(waiting,w.defs.get(waiting.venue))?.name,'阿澄')
    assert.deepEqual(waiting.opponent.p,seat.p)
    const pending=JSON.parse(JSON.stringify(w.save()))
    const playing=w.run({type:'badminton',op:'start',level:'challenge'})
    assert(playing.some(e=>e.type==='badminton.started'&&e.data?.level==='challenge'))
    assert(!playing.some(e=>e.type==='actor.travelled'))
    assert.equal(w.state.badminton?.phase,'entering')
    assert.deepEqual(w.state.badminton?.opponent.p,seat.p)
    w.advance(500)
    assert.equal(w.state.badminton?.phase,'serve')
    assert(Math.abs(w.actor.p[0]-waiting.center[0]+4.35)<.05)
    w.resume(pending)
    w.run({type:'cancel'})
    assert.equal(Boolean(w.state.badminton),false)
    for(const c of courts){
      const [x,y,z]=c.court!.center
      assert(!homeCourt(courts,[x,y-5,z],true))
      assert(!w.physics.canStand([x,y,z]),'net collision')
      for(const side of [-1,1])for(let d=1;d<=7;d++)for(let k=-2;k<=2;k++)
        assert(w.physics.canStand([x+side*d,y+.025,z+k]),c.id+' blocked '+[side*d,k])
      w.run({type:'badminton',op:'start',id:c.id})
      w.advance(18)
      assert(w.actor.grounded&&Math.abs(w.actor.p[1]-y)<.06)
      assert(w.state.weather.covered)
      assert.equal(w.state.badminton?.venue,c.id)
      assert.equal(homeCourt(courts,w.actor.p,true),c)
      w.run({type:'swing',shot:'clear'})
      w.advance(19)
      assert.equal(w.state.badminton?.rally,1)
      assert.deepEqual(w.actor.returnPoint?.p,start)
      w.run({type:'cancel'})
      assert(!w.state.badminton)
    }
    w.run({type:'badminton',op:'start'})
    const changes=new Set<number>()
    let hits=0
    for(let n=0;n<5300;n++){
      const b=w.state.badminton!
      if(b.phase==='finished')break
      if(b.ready){
        if(b.phase==='serve')changes.add(serviceSide(b))
        w.request({type:'swing',shot:b.phase==='serve'?'clear':'smash',aim:1},'agent')
      }
      for(const e of w.step()){
        if(e.type==='badminton.hit')hits++
        assert.notEqual(e.type,'command.rejected',JSON.stringify(e))
      }
    }
    assert.equal(w.state.badminton!.phase,'finished')
    assert(hits>=10)
    assert.equal(changes.size,2)
    w.run({type:'cancel'})
    w.run({type:'back'})
    assert(Math.hypot(w.actor.p[0]-start[0],w.actor.p[2]-start[2])<.1)
  }finally{w.dispose()}
})

test('short and high service cross diagonally from both boxes, low smashes become lifts',()=>{
  for(const score of [0,1])for(const shot of ['drop','clear'] as const){
    const b=createBadminton([0,0,0],0)
    b.score[0]=score
    const lane=serviceSide(b)
    const a={p:[-4.35,0,-lane] as Vec,v:[0,0,0] as Vec,yaw:-Math.PI/2}
    assert(!swingBadminton(b,a,0,shot))
    a.p[2]=lane
    stepBadminton(b,a,1)
    assert(swingBadminton(b,a,1,shot))
    for(let n=2;n<=17;n++)stepBadminton(b,a,n)
    assert(b.landing&&b.landing[2]*lane<0)
    assert(b.landing[0]>1.98&&b.landing[0]<6.7)
    assert(shot==='drop'?b.landing[0]<3:b.landing[0]>4.5)
  }
  const b=createBadminton([0,0,0],0)
  const a={p:[-4,0,0] as Vec,v:[0,0,0] as Vec,yaw:-Math.PI/2}
  b.phase='flight';b.last='opponent';b.shot='drop';b.crossed=true
  b.shuttle={p:[-3.47,1.05,.23],v:[-.5,-.4,0]}
  assert(swingBadminton(b,a,1,'smash'))
  for(let n=2;n<18;n++)stepBadminton(b,a,n)
  assert.equal(b.shot,'clear')
  assert.equal(b.last,'player')
  assert(!validBadminton({...b,readLane:1.01}))
})

test('a return reacts to the receiver, even with the same score, rally and inbound clear',()=>{
  const play=(x:number,z:number,drift:number)=>{
    const a={p:[-4.35,0,1.05] as Vec,v:[0,0,0] as Vec,yaw:-Math.PI/2}
    const b=createBadminton([0,0,0],0)
    assert(swingBadminton(b,a,0,'clear'))
    for(let t=1;t<900;t++){
      if(b.ready&&b.rally===2)assert(swingBadminton(b,a,t,'clear'))
      stepBadminton(b,a,t)
      if(b.rally===3){
        a.p[0]=x;a.p[2]=z;a.v[2]=drift
      }
      if(b.rally===4)return {shot:b.shot,lane:b.landing![2]}
    }
    throw Error('no return')
  }
  const left=play(-5,-1.55,0),right=play(-5,1.55,0)
  assert.equal(left.shot,'drop')
  assert.equal(right.shot,'drop')
  assert(left.lane>0&&right.lane<0)
  assert(play(-5,0,3).lane<0)
  assert.equal(play(-2.5,0,0).shot,'smash')
})

test('difficulty changes decisions with identical inputs and never modifies the service flight',()=>{
  assert.equal(checkCommand({type:'badminton',op:'start',level:'unknown'}),'invalid-level')
  assert.equal(checkCommand({type:'badminton',op:'invite',level:'training'}),'unexpected-level')
  const receive=(level:'training'|'friendly'|'challenge')=>{
    const a={p:[-4.35,0,1.05] as Vec,v:[0,0,0] as Vec,yaw:-Math.PI/2}
    const b=createBadminton([0,0,0],0,level)
    assert(swingBadminton(b,a,0,'clear'))
    for(let t=1;t<=16;t++)stepBadminton(b,a,t)
    const flight=[...b.shuttle.v]
    for(let t=17;t<1850;t++){
      if(b.ready)swingBadminton(b,a,t,'clear')
      stepBadminton(b,a,t)
      if(b.phase==='point')break
    }
    assert.equal(b.phase,'point')
    return {flight,rally:b.rally}
  }
  const easy=receive('training'),mid=receive('friendly'),hard=receive('challenge')
  assert.deepEqual(easy.flight,mid.flight)
  assert.deepEqual(easy.flight,hard.flight)
  assert(easy.rally>mid.rally&&mid.rally>hard.rally)
})

test('paint counts, the singles alley is out, and a wrong-diagonal serve is a different fault',()=>{
  const land=(x:number,z:number,serve=false)=>{
    const b=createBadminton([0,0,0],0)
    const a={p:[-4,0,1] as Vec,v:[0,0,0] as Vec,yaw:-Math.PI/2}
    b.phase='flight';b.crossed=true;b.last='player';b.shot='clear';b.rally=b.best=1
    if(serve)b.serveLane=1
    b.shuttle={p:[x,.02,z],v:[0,-2,0]}
    const facts=stepBadminton(b,a,1)
    assert.equal(facts.filter(f=>f.type==='badminton.point').length,1)
    assert(!stepBadminton(b,a,2).length)
    return [facts[0].reason,...b.score]
  }
  assert.deepEqual(land(6.7,2.59),['落地',1,0])
  assert.deepEqual(land(4,2.74),['出界',0,1])
  assert.deepEqual(land(6.9,0),['出界',0,1])
  assert.deepEqual(land(3,.85,true),['发球区错误',0,1])
  assert.deepEqual(land(1.98,-.85,true),['落地',1,0])
})

test('a running wide return can miss the sideline, braking on the same shot keeps it in play',()=>{
  function returnWidth(run:number){
    const b=createBadminton([0,0,0],0)
    const a={p:[-3.1,0,0] as Vec,v:[0,0,run] as Vec,yaw:-Math.PI/2}
    b.phase='flight';b.crossed=true;b.last='opponent';b.shot='clear';b.rally=b.best=2
    b.shuttle={p:[-2.83,1.08,.81],v:[-.7,-1.4,0]}
    b.player={start:0,at:1,aim:1,serve:false,done:false,shot:'clear'}
    stepBadminton(b,a,1)
    assert.equal(b.last,'player')
    return b.landing![2]
  }
  assert(returnWidth(0)<2.59)
  assert(returnWidth(3.4)>2.61)
})
