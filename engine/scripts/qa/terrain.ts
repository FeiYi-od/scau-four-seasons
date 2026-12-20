// SPDX-License-Identifier: MIT
// Normal player intentions only. Stair counts are derived from the two
// authored flights, never used to modify a vehicle or the collision world.
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {Playback} from '../../src/kernel/replay'
import type {Cmd} from '../../src/kernel/protocol'

await ready()
const def=compile(loadSources('campus'),'campus')
const out=process.env.QA_OUT||'local/terrain'
mkdirSync(out,{recursive:true})
const write=(name:string,data:unknown)=>writeFileSync(out+'/'+name+'.json',JSON.stringify(data,null,2)+'\n')
const face=(deg:number):Cmd=>({type:'look',yaw:deg*Math.PI/180,pitch:-.085})
const go=(forward=0,right=0,sprint=false,brake=false):Cmd=>({type:'move',forward,right,sprint,brake})
const stop=go(0,0,false,true)
const summary=[]
for(const id of ['fleet.blue','fleet.yellow']){
  const angles=process.argv.includes('--all')?[90,112.5,118,135,157.5,270,292.5]:[118,270]
  for(const angle of [0,...angles]){
    const w=new World(def),replay=new World(def)
    const a=w.actor,v=w.state.vehicles[id],marks:Record<string,number>={},flight:number[]=[]
    const label=id.slice(6)+'-'+(angle?'bank-'+angle:'gallery')
    let speed=0,depth=0,air=0,peak=-Infinity
    const mark=(key:string)=>marks[key]=w.state.tick
    function step(count=1,...commands:Cmd[]){
      for(const cmd of commands)w.request(cmd,'player')
      for(let j=0;j<count;j++){
        for(const event of w.step()){
          if(['command.rejected','transfer.blocked','transfer.cancelled','actor.recovered'].includes(event.type)||
             a.riding&&['actor.blocked','vehicle.impact'].includes(event.type))
            throw Error(label+' '+JSON.stringify(event))
        }
        if(!a.riding)continue
        peak=Math.max(peak,a.p[1]);speed=Math.max(speed,v.speed)
        if(v.axles?.air===3){
          if(!air)flight.push(w.state.tick)
          air++
        }else air=0
        if(a.water){
          marks.wet??=w.state.tick
          depth=Math.max(depth,a.water.depth)
        }
      }
    }
    function until(cmd:Cmd,done:()=>boolean,limit=1400){
      step(1,cmd)
      for(let j=1;j<limit&&!done();j++)step()
      assert(done(),JSON.stringify({label,at:a.p,tick:w.state.tick,yaw:v.yaw}))
    }
    try{
      const site=!angle?'arena.point.westWalk':angle<180?'campus.ningyin':'campus.lake'
      step(25,{type:'travel',id:site})
      if(!angle){
        step(220,face(180),go(1,0,true));step(32,go())
        step(104,face(90),go(1,0,true));step(41,go())
      }
      step(angle?15:7,face(angle||-90))
      step(12,{type:'summon',id})
      step(1,{type:'ride',id})
      step((a.transition?.duration||0)+4)
      assert.equal(a.riding,id)
      mark('mounted')
      if(!angle){
        // West stairs, the covered gallery, then two bends to the east flight.
        until(go(1),()=>a.p[0]>125.93);mark('climb')
        until(go(1),()=>a.p[0]>136);mark('gallery')
        until(go(1),()=>a.p[0]>175.98-v.speed*v.speed/16.65)
        step(93,stop)
        mark('landing')
        assert(Math.abs(a.p[1]-5.223)<.035)
        const slow=1.9/w.defs.get(id)!.ride!.maxSpeed
        until(go(slow,-1),()=>v.yaw>-.067)
        until(go(slow),()=>a.p[2]<500.9)
        until(go(slow,1),()=>v.yaw<-Math.PI/2+.067)
        mark('bend')
        until(go(.58),()=>a.p[0]>189);mark('descent')
        until(go(.58),()=>a.p[0]>197.82-v.speed*v.speed/15.7)
        step(93,stop);mark('arrived')
        assert(a.p[1]<.2&&a.p[0]>197&&v.odometer>82&&a.riding===id)
      }else{
        // The shallow bed near the pavilion only reaches shoulder level.
        until(go(1),()=>depth>=(site==='campus.lake'?1.27:1.67),810);mark('release')
        assert(v.speed>0&&a.riding===id&&!a.water?.swimming)
        step(1,go(),{type:'dismount'})
        step(150)
        assert(!a.riding&&a.water?.swimming)
        mark('surface')
        step(205,go(1));step(46,go())
        for(const type of ['water.entered','vehicle.dismounted','swim.started'])
          assert(w.events.since(0,{type}).events.some(e=>e.subject==='player'),type)
      }
      const play=new Playback(replay,w.recording)
      while(play.remaining)play.advance(Math.min(play.remaining,19))
      assert.deepEqual(w.save(),replay.save())
      const row={label,id,site,angle,ticks:w.state.tick,metres:v.odometer,speed,peak,depth,flight,marks,exactReplay:true}
      summary.push(row)
      write(label+'.play',w.recording)
      write(label+'.report',row)
      console.log(label,v.odometer.toFixed(2)+'m',speed.toFixed(2)+'m/s','depth',depth.toFixed(2),'replayed')
    }finally{replay.dispose();w.dispose()}
  }
}
write('terrain',summary)
