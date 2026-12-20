// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Vec} from '../src/content/schema'
import {Physics,ready} from '../src/kernel/physics'
import {DT} from '../src/kernel/protocol'
import {tyre} from '../src/systems/axles'
import {tyreSection} from '../src/systems/tyreSection'

await ready()
const map=compile(loadSources('campus'),'campus')
const rig=(name:string)=>map.entities.find(e=>e.id===name)!.ride!
function floor(span:number,rotation?:Vec,other:Entity[]=[]){
  const def=compile([{file:'lab.json',data:{schema:1,id:'lab',map:'lab',title:'Deck',spawn:'spawn',entities:[
    {id:'spawn',name:'spawn',p:[0,.01,0],anchor:{target:[0,1,-1]}},
    {id:'deck',name:'deck',p:[0,-.25,0],body:{mode:'fixed',shape:'box',size:[span,.5,span],rotation}},
    ...other]}}],'lab')
  return new Physics(def,[0,.01,0])
}

for(const span of [410,512,980])test('rolling support / level '+span+' m slab has no fictitious kick',()=>{
  const p=floor(span)
  try{
    for(const name of ['fleet.yellow','fleet.blue','fleet.cycle','fleet.moped','fleet.coach.paifang','fleet.street.teaching-hatch']){
      const s=rig(name),r=s.wheelRadius
      const section=tyreSection(s,0,0,0,0,0)
      for(let i=0;i<410;i++){
        const z=1.2-i*.0267,at:Vec=[0,r+.003,z]
        const hit=tyre(p,at,r,0,.003,8,0,DT,0,section)
        const label=name+' z='+z+' '+JSON.stringify(hit)
        assert(typeof hit!=='string',label)
        assert(!hit.loose&&Math.abs(hit.y-.003)<.00002&&Math.abs(hit.vy)<.002,label)
      }
    }
  }finally{p.dispose()}
})

test('rolling support / a step on the same floor, a bank and a real drop are preserved',()=>{
  const r=rig('fleet.yellow').wheelRadius
  const p=floor(410,undefined,[{id:'lip',name:'lip',p:[0,.055,-.58],body:{mode:'fixed',shape:'box',size:[3,.11,1]}}])
  const q=floor(9,[.24,0,0])
  try{
    const lip=tyre(p,[0,r,-.02],r,0,.003,.2,0,DT)
    assert.equal(lip,'lip')
    const edge=tyre(p,[0,r,205.5],r,0,.003,1,0,DT)
    assert.equal(edge,'road.edge')
    const y=q.support([0,0,0])!.y
    const onBank=tyre(q,[0,r,0],r,0,y+.003,5,0,DT)
    assert(typeof onBank!=='string'&&onBank.y>y+.006,JSON.stringify(onBank))
  }finally{p.dispose();q.dispose()}
})
