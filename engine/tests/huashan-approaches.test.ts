// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {fenceX,gateAxis,gatePoint,gateReturn} from '../src/content/huashanGate'
import {sportsLanding} from '../src/content/huashanSports'
import type {Vec} from '../src/content/schema'
import {look,plane} from '../src/kernel/math'
import {RADIUS} from '../src/kernel/protocol'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {driver} from '../scripts/qa/path-driver'

const def=compile(loadSources('campus'),'campus')
await ready()
const s=surfaceFor(def)!
const near=(x:number,y:number,epsilon=.006)=>assert(Math.abs(x-y)<epsilon,`${x} expected ${y}`)
const book=(u:number,d:number):Vec=>[-1301.34148-.82328624*u-.56762643*d,0,-272.16729+.56762643*u-.82328624*d]
function ground([x,,z]:Vec):Vec{
  const h=s.height(x,z)
  const levels=s.levels(x,z).filter(l=>/^surface\.(huashan-entry|hs2-pool-drive-deck-\d+|hs-lakeside-yard-1|hs-lakeside-book-steps)\./.test(l.id))
  return [x,Math.max(h,...levels.map(l=>l.y)),z]
}
function walkBoth(n:number,at:(t:number)=>Vec){
  const path=Array.from({length:n+1},(_,i)=>ground(at(i/n)))
  for(const route of [path,path.slice().reverse()]){
    const w=new World(def,true)
    try{
      const [x,y,z]=route[0]
      const events=w.run({type:'visit',p:[x,y+.028,z],yaw:look(route[0],route[1])})
      assert(!events.some(e=>e.type==='command.rejected'))
      w.advance(15)
      driver(w,'',(cmd,ticks)=>{
        w.request(cmd,'agent')
        for(let i=0;i<ticks;i++){
          for(const e of w.step())assert(!['command.rejected','actor.recovered','actor.travelled'].includes(e.type))
          assert(w.actor.grounded)
        }
      }).walk(route)
      const goal=route.at(-1)!
      assert(plane(w.actor.p,goal)<.17)
      near(w.actor.p[1],goal[1],.07)
    }finally{w.dispose()}
  }
}

test('Huashan / the projecting entrance stays parallel to its wall, level through to the track',()=>{
  const offset=([x,,z]:Vec)=>x-fenceX(z)
  const front=gatePoint(gateAxis,0)
  assert(offset(front)>3)
  for(const side of [-1,1]){
    const [pier,,join]=gateReturn(side)
    near(offset(pier),offset(front))
    near(offset(join),0)
  }
  const [x,,z]=gatePoint(3.98,0),slope=.21/16.41
  near((-1325.99+slope*(z+284.59)-x)/Math.hypot(1,slope)-2.3,2,.01)
  for(let i=0;i<36;i++)near(ground(gatePoint(6.78+.32*i,.82))[1],sportsLanding,.012)
  walkBoth(22,u=>gatePoint(.31+25.69*u,.82))
})
test('Huashan / recessed bookstore forecourt reaches both stair feet behind the planters',()=>{
  for(const u of [-6.4,0,6.4]){
    const high=ground(book(u,3.42))[1],low=ground(book(u,1.47))[1]
    near(low,-4.732)
    near(high-low,.576,.16)
  }
  walkBoth(10,u=>book(0,4.42-5.411*u))
  for(const [a,b,c,d] of [[-6.96,.382,-11.10,.055],[7,.284,11.58,-.468]]){
    walkBoth(22,u=>book(a+(c-a)*(1.3*u-.12),b+(d-b)*(1.3*u-.12)))
  }
})

test('Huashan / a level passage separates each bookstore stair from its column',()=>{
  // Cross the foot of each flight at right angles. The whole footprint
  // has to fit on the low paving between the rail and the outer column.
  for(const [a,b,c,d] of [[-6.96,.382,-11.10,.055],[7,.284,11.58,-.468]]){
    const length=Math.hypot(c-a,d-b),x=(c-a)/length,z=(d-b)/length
    const across=(t:number,u=0)=>book(a+x*(u-.54)-z*t,b+z*(u-.54)+x*t)
    for(let i=-10;i<=10;i++)for(const u of [-RADIUS,0,RADIUS])
      near(ground(across(i/10,u))[1],-4.732,.002)
    walkBoth(20,t=>across(2*t-1))
  }
})
