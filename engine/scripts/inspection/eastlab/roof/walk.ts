// SPDX-License-Identifier: MIT
// Only the first move is a normal travel to the authored starting point.
// From there use look + move inputs only, including the full descent.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {loadSources} from '../../../../src/content/load'
import {compile} from '../../../../src/content/compiler'
import {World} from '../../../../src/kernel/world'
import {ready} from '../../../../src/kernel/physics'
import {stairs} from '../../../../src/kernel/stairs'
import {clamp,dist,look,plane} from '../../../../src/kernel/math'
import type {Vec} from '../../../../src/content/schema'

const root=resolve(process.argv[2])
process.chdir(root)
type Paths={steps:Vec[];ramp:Vec[];upstairs:Vec[];roof:{branch:number;route:Vec[];status:string}}
const paths:Paths=JSON.parse(readFileSync('source.json','utf8'))
const d=compile(loadSources('campus'),'campus')
assert.equal(d.version,JSON.parse(readFileSync('evidence.json','utf8')).version)
assert.equal(paths.roof.status,'game-addition')
const added=d.entities.filter(e=>e.id.startsWith('east.access.'))
assert.equal(added.filter(e=>/^east\.access\.run[01]\.t\d+$/.test(e.id)).length,24)
assert.equal(stairs(added).length,0)
await ready()
const report=[]
for(const route of ['steps','ramp'] as const){
  const w=new World(d),a=w.actor
  let ticks=0,metres=0,maxStep=0,airborne=0
  const checkpoints:{name:string;at:Vec;goal:Vec;support?:string}[]=[]
  const advance=(n:number)=>{
    for(let i=0;i<n;i++){
      const before=a.p.slice() as Vec
      for(const f of w.step())assert.ok(!['actor.recovered','command.rejected'].includes(f.type),JSON.stringify(f))
      if(!a.grounded)airborne++
      const step=dist(before,a.p)
      if(ticks>0)assert.ok(step<.42,JSON.stringify({ticks,before,after:a.p}))
      maxStep=Math.max(maxStep,step);metres+=step;ticks++
    }
  }
  const leg=(name:string,points:Vec[])=>{
    for(const goal of points){
      let best=Infinity,stuck=0
      for(let j=0;;j++){
        const r=plane(a.p,goal)
        if(r<.093&&Math.abs(a.p[1]-goal[1])<.248)break
        if(r<best-.006){stuck=0;best=r}
        if(++stuck>20||j>340)throw Error(JSON.stringify({route,name,point:checkpoints.length,at:a.p,goal,
          obstacle:w.physics.standBlocker(goal,['player'],.18),support:w.physics.support(goal,.4,1)?.id}))
        w.request({type:'look',yaw:look(a.p,goal),pitch:-.105},'agent')
        w.request({type:'move',forward:clamp(1.6*r,.18,1),right:0},'agent')
        advance(4)
      }
      checkpoints.push({name,at:a.p.slice() as Vec,goal,support:w.physics.support(a.p,.25,.32)?.id})
    }
    w.request({type:'move',forward:0,right:0},'agent');advance(24)
    assert.ok(a.grounded,JSON.stringify({name,at:a.p}))
  }
  try{
    w.request({type:'travel',id:'east.south'},'agent')
    w.advance(30)
    const start=a.p.slice() as Vec
    assert.ok(a.grounded&&plane(start,paths.steps[0])<3)
    const {branch,route:roof}=paths.roof
    const lobby=paths.upstairs.slice(0,branch+1)
    const room=paths.upstairs.slice(branch+1)
    leg('423',[...paths[route],...lobby,...room])
    assert.ok(Math.abs(a.p[1]-13.942)<.05)
    leg('roof',[...room.slice(0,-1).reverse(),lobby.at(-1)!,...roof])
    const summit=a.p.slice() as Vec
    assert.ok(plane(summit,w.position('east.roof'))<.18&&Math.abs(summit[1]-25.456)<.05)
    assert.ok(w.physics.support(summit)?.id.startsWith('east.access.deck.'))
    leg('return',[...roof.slice(0,-1).reverse(),...lobby.slice().reverse(),...paths[route].slice().reverse(),start])
    assert.ok(plane(a.p,start)<.23&&Math.abs(a.p[1]-start[1])<.1)
    const summary={route,metres,ticks,maxStep,airborne,start,summit,end:a.p.slice(),count:checkpoints.length}
    report.push({...summary,checkpoints})
    console.log(JSON.stringify(summary))
  }finally{w.dispose()}
}
writeFileSync('roof-walk.json',JSON.stringify({version:d.version,report}))
