// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FlightLook} from '../src/app/flightLook'
import {landingBrace} from '../src/view/landing'
import {DT} from '../src/kernel/protocol'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {compile} from '../src/content/compiler'

await ready()
test('glide / ease from a steep takeoff into the landing; direct look and accessibility cancel immediately',()=>{
  const drive=(hz:number,stop=false,enabled=true)=>{
    const lens=new FlightLook(),ticks=1/hz
    let pitch=.83,saved=pitch
    lens.pitchDelta(DT,pitch,6,true,true,false,false,enabled)
    for(let i=0;i<4*hz;i++){
      const control=stop&&i===hz
      if(control)pitch=saved=.61
      const delta=lens.pitchDelta(ticks,pitch,6-i*10/hz,false,i<3*hz,i>=3*hz,control,enabled)
      assert.ok(Math.abs(delta)<=1.321*ticks)
      pitch+=delta
      if(!enabled||stop&&i>=hz)assert.equal(pitch,saved)
      else if(i===hz*2)assert(pitch<-.32)
    }
    return pitch
  }
  for(const hz of [30,60,90,120]){
    assert(Math.abs(drive(hz)+.056)<.01)
    drive(hz,true);drive(hz,false,false)
  }
})
test('glide / just walking, a controlled downward view or a second shot cancels the director',()=>{
  const lens=new FlightLook()
  const tick=(p:number,line=false)=>lens.pitchDelta(DT,p,-5,line,true,false,false,true)
  for(let i=0;i<140;i++)assert.equal(tick(.8),0)
  tick(-.68,true)
  for(let i=0;i<90;i++)assert.equal(tick(-.68),0)
  tick(.56,true)
  for(let i=0;i<30;i++)tick(.56)
  assert(tick(.56)<0)
  assert.equal(tick(.56,true),0)
})
test('glide / prepare for an actual lip under one heel, ignore passing walls and rising motion',()=>{
  const w=new World(compile([{file:'lip',data:{schema:1,id:'air',title:'边缘',map:'air',spawn:'air.origin',entities:[
    {id:'air.origin',name:'开始',p:[0,.02,0],anchor:{target:[0,1,-3]}},
    {id:'air.pad',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[20,.2,20]}},
    {id:'air.lip',name:'檐口',p:[3,5,-1],body:{mode:'fixed',shape:'box',size:[1,.18,2]}},
    {id:'air.wall',name:'墙面',p:[-3,6,0],body:{mode:'fixed',shape:'box',size:[1,12,4]}}
  ]}}],'air'))
  try{
    w.advance(2)
    const p=w.physics
    assert(!p.cast([2.32,6,-1],[2.32,3,-1],.097,['player']))
    const earlier=landingBrace(p,[2.32,6.8,-1],[0,-7,0])
    const late=landingBrace(p,[2.32,5.21,-1],[0,-7,0])
    assert(earlier>.35&&earlier<late&&late>.92)
    assert(landingBrace(p,[1.54,6.5,-1],[6,-7,0])>.3)
    assert.equal(landingBrace(p,[-2.1,6,0],[-7,-7,0]),0)
    assert.equal(landingBrace(p,[2.4,5.5,-1],[0,5,0]),0)
  }finally{w.dispose()}
})
