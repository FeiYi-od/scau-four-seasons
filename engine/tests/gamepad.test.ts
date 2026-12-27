// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test,{type TestContext} from 'node:test'
import {button,PadReader,PadState,type PadDevice} from '../src/app/gamepad'
import {Controls} from '../src/app/input'
import type {View} from '../src/view/scene'
import type {PhoneLens} from '../src/systems/phoneAim'
import {ShuttleRadio} from '../src/view/vehicle/shuttleRadio'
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
  const globals={window:win,HTMLElement:class {},document:Object.assign(new EventTarget(),{hasFocus:()=>true}),navigator:{getGamepads:()=>pads}}
  for(const [name,value] of Object.entries(globals)){
    const original=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(original)Object.defineProperty(globalThis,name,original);else Reflect.deleteProperty(globalThis,name)})
  }
  const actor={v:[0,0,0],motion:rest(),grounded:true,yaw:0,pitch:0,riding:'',held:''}
  const world={actor,defs:new Map([['basket',{tags:['basketball']}]]),state:{actor,vehicles:{bike:{yaw:0,speed:2}}},football:{context:()=>undefined},
    request:(cmd:Cmd)=>{log.push(cmd);if(cmd.type==='move')actor.motion={...rest(),...cmd}}}
  const log:Cmd[]=[],actions:string[]=[]
  const view={shuttleRadio:new ShuttleRadio(),renderer:{domElement:new EventTarget()},holding:false,lookBehind:false}
  const c=new Controls(world as unknown as World,view as unknown as View)
  c.onAction=id=>actions.push(id)
  const frame=()=>{c.pollPad(DT);c.tick(DT)}
  const press=(key:keyof typeof button,value=1)=>{d.buttons[button[key]].value=value;frame()}
  frame()
  const tap=(key:keyof typeof button)=>{press(key);press(key,0)}
  return {d,actor,world,view,frame,press,tap,actions,log,c,setPads:(next:PadDevice[])=>{pads=next}}
}
test('empty hands / the triggers strike once and have no melee action behind the wheel',t=>{
  const {actor,press,frame,actions}=setup(t)
  press('rt');frame();frame();press('rt',0);press('lt');press('lt',0)
  assert.deepEqual(actions,['melee:attack','melee:kick'])
  actor.riding='bike'
  press('rt');press('rt',0);press('lt');press('lt',0)
  assert.equal(actions.length,2)
})

test('empty hands / buffered inputs are distinct and a context change drops pending swings',t=>{
  const {actor,c,world,frame,log}=setup(t)
  const state=Object.assign(world.state,{tick:44})
  for(let i=0;i<3;i++)c.queueStrike('attack')
  frame()
  assert.equal(log.filter(e=>e.type==='melee').length,1)
  Object.assign(state,{melee:{kind:'punch',start:45}})
  state.tick++;frame()
  actor.riding='bike';frame()
  actor.riding='';state.tick+=22;frame()
  assert.equal(log.filter(e=>e.type==='melee').length,1)
})

test('the fitted driver consumes the existing triggers, right stick, brake and bell without a second world tick',t=>{
  const {d,c,world,view,actions}=setup(t)
  Object.assign(world,{movement:{driver:()=>({id:'bike',speed:2,steer:0})}})
  const sample=()=>{
    c.pollPad(DT)
    return c.motionSample(true,1/60)
  }
  d.buttons[button.rt].value=.84
  d.axes[0]=.54;d.axes[1]=.93;d.axes[2]=.8;d.axes[3]=-.5
  const on=sample()
  assert(on.x>.3&&on.y<-.8)
  assert(on.dx>0&&on.dy<0)
  d.axes.fill(0);d.buttons[button.rt].value=0
  d.buttons[button.lt].value=1
  d.buttons[button.rb].value=1
  d.buttons[button.ls].value=1
  const back=sample()
  assert.equal(back.y,1)
  assert.equal(back.dx,0)
  assert(back.brake)
  assert.deepEqual(actions,['bell'])
  d.axes[2]=.9;d.buttons[button.rs].value=1
  assert.equal(sample().dx,0)
  assert.equal(view.lookBehind,true)
  const lens:PhoneLens={side:'rear',zoom:1}
  Object.assign(view,{phoneLens:lens})
  d.buttons[button.rs].value=0;sample()
  const photo=sample()
  assert.ok((lens.offset?.rear?.yaw??0)<0,'right stick pans the sensor')
  assert.ok(photo.dx===0&&photo.dy===0&&photo.y===0&&!photo.brake,'photo aiming never turns the driver or presses a pedal')
})
test('B recalls equipment only during play, with the bell and racket still taking priority',t=>{
  const {actor,world,actions,tap}=setup(t)
  const key=()=>window.dispatchEvent(Object.assign(new Event('keydown'),{code:'KeyB'}))
  key()
  assert.deepEqual(actions,[])
  let onCourt=false
  Object.assign(world,{challenge:{item:'basket',zone:'court'},inside:(zone:string)=>onCourt&&zone==='court'})
  Object.assign(world.state,{challenge:{}})
  key();tap('a')
  assert.deepEqual(actions,[])
  onCourt=true
  key();tap('a')
  assert.deepEqual(actions,['serve','serve'])
  actor.riding='bike';key()
  actor.riding='';Object.assign(actor,{racket:'racket'});key()
  assert.deepEqual(actions,['serve','serve','bell','smash'])
})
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

test('a dialog consumes the stick, look, face and menu buttons, then waits for neutral',t=>{
  const {c,d,frame,press,tap,actor,actions,log}=setup(t)
  let dialog=true
  const replies:string[]=[]
  c.replying=()=>dialog
  c.onReply=code=>{replies.push(code);return true}
  d.axes=[0,-1,1,1];frame();frame()
  tap('x');tap('y');tap('menu')
  assert.equal(actor.motion.forward,0)
  assert(!log.some(cmd=>cmd.type==='look'||cmd.type==='swing'))
  d.axes=[0,0,0,0];frame();tap('right')
  press('a');dialog=false;frame()
  assert.deepEqual(replies,['ArrowUp','ArrowRight','Enter'])
  assert(!actor.motion.sprint)
  press('a',0);tap('x')
  assert.deepEqual(actions,['jump'])
  dialog=true;tap('b')
  assert.equal(replies.at(-1),'KeyX')
})

test('dialog, focus loss and text editing each interrupt a charged pad shot',t=>{
  const {c,frame,press,view,actor,actions,log}=setup(t)
  actor.held='basket'
  press('x')
  c.replying=()=>true;frame()
  assert(!view.holding)
  c.replying=()=>false;press('x',0)
  press('x');assert(view.holding)
  document.hasFocus=()=>false;frame()
  assert(!view.holding)
  document.hasFocus=()=>true;frame()
  assert(!view.holding)
  press('x',0);press('x')
  Object.assign(document,{activeElement:{matches:()=>true}})
  frame()
  assert(!view.holding)
  press('x',0);press('y')
  Object.assign(document,{activeElement:null})
  frame();press('y',0)
  assert.deepEqual(actions,[])
  assert(!log.some(cmd=>cmd.type==='throw'))
})

test('keyboard, pointer and touch releases cannot fire or clear a pad charge, and vice versa',t=>{
  const {c,actor,view,press,log,setPads,frame}=setup(t)
  actor.held='basket'
  press('x')
  for(const other of ['mouse','touch','key'] as const){
    c.beginShot(other);c.endShot(false,other)
    assert(view.holding)
  }
  press('x',0)
  c.beginShot('touch')
  press('x');setPads([]);frame()
  assert(view.holding)
  assert.equal(log.filter(e=>e.type==='throw').length,1)
  c.endShot(false,'touch')
  assert.equal(log.filter(e=>e.type==='throw').length,2)
})

test('a disconnect in a reused browser slot cancels immediately and ignores an already held trigger',t=>{
  const {d,actor,press,frame,setPads,view,log}=setup(t)
  actor.held='parcel'
  press('rt');assert(view.holding)
  const send=(index:number)=>window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:{index}}))
  send(1);assert(view.holding)
  send(0);assert(!view.holding)
  const replacement=controller(d.index)
  replacement.buttons[button.rt].value=1
  setPads([replacement]);frame();frame();assert(!view.holding)
  replacement.buttons[button.rt].value=0;frame()
  assert(!log.some(cmd=>cmd.type==='throw'))
  replacement.buttons[button.rt].value=1;frame();assert(view.holding)
})

test('a held pad does not keep reclaiming prompts from another device',t=>{
  const {d,c,frame,press}=setup(t)
  const transitions:string[]=[]
  c.onPadStart=()=>transitions.push('pad')
  c.onPadEnd=()=>transitions.push('pointer')
  d.axes[1]=-1;frame()
  window.dispatchEvent(new Event('pointerdown'));frame();frame()
  assert(!c.usingPad)
  press('x')
  assert.deepEqual(transitions,['pad','pointer','pad'])
})

test('a camera shutter never starts a ride, opens the throttle or throws the held object',t=>{
  const {d,actor,view,frame,tap,log,actions}=setup(t)
  const lens:PhoneLens={side:'rear',zoom:1}
  Object.assign(view,{phoneLens:lens})
  actor.riding='bike'
  d.axes=[1,-1,.6,.7];frame()
  tap('rt');tap('x');tap('lb');tap('rb')
  assert.equal(actor.motion.forward,0)
  assert.equal(actor.motion.right,0)
  actor.riding='';actor.held='basket'
  tap('a');tap('b')
  assert.deepEqual(actions,['shoot','camera','photo-zoom:1','photo-zoom:2','shoot','end-photo'])
  assert.ok((lens.offset?.rear?.pitch??0)<0)
  assert(!log.some(cmd=>cmd.type==='look'))
  assert(!log.some(cmd=>cmd.type==='charge'||cmd.type==='throw'))
})

test('a queued first-time pass is discarded when the pad disappears',t=>{
  const {world,log,frame,setPads,tap}=setup(t)
  const ctx={field:'game',available:true,kick:false,play:true,distance:2}
  Object.assign(world.football,{context:()=>ctx})
  Object.assign(world.state,{tick:8,football:{phase:'play',players:[]}})
  tap('a');setPads([]);ctx.kick=true;frame()
  assert(!log.some(cmd=>cmd.type==='football'))
})

test('releasing a shot and returning the stick in the same frame keeps the selected corner',t=>{
  const {world,log,d,press}=setup(t)
  Object.assign(world.football,{context:()=>({field:'game',available:true,kick:true,play:true,distance:1})})
  Object.assign(world.state,{tick:8,football:{phase:'play',players:[]}})
  d.axes[0]=-1;press('b')
  d.axes[0]=0;press('b',0)
  const shot=log.find(cmd=>cmd.type==='football')
  assert(shot?.op==='shoot'&&shot.corner===-1)
})

test('phone navigation continues without physics and never leaks its button into sprint',t=>{
  const {c,d,press,actor,actions}=setup(t)
  c.active=false;c.phoneWalk=true
  const input:string[]=[]
  c.onPadMenu=p=>{if(p.navigation)input.push(p.navigation);if(p.hit('a'))input.push('confirm')}
  d.axes[0]=1
  c.pollPad(DT)
  d.axes[0]=0
  press('a')
  assert.deepEqual(input,['ArrowRight','confirm'])
  assert.deepEqual(actions,[])
  assert.equal(actor.motion.right,0)
  assert.equal(actor.motion.sprint,false)
  c.active=true;c.phoneWalk=false;c.reset()
  press('a');assert(!actor.motion.sprint)
  press('a',0);press('a');assert(actor.motion.sprint)
})

test('a pad disconnect releases only its own wrist and leaves keyboard ownership intact',t=>{
  const {c,world,press,setPads,frame,log}=setup(t)
  Object.assign(world.state,{appearance:{reel:true}})
  Object.assign(world,{tetherReady:true})
  c.lineDown('key')
  press('lt')
  setPads([]);frame()
  const cmds=()=>log.filter(c=>c.type==='tether')
  assert.deepEqual(cmds().map(c=>[c.op,c.hand]),[['cast','right'],['cast','left'],['release','left']])
  c.lineUp('key')
  assert.equal(cmds().at(-1)?.op,'release')
  assert.equal(cmds().length,4)
})

test('swimming keeps surface and dive off the jump and crouch bindings',t=>{
  const {actor,press,actions}=setup(t)
  Object.assign(actor,{water:{swimming:true,submerged:false}})
  press('x');assert.equal(actor.motion.vertical,1)
  press('x',0);press('ls');assert.equal(actor.motion.vertical,-1)
  press('ls',0)
  assert.equal(actor.motion.vertical??0,0)
  assert.deepEqual(actions,[])
})

test('carrying a racket can still invite the courtside player without stealing a clear',t=>{
  const {actor,world,tap,actions,log}=setup(t)
  Object.assign(actor,{racket:{}})
  Object.assign(world,{courtPartner:{id:'court'}})
  tap('right');tap('y')
  assert.deepEqual(actions,['badminton:court'])
  assert.deepEqual(log.filter(cmd=>cmd.type==='swing').map(cmd=>cmd.shot),['clear'])
})
