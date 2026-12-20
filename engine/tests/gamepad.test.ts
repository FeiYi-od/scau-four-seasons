// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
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
test('live controls route GTA-style actions through normal commands without keyboard events',t=>{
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
  const world={actor,state:{actor,vehicles:{bike:{yaw:0,speed:2}}},football:{context:()=>undefined},
    request:(cmd:Cmd)=>{log.push(cmd);if(cmd.type==='move')actor.motion={...rest(),...cmd}}}
  const log:Cmd[]=[],actions:string[]=[]
  const view={renderer:{domElement:new EventTarget()},holding:false,lookBehind:false}
  const c=new Controls(world as unknown as World,view as unknown as View)
  c.onAction=id=>actions.push(id)
  const frame=()=>{c.pollPad(DT);c.tick(DT)}
  const press=(key:keyof typeof button,value=1)=>{d.buttons[button[key]].value=value;frame()}
  frame()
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
  pads=[];frame()
  assert.equal(actor.motion.forward,0);assert(!view.lookBehind&&actor.motion.brake)
  actor.riding=''
  d.axes=[0,0,0,0]
  d.buttons.forEach(b=>b.value=0)
  pads=[d];frame()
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
  pads=[];frame()
  assert(!view.holding&&!log.some(cmd=>cmd.type==='throw'))
})
