// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import type {Pack,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

await ready()
test('a moving player can rescue a short drop, recover to base and return a high overhead smash',()=>{
  const pack:Pack={schema:1,id:'rally',map:'portable',title:'移动练习',spawn:'rally.start',entities:[
    {id:'rally.start',name:'场外',p:[4,0,-11],anchor:{target:[0,1,0],travel:true}},
    {id:'rally.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[36,.2,36]}},
    {id:'rally.net',name:'球场',p:[0,0,0],court:{sport:'badminton',center:[.7,0,.2]}}
  ]}
  const w=new World(compile([{file:'rally.json',data:pack}],'portable'))
  const hits:string[]=[],feet:Vec[]=[]
  try{
    w.run({type:'badminton',id:'rally.net',op:'start'},'agent')
    let last=-30
    for(let sim=0;sim<840&&hits.length<7;sim++){
      const {actor:a,badminton:b,tick:t}=w.state
      assert(b)
      const [x,y,z]=b.center
      const incoming=b.phase==='flight'&&b.last==='opponent'
      if(b.ready&&(b.phase==='serve'||incoming&&t-last>26)){
        w.request({type:'swing',shot:'clear'},'agent')
        last=t
      }
      if(sim%5===0){
        const base=[x-2.5,y,z+.32]
        const target=incoming&&b.meet&&t-b.since>8?
          b.shot==='smash'?[x-2.5,y,z+1.43]:b.meet:
          b.phase==='flight'&&b.last==='player'&&b.rally>=5?base:a.p
        const dx=target[0]-a.p[0],dz=target[2]-a.p[2],d=Math.hypot(dx,dz)
        const scale=Math.max(.9,d)
        const forward=d>.26?dx/scale:0,right=d>.26?dz/scale:0
        if(a.motion.forward!==forward||a.motion.right!==right)
          w.request({type:'move',forward,right,sprint:d>1.11,orient:'view'},'agent')
      }
      for(const e of w.step()){
        assert.notEqual(e.type,'command.rejected')
        if(e.type!=='badminton.hit')continue
        feet.push([...w.actor.p])
        hits.push(e.data?.side+' '+e.data?.shot)
      }
    }
    assert.deepEqual(hits,['player clear','opponent clear','player clear','opponent drop',
      'player clear','opponent smash','player clear'])
    assert(feet[4][0]-feet[2][0]>3,'player had to sprint forward')
    assert(feet[4][0]-feet[6][0]>1,'player had to recover into position')
  }finally{w.dispose()}
})
