// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {CrouchRoom} from '../src/view/crouchRoom'
import {box,lab} from '../scripts/qa/loose'

await ready()
function tunnel(){
  return new World(compile([{file:'corridor',data:{schema:1,id:'room',map:'room',title:'低顶',spawn:'room.entry',entities:[
    {id:'room.entry',name:'入口',p:[0,.012,3],anchor:{target:[0,1,0]}},
    {id:'room.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[14,.2,28]}},
    {id:'room.beam',name:'低梁',p:[0,1.44,0],body:{mode:'fixed',shape:'box',size:[8,.42,3.6]}}
  ]}}],'room'))
}

test('the crouching head lowers before the brow enters a real low passage, and rises only on exit',()=>{
  const w=tunnel(),room=new CrouchRoom()
  try{
    const sample=()=>room.sample(w.physics,w.actor,0,w.state.tick,w.events.epoch)
    w.advance(15)
    w.run({type:'crouch',low:true});w.advance(36)
    assert.equal(sample(),1)
    assert.equal(room.lift,.13)
    const start=w.save()
    w.run({type:'move',forward:1,right:0})
    let last=1,lowering=false,rising=false,resumed=false
    for(let i=0;i<360;i++){
      w.step()
      const before=w.actor.p[1],x=sample(),z=w.actor.p[2]
      assert.equal(w.actor.p[1],before)
      assert.ok(Math.abs(x-last)<.2,'abrupt pose at '+z+' '+last+' -> '+x)
      if(x>0&&x<1){if(z>0)lowering=true;else rising=true}
      if(z<2.18&&z>-1.88)assert.equal(x,0)
      if(!resumed&&Math.abs(z)<.3){
        const s=w.save()
        w.resume(s)
        assert.equal(sample(),0)
        resumed=true
      }
      last=x
      if(z< -2.9)break
    }
    assert.ok(lowering&&rising&&resumed)
    assert.ok(w.actor.p[2]<-2.9)
    assert.equal(last,1)
    w.resume(start)
    assert.equal(sample(),1)
    assert.ok(Math.abs(w.eye[1]-w.actor.p[1]-1.04)<1e-6)
    assert.equal(w.describeActor().stance.height,1.17)
  }finally{w.dispose()}
})

test('a vertical obstruction at the shoulder does not compress the pose or hide a real lintel',()=>{
  for(const lintel of [false,true]){
    const shapes=[box('upright',[0,.73,0],[3,1.46,.22])]
    if(lintel)shapes.push(box('beam',[0,1.4,.48],[3,.32,.68]))
    const w=new World(lab(shapes,[0,.012,1.6]))
    try{
      const room=new CrouchRoom()
      w.advance(16)
      w.run({type:'crouch',low:true});w.advance(34)
      w.request({type:'move',forward:1,right:0,orient:'travel'})
      for(let i=0;i<112;i++){
        w.step()
        room.sample(w.physics,w.actor,0,w.state.tick,w.events.epoch)
        if(!lintel)assert.equal(room.room,1)
      }
      assert.ok(w.actor.p[2]>.39&&w.actor.p[2]<.46)
      assert.equal(room.room,lintel?0:1)
    }finally{w.dispose()}
  }
})

test('a measured stride needs a separate clear slice and cannot raise the low passage or the camera',()=>{
  const w=tunnel(),room=new CrouchRoom()
  try{
    w.advance(15)
    w.run({type:'crouch',low:true});w.advance(36)
    const sample=()=>room.sample(w.physics,w.actor,0,w.state.tick,w.events.epoch,true)
    assert.equal(sample(),1)
    assert.equal(room.strideRoom,1)
    assert.equal(room.lift,.13)
    w.request({type:'look',yaw:0,pitch:0})
    w.request({type:'move',forward:1,right:0})
    let last=1,under=false,risen=false
    for(let tick=0;tick<375;tick++){
      w.step()
      sample()
      const z=w.actor.p[2]
      assert(Math.abs(room.strideRoom-last)<.2,'abrupt stride limit at '+z)
      if(z<2.18&&z>-1.88){
        assert.equal(room.strideRoom,0)
        assert.equal(room.lift,0)
        under=true
      }
      if(under&&room.strideRoom===1)risen=true
      last=room.strideRoom
    }
    assert(under&&risen)
    // A shelf at 1.4 m allows only the normal 13 cm of headroom.
    const shelf={box:(p:number[],size:number[])=>p[1]+size[1]/2>1.4?'room.shelf':null}
    assert.equal(room.sample(shelf,w.actor,0,600,5,true),1)
    assert.equal(room.strideRoom,0)
    assert.equal(room.lift,.13)
    assert.equal(w.describeActor().stance.height,1.17)
    assert.ok(Math.abs(w.eye[1]-w.actor.p[1]-1.04)<1e-6)
  }finally{w.dispose()}
})

test('no standing or paused probes, bounded idle refresh, moving ceilings and the held prop',()=>{
  const w=tunnel(),room=new CrouchRoom()
  try{
    let probes=0,roof=false
    const p={box:(_p:unknown,_size:unknown,ignore?:string[])=>{
      probes++
      assert.ok(ignore?.includes('player')&&ignore.includes('room.item'))
      return roof?'room.gate':null
    }}
    for(let t=0;t<90;t++)room.sample(p,w.actor,0,t,1)
    assert.equal(probes,0)
    const a={...w.actor,held:'room.item',stance:{phase:1,low:true}}
    for(let t=90;t<180;t++)room.sample(p,a,0,t,1)
    assert.ok(probes>0&&probes<=9)
    const n=probes
    for(let i=0;i<200;i++)room.sample(p,a,0,179,1)
    assert.equal(probes,n)
    roof=true
    assert.equal(room.sample(p,a,0,191,1),0)
    roof=false
    assert.equal(room.sample(p,a,0,191,2),1)
  }finally{w.dispose()}
})
