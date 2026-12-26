// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{after} from 'node:test'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {plane} from '../../src/kernel/math'
import {enterWorld} from '../../src/app/entry'
import {blank,Game} from '../src/sim'
import {traffic} from '../src/encounters'
import {fixture} from './fixture'

await ready()
const ground=await fixture()
const campus=compile(loadSources('campus'),'campus')
after(()=>ground.world.free())

test('free space has no fallback action, only a driver can sound the horn',()=>{
 const s=new Game(ground,undefined,undefined,false)
 s.p.place({x:745,y:2.024,z:556})
 s.refresh()
 assert.equal(s.hint(),'')
 for(const key of ['use','wave','horn']){
   s.step({...blank(),actions:[key]})
   assert.equal(s.p.wave,0)
   assert(!s.car.horn)
 }
 s.ride=true
 s.step({...blank(),actions:['horn']})
 assert(s.car.horn)
 assert.equal(s.p.wave,0)
})

test('The existing pedestrian steps out of the path of a moving car, then returns to the original route',t=>{
 const w=new World(campus),s=new Game(ground,undefined,undefined,false)
 t.after(()=>w.dispose())
 enterWorld(w,'here_995_-4686_123_0_600')
 const id='town.he',m=w.state.social!.people[id],home=w.defs.get(id)!.p
 const c=s.car
 Object.assign(c,{x:home[0]-.16,y:home[1],z:home[2]-6.9,yaw:0,speed:-4.6})
 w.movement={vehicle:()=>undefined,traffic:()=>traffic(s),riding:()=>({phase:'riding',speed:c.speed}),tick:()=>[0,0,0]}
 w.advance(24)
 assert.equal(m.retreat,undefined,'receding car')
 c.speed=4.6
 let peak=0,reason=''
 const before=m.step
 for(let i=0;i<90;i++){
   c.z+=c.speed/90
   w.step()
   if(m.retreat)reason=m.reason
   peak=Math.max(peak,plane(m.p,home))
 }
 assert.equal(reason,'crossing')
 assert(peak>1.08,'clearance '+peak)
 assert.equal(m.step,before)
 c.speed=0
 w.advance(395)
 assert.equal(m.retreat,undefined)
 assert(plane(m.p,home)<.16,'return '+plane(m.p,home))
 t.diagnostic(JSON.stringify({id,peak,returned:plane(m.p,home)}))
})
