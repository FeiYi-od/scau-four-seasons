// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist} from '../src/kernel/math'
import {driver} from '../scripts/qa/path-driver'

await ready()
const def=compile(loadSources('campus'),'campus')

test('assembly / walk the two dorms and both garage approaches without a recovery',()=>{
  const w=new World(def)
  try{
    for(const [from,to,limit] of [
      ['district.ys8.arrival','district.ys8.shed',89],
      ['district.ys8.shed','district.ys8.cafe',60],
      ['district.house14.east','district.house14.arrival',90],
      ['arena.point.north','arena.garage.arrival',130],
      ['arena.garage.entry','arena.garage.zone',160]
    ] as const){
      const note=from+' to '+to
      const start=w.defs.get(from)!
      if(start.anchor?.travel)w.run({type:'travel',id:from})
      else w.run({type:'visit',p:start.p,yaw:0,pitch:0})
      w.advance(26)
      assert(dist(start.p,w.actor.p)<.4,note+' origin')
      const path=w.space.route({id:to},'walk')
      assert(path.reachable&&!path.approach,note)
      assert(path.distance<limit,note+' detour '+path.distance)
      let air=0
      driver(w,to,(cmd,n)=>{
        w.request(cmd,'agent')
        for(let i=0;i<n;i++){
          const before=[...w.actor.p] as typeof w.actor.p
          for(const event of w.step())
            if(['command.rejected','actor.travelled','actor.recovered'].includes(event.type))assert.fail(note+' '+event.type)
          air=w.actor.grounded?0:air+1
          assert(air<=15&&dist(before,w.actor.p)<.32,note+' discontinuity')
        }
      }).walk(path.points)
      assert(dist(w.actor.p,path.points.at(-1)!)<.31,note+' height')
    }
  }finally{w.dispose()}
})
