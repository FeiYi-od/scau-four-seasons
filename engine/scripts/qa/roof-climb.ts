// SPDX-License-Identifier: MIT
/** Huashan 22 roof traversal. Only the initial ground-level pose uses debug.
 * The input log contains ordinary reel, look, movement and jump controls. */
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {mkdirSync,writeFileSync} from 'node:fs'
import type {Vec} from '../../src/content/schema'
await ready()
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const w=new World(def,true),a=w.actor
const out=process.env.QA_OUT??'local/roofs'
mkdirSync(out,{recursive:true})
const marks:{tick:number;tag:string;p:Vec;v:Vec;ground:boolean;line?:string;support?:string}[]=[]
let max=-100
function mark(tag:string){
 const support=w.physics.support(a.p)
 marks.push({tick:w.state.tick,tag,p:[...a.p],v:[...a.v],ground:a.grounded,line:a.tether?.host,support:support?.id})
 if(tag)console.log(tag,w.state.tick,a.p.map(x=>x.toFixed(2)),a.v.map(x=>x.toFixed(2)),support?.id,a.tether?.host)
}
function step(n=1){for(let i=0;i<n;i++){w.step();max=Math.max(max,a.p[1]);mark('')}}
try{
 const x=-1403,z=-47.48,p:Vec=[x,s.height(x,z)+.06,z]
 w.run({type:'appearance',reel:true})
 w.run({type:'debug.pose',p,yaw:0,pitch:0},'debug');step(16)
 w.run({type:'look',yaw:0,pitch:1.14053});mark('start')
 w.run({type:'tether',op:'cast'})
 mark('cast')
 assert(a.tether&&a.tether.host.startsWith('surface.wall-ground.'))
 const travel=a.tether.travel
 step(travel-1)
 w.run({type:'move',forward:1,right:0,sprint:true});step(161-(travel-1))
 mark('release')
 if(a.tether)w.run({type:'tether',op:'release'})
 for(let i=0;i<300&&!a.grounded;i++)step()
 mark('touch')
 w.run({type:'move',forward:0,right:0});step(16);mark('land')
 assert(a.grounded&&a.p[1]>25.9&&a.p[1]<26.6,'No stable landing on the high cap')
 assert(w.physics.support(a.p)?.id.startsWith('surface.architecture-roof-693341419.'))
 const land:Vec=[...a.p]
 w.run({type:'look',yaw:Math.PI,pitch:-.14})
 w.run({type:'move',forward:1,right:0,sprint:true})
 for(let i=0;i<260&&(a.p[2]<-59.6||!a.grounded);i++)step()
 mark('ready')
 assert(a.grounded&&a.p[2]-land[2]>5&&a.p[1]>23,'Could not cross the second roof')
 w.run({type:'jump'});step(44);mark('edge')
 step(39);mark('clear')
 for(let i=0;i<360&&!a.grounded;i++)step()
 mark('back')
 w.run({type:'move',forward:0,right:0});step(36);mark('rest')
 assert(a.grounded&&a.p[2]>z&&Math.abs(a.p[1]-s.height(a.p[0],a.p[2]))<.05,'Did not return to the terrain')
 const rec=w.recording
 writeFileSync(out+'/climb.json',JSON.stringify({marks,max,recording:rec}))
 console.log('recorded',w.state.tick,max)
}finally{w.dispose()}
