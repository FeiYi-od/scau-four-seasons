// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test,{type TestContext} from 'node:test'
import {button,PadReader,PadState,type PadDevice} from '../src/app/gamepad'
import {Controls} from '../src/app/input'
import type {View} from '../src/view/scene'
import type {World} from '../src/kernel/world'
import {DT,rest,type Cmd} from '../src/kernel/protocol'

function controller(index=0){
  const axes=[0,0,0,0]
  const buttons=Array.from({length:17},()=>({value:0,pressed:false,touched:false}))
  return {index,axes,buttons,mapping:'standard',connected:true} satisfies PadDevice
}
test('standard pads only, radial dead zones and independent linear pedals',()=>{
  const d=controller(),r=new PadReader()
  d.axes=[.1,-.1,.1,.1]
  d.buttons[button.lt].value=.04
  assert.equal(r.read([null,d]).used,false)
  d.axes=[1,-1,0,.58]
  d.buttons[button.rt].value=.525
  const v=r.read([null,d])
  assert(Math.abs(Math.hypot(v.left.x,v.left.y)-1)<1e-6)
  assert(Math.abs(v.right.y-.5)<1e-6)
  assert.equal(v.lt,0)
  assert(Math.abs(v.rt-.5)<1e-6)
  assert.equal(r.read([{...d,mapping:''}]).used,false)
  assert(r.lost)
  assert(!new PadState({...d,axes:[NaN,0],buttons:[]}).used)
})
test('only one edge per press, neutral before resuming or handing off',()=>{
  const r=new PadReader(),d=controller(),other=controller(1)
  r.read([d])
  d.buttons[button.y].pressed=true
  assert(r.read([d]).hit('y'))
  assert(!r.read([d]).hit('y'))
  r.reset()
  assert(!r.read([d]).used)
  d.buttons[button.y].pressed=false
  r.read([d])
  other.axes[0]=1
  assert(!r.read([d,other]).used)
  other.axes[0]=0
  r.read([d,other])
  other.axes[0]=1
  assert.equal(r.read([d,other]).left.x,1)
  assert(!r.read([]).used)
  assert(!r.read([null,other]).used)
})
function setup(t:TestContext){
  const d=controller()
  let pads:PadDevice[]=[d]
  const win=new EventTarget()
  const globals={window:win,document:Object.assign(new EventTarget(),{hasFocus:()=>true}),navigator:{getGamepads:()=>pads}}
  for(const [name,value] of Object.entries(globals)){
    const original=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(original)Object.defineProperty(globalThis,name,original);else Reflect.deleteProperty(globalThis,name)})
  }
  const actor={v:[0,0,0],motion:rest(),grounded:true,yaw:0,pitch:0,riding:'',held:''}
  const world={actor,defs:new Map([['basket',{tags:['basketball']}]]),state:{actor,vehicles:{bike:{yaw:0,speed:2}}},football:{context:()=>undefined},
    request:(cmd:Cmd)=>{log.push(cmd);if(cmd.type==='move')actor.motion={...rest(),...cmd}}}
  const log:Cmd[]=[],actions:string[]=[]
  const view={renderer:{domElement:new EventTarget()},holding:false,lookBehind:false}
  const c=new Controls(world as unknown as World,view as unknown as View)
  c.onAction=id=>actions.push(id)
  const frame=()=>{c.pollPad(DT);c.tick(DT)}
  const press=(key:keyof typeof button,value=1)=>{d.buttons[button[key]].value=value;frame()}
  frame()
  const tap=(key:keyof typeof button)=>{press(key);press(key,0)}
  return {d,actor,world,view,frame,press,tap,actions,log,c,setPads:(next:PadDevice[])=>{pads=next}}
}
test('live controls route GTA-style actions through normal commands without keyboard events',t=>{
  const {d,actor,view,frame,press,actions,log,c,setPads}=setup(t)
  d.axes=[0,-1,.65,-.5]
  frame()
  assert(actor.motion.forward>.9&&!actor.motion.sprint)
  assert(log.some(cmd=>cmd.type==='look'&&cmd.yaw<0&&cmd.pitch>0))
  press('a')
  assert(actor.motion.sprint)
  press('a',0)
  press('x');frame();press('x',0)
  press('y');press('y',0)
  assert.deepEqual(actions,['jump','use'])
  assert.equal(c.keys.size,0)
  actor.riding='bike'
  d.axes=[.58,-.6,0,0]
  press('rt',.525)
  assert(Math.abs(actor.motion.forward-.5)<1e-6)
  assert(actor.motion.right>0&&actor.motion.right<1)
  press('ls');press('ls',0)
  assert.equal(actions.at(-1),'bell')
  press('rb')
  assert(actor.motion.brake)
  press('rb',0);press('rt',0);press('lt')
  assert.equal(actor.motion.forward,-1)
  press('rs')
  assert(view.lookBehind)
  setPads([]);frame()
  assert.equal(actor.motion.forward,0);assert(!view.lookBehind&&actor.motion.brake)
  actor.riding=''
  d.axes=[0,0,0,0]
  d.buttons.forEach(b=>b.value=0)
  setPads([d]);frame()
  c.keys.add('KeyW')
  frame()
  assert(actor.motion.forward>0)
  c.keys.clear()
  c.joystick={x:0,y:-1}
  frame()
  assert(actor.motion.sprint)
  c.releaseStick()
  actor.held='ball'
  press('rt')
  assert(view.holding)
  setPads([]);frame()
  assert(!view.holding&&!log.some(cmd=>cmd.type==='throw'))
})

test('football uses possession, release power and aimed passes, then restores roaming',t=>{
  const {d,world,actor,press,tap,actions,log,frame,setPads}=setup(t)
  const match={phase:'play',owner:'player',players:[{id:'mate',team:0},{id:'rival',team:1}]}
  const ctx={available:true,kick:true,play:true,distance:1,challenge:false,restart:''}
  Object.assign(world.football,{context:()=>ctx})
  Object.assign(world.state,{football:match})
  const kicks=()=>log.filter(c=>c.type==='football')
  d.axes[1]=-1
  press('a');assert(!actor.motion.sprint);press('a',0)
  tap('x');tap('y')
  assert.deepEqual(kicks().map(k=>k.op),['pass','loft','through'])
  press('rt');assert(actor.motion.sprint);press('rt',0)
  press('lt');assert.equal(actor.motion.orient,'view');assert(!actor.motion.sprint);press('lt',0)
  press('b');frame();assert.equal(kicks().length,3)
  d.axes=[1,0,0,0];press('b',0)
  const shot=kicks().at(-1)!
  assert(shot.op==='shoot'&&shot.power!>.26&&shot.corner===1)
  match.owner='mate';ctx.kick=false;tap('a')
  match.owner='rival';ctx.challenge=true;tap('a');tap('b')
  assert.deepEqual(actions,['football:call','football:challenge'])
  match.owner='player';ctx.kick=true;ctx.challenge=false;ctx.restart='penalty'
  tap('a');tap('x');tap('y')
  press('b');setPads([]);frame()
  assert.equal(kicks().length,4)
  setPads([d]);d.axes[0]=0;press('b',0)
  tap('down');assert.equal(actions.at(-1),'football:leave')
  Object.assign(world.state,{football:undefined})
  tap('x');tap('b');assert.deepEqual(actions.slice(-2),['jump','cancel'])
})
test('basketball uses X release, stick hand changes and temporary LT hold',t=>{
  const {d,actor,world,press,tap,view,log,frame,actions}=setup(t)
  Object.assign(actor,{held:'basket',dribble:{mode:'auto',side:1}})
  tap('lt')
  d.axes[2]=-1;frame();frame();d.axes[2]=0;frame()
  assert.deepEqual(log.filter(c=>c.type==='dribble').map(c=>[c.mode,c.side]),[['hold',undefined],['auto',undefined],['auto',-1]])
  press('x');assert(view.holding);press('x',0)
  press('x');tap('b');press('x',0)
  press('x');actor.held='other';press('x',0)
  assert.equal(log.filter(c=>c.type==='throw').length,1)
  Object.assign(actor,{held:'',dribble:undefined})
  Object.assign(world,{challenge:{item:'basket'}});Object.assign(world.state,{challenge:{}})
  tap('a');assert.deepEqual(actions,['serve'])
})
test('racket and singles route face buttons to strokes without jumping or cancelling',t=>{
  const {actor,world,tap,actions,log}=setup(t)
  Object.assign(actor,{racket:{}})
  tap('a');tap('y');tap('b');tap('x');tap('down')
  Object.assign(actor,{racket:undefined});Object.assign(world.state,{badminton:{}})
  tap('x');tap('down')
  assert.deepEqual(log.filter(c=>c.type==='swing').map(c=>c.shot),['clear','clear','drop','smash','smash'])
  assert.deepEqual(actions,['drop','cancel'])
})
