// SPDX-License-Identifier: MIT
import {cycleLock} from '../../src/systems/riding'
// One initial checkpoint per traversal. Movement uses the same player commands
// and physical ride transfer as scripts/qa/journey.ts, with no snap to the path.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import type {Vec} from '../../src/content/schema'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {clamp,look,plane,wave} from '../../src/kernel/math'
import type {Cmd} from '../../src/kernel/protocol'

await ready()
const def=compile(loadSources('campus'),'campus'),surface=surfaceFor(def)!
const out=process.env.QA_OUT||'local/huijing'
mkdirSync(out,{recursive:true})
const xyz=(track:number[][])=>track.map(([x,z]):Vec=>[x,0,z])
const tracks={
  west:xyz([[66.1,560],[66.1,585],[65.6,592],[63,605],[64.08,670.44],[64.69,695.16],[66.34,715.36],
    [69.03,734.34],[72.79,752.37],[77.26,769.30],[82.68,787.33],[93.08,820.09]]),
  east:xyz([[71.7,560],[71.7,585],[72.2,592],[75.39,605],[75.9,672.45],[76.49,696.89],[78.1,716.6],
    [80.72,735.07],[84.38,752.61],[88.76,769.19],[94.08,786.88],[105.12,820.2]]),
  lowerNorth:xyz([[45.4,612.63],[89.08,620.93],[97,622.25]]),
  lowerSouth:xyz([[45.4,621.1],[97,633]]),
  lowerService:xyz([[50.9,640.44],[98,642.56]])
}
const summary=[]
const id='fleet.blue'
for(const [route,way] of Object.entries(tracks)){
  const below=route.startsWith('lower')
  for(const ride of [false,true])for(const reverse of [false,true]){
    const label=[route,ride?'bike':'foot',reverse?'back':'out'].join('-')
    const path=reverse?way.slice().reverse():way
    const w=new World(def,true),a=w.actor,car=w.state.vehicles[id],spec=w.defs.get(id)!.ride!
    const [x,,z]=path[0],levels=surface.levels(x,z)
    const p:Vec=[x,(below?levels[0]:levels.at(-1))!.y+.02,z]
    const startYaw=look(p,path[1])
    let duration=0,minY=Infinity,maxY=-Infinity,peakYStep=0,worst=0,deckSamples=0
    const trace:number[][]=[]
    const begin=performance.now()
    function step(n:number,...commands:Cmd[]){
      for(const c of commands)w.request(c,c.type==='debug.pose'?'debug':'player')
      for(let i=0;i<n;i++){
        const prior=a.p[1]
        for(const e of w.step())if(['actor.recovered','command.rejected','transfer.blocked','transfer.cancelled',
            'vehicle.impact','actor.blocked','vehicle.scraped'].includes(e.type))throw Error(JSON.stringify(e))
        if(!duration)continue
        minY=Math.min(minY,a.p[1]);maxY=Math.max(maxY,a.p[1])
        peakYStep=Math.max(peakYStep,Math.abs(a.p[1]-prior))
        if(w.state.tick%12===0){
          const [x,y,z]=a.p
          const stack=surface.levels(x,z),target=below?stack[0]:stack.at(-1)
          // The start of the fork deliberately intersects the old approach.
          // levels() folds two surfaces within 5 mm into one support.
          if(!target||below&&!target.id.startsWith('surface.ground.')||
            !below&&z>589.5&&!target.id.startsWith('surface.deck.'))throw Error('missing support')
          if(target.id.startsWith('surface.deck.'))deckSamples++
          worst=Math.max(worst,Math.abs(y-target.y))
          trace.push([w.state.tick,x,y,z,target.y,car.speed])
        }
      }
    }
    try{
      step(18,{type:'debug.pose',p,yaw:startYaw})
      if(ride){
        step(10,{type:'summon',id})
        step(1,{type:'ride',id})
        step((a.transition?.duration??0)+4)
        assert.equal(a.riding,id)
      }
      duration=w.state.tick
      let segment=0
      const end=path.at(-1)!
      for(let i=0;i<1700&&plane(a.p,end)>.7;i++){
        while(segment+2<path.length&&plane(a.p,path[segment+1])<4)segment++
        const from=path[segment],to=path[segment+1],gap=plane(from,to)
        const dx=(to[0]-from[0])/gap,dz=(to[2]-from[2])/gap
        const ahead=clamp((a.p[0]-from[0])*dx+(a.p[2]-from[2])*dz+(ride?5:2.5),0,gap)
        const target:Vec=[from[0]+ahead*dx,0,from[2]+ahead*dz]
        const yaw=look(a.p,target)
        if(!ride)step(9,{type:'look',yaw,pitch:-.096},{type:'move',forward:1,right:0,sprint:true})
        else{
          const curve=2*Math.sin(wave(yaw-car.yaw))/Math.max(.5,plane(a.p,target))
          const limit=cycleLock(spec,car.speed)
          const right=clamp(-Math.atan(spec.wheelbase*curve)/limit,-1,1)
          step(7,{type:'move',forward:1,right})
        }
      }
      assert(plane(a.p,end)<1)
      assert(below?maxY< -2:minY< -4&&maxY>2)
      assert(below?deckSamples===0:deckSamples>100)
      assert(peakYStep<.045&&worst<.055,JSON.stringify({peakYStep,worst}))
      const row={label,ticks:w.state.tick-duration,deckSamples,minY,maxY,peakYStep,worst,ms:performance.now()-begin}
      console.log(JSON.stringify(row))
      summary.push(row)
    }catch(e){
      console.log('FAILED',label,w.state.tick,a.p,(e as Error).message.slice(0,320))
      process.exitCode=1
    }finally{
      writeFileSync(out+'/'+label+'.json',JSON.stringify({label,trace}))
      w.dispose()
    }
  }
}
writeFileSync(out+'/summary.json',JSON.stringify(summary,null,2)+'\n')
