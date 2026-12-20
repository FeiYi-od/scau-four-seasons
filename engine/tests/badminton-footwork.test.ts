// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import type {Pack,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Presentation} from '../src/view/presentation'
import {HZ} from '../src/kernel/protocol'

await ready()
function practiceWorld(){
  const pack:Pack={schema:1,id:'rally',map:'portable',title:'移动练习',spawn:'rally.start',entities:[
    {id:'rally.start',name:'场外',p:[4,0,-11],anchor:{target:[0,1,0],travel:true}},
    {id:'rally.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[36,.2,36]}},
    {id:'rally.net',name:'球场',p:[0,0,0],court:{sport:'badminton',center:[.7,0,.2]}}
  ]}
  const w=new World(compile([{file:'rally.json',data:pack}],'portable'))
  return w
}
test('a moving player can rescue a short drop, recover to base and return a high overhead smash',()=>{
  const w=practiceWorld()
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

// Both players use the same movement target. Only the shot selection
// changes. No simulation bodies or scores are set by the controller.
test('a challenge opponent adapts to a deep smash; a net reply can break the counter',()=>{
  const game=(mix:boolean)=>{
    const w=practiceWorld()
    try{
      w.run({type:'badminton',op:'start',level:'challenge',id:'rally.net'})
      const replies=new Set<string>()
      for(let t=0;t<12000;t++){
        const {actor:a,badminton:b}=w.state
        assert(b)
        if(b.phase==='finished')return {score:b.score,replies}
        const [x,y,z]=b.center
        const incoming=b.phase==='flight'&&b.last==='opponent'
        if(b.ready){
          const shot=b.phase==='serve'?'clear':mix&&b.shot!=='clear'?'drop':'smash'
          w.request({type:'swing',shot,aim:b.opponent.p[2]>z+.15?-1:1},'agent')
        }
        if(t%4===0){
          const target=incoming&&b.meet&&w.state.tick-b.since>9?b.meet:
            b.phase==='flight'&&b.last==='player'?[x-3.46,y,z]:a.p
          const dx=target[0]-a.p[0],dz=target[2]-a.p[2],d=Math.hypot(dx,dz)
          const k=d>.2?1/Math.max(.83,d):0
          w.request({type:'move',forward:dx*k,right:dz*k,sprint:d>.95,orient:'view'},'agent')
        }
        for(const e of w.step()){
          assert.notEqual(e.type,'command.rejected')
          if(e.type==='badminton.hit'&&e.data?.side==='opponent')replies.add(String(e.data.shot))
        }
      }
      throw Error('rally failed to resolve')
    }finally{w.dispose()}
  }
  const power=game(false),mixed=game(true)
  assert(power.replies.has('drop')&&power.replies.has('smash')&&power.replies.has('clear'))
  assert(power.score[0]<power.score[1])
  assert(mixed.score[0]>mixed.score[1])
})

test('presentation / receiver and cork follow the racket clock even above 90 Hz, without changing the simulation',()=>{
  for(const fps of [30,59.94,60,120,144]){
    const w=practiceWorld()
    try{
      const view=new Presentation(w)
      w.run({type:'badminton',id:'rally.net',op:'start'},'agent')
      w.run({type:'swing',shot:'clear'})
      while(w.state.badminton!.phase==='serve'&&w.state.tick<45)w.step()
      const b=w.state.badminton!
      assert.equal(b.phase,'flight')
      let prior=[...b.shuttle.p],feet=[...b.opponent.p],n=0,samples=0
      for(let j=1;j<fps;j++){
        const at=1+j*HZ/fps
        while(n<Math.floor(at)){
          prior=[...b.shuttle.p];feet=[...b.opponent.p]
          view.remember(w.physics.mutable);w.step();n++
        }
        const alpha=at-n
        const shown=view.at(alpha).badminton!
        assert.equal(shown.rally,1)
        for(let k=0;k<3;k++){
          const expected=prior[k]+(b.shuttle.p[k]-prior[k])*alpha
          assert.ok(Math.abs(shown.shuttle.p[k]-expected)<1e-8)
          assert.ok(Math.abs(shown.opponent.p[k]-feet[k]-(b.opponent.p[k]-feet[k])*alpha)<1e-8)
        }
        assert.equal(view.at(1).badminton,b)
        if(Math.abs(b.shuttle.p[0]-shown.shuttle.p[0])>1e-5)samples++
      }
      assert(samples>fps*.35,fps+' Hz distinct intermediate samples')
      view.remember(w.physics.mutable)
      w.run({type:'badminton',op:'end'})
      assert.equal(view.at(.5).badminton,undefined)
    }finally{w.dispose()}
  }
})
