// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {tools,type Entity,type HandTool,type Vec} from '../src/content/schema'
import {dist} from '../src/kernel/math'
import {gripAt} from '../src/systems/handPose'
import {palmSockets,socketIssue,type PalmSocket,type PalmSockets} from '../src/systems/palmSockets'
import {racketBed,racketPose} from '../src/systems/racket'
import type {BadmintonStroke} from '../src/systems/badminton'

const dims:Record<HandTool,Vec>={prop:[.04,.15,.04],camera:[.186,.116,.194],blaster:[.129,.238,.34],racket:[.22,.699,.032]}
const trial=(tool:HandTool|undefined,sockets:PalmSockets)=>{
  const item:Entity={id:'demo.my-item',name:'创作道具',p:[1,.11,0],
    grip:{reach:.55,tool,sockets},view:{kind:'box'},body:{shape:'box',size:tool?dims[tool]:dims.camera,mode:'dynamic',mass:.35}}
  const compiled=compile([{file:'custom.json',data:{id:'demo',schema:1,map:'demo',title:'握点试验',
    spawn:'entry',entities:[{id:'entry',name:'入口',p:[0,0,0],anchor:{target:[1,0,0]}},item]}}],'demo')
  return compiled.entities.find(e=>e.id===item.id)!.grip!.sockets!
}

test('sockets / default hands and custom author contacts use the same local metre convention',()=>{
  for(const kind of tools){
    const size=dims[kind],hands=palmSockets(kind,size)
    assert(!socketIssue(kind,size,hands))
    assert.deepEqual(trial(kind,hands),hands)
    assert.equal(!!hands.left,kind==='camera')
  }
  const one:PalmSockets={right:{shape:'wrap',p:[.066,-.005,.039],fingers:[0,.05,-1],back:[1,0,0],radius:.02}}
  const saved=trial('camera',one)
  assert.deepEqual(palmSockets('camera',[.30,.18,.33],saved),one)
  assert.equal(saved.left,undefined)
})

test('sockets / reject missing tool, collapsed basis, unreachable contacts and conflicting hand assignments',()=>{
  const {right}=palmSockets('camera',dims.camera)
  const invalid:Partial<PalmSocket>[]=[{fingers:[0,0,0]},{back:right.fingers},{p:[.42,0,0]},
    {button:[.11,0,0]},{button:[-.092,-.055,-.096]},{button:undefined},{swivel:true}]
  for(const patch of invalid)assert.throws(()=>trial('camera',{right:{...right,...patch}}),/tool-sockets/)
  assert.throws(()=>trial(undefined,{right}),/tool-sockets/)
  assert.throws(()=>trial('camera',{right,left:{shape:'support',p:right.p,back:right.back,fingers:right.fingers}}),/tool-sockets/)
  assert.throws(()=>trial('racket',{right:{shape:'wrap',p:[0,.25,0],back:right.back,fingers:right.fingers}}),/tool-sockets/)
})

test('sockets / relocating a custom racket handle keeps the strings on the predicted cork',()=>{
  const local:Vec=[.253,1.44,-.687]
  const stroke:BadmintonStroke={local,start:0,at:16,shot:'clear',aim:0,serve:false,done:false}
  const grip:Vec=[.024,-.205,.009]
  const pose=racketPose(.699,16,stroke,false,0,0,true,grip)
  assert(dist(gripAt(pose,racketBed()),local)<1e-6)
})
